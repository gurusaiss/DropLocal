-- ============================================================================
-- DropLocal: Atomic & Privileged RPC Functions (SECURITY DEFINER)
-- ============================================================================

-- Helper: Compute pass expiry based on configured validity mode
create or replace function public.compute_pass_expiry(p_mode text)
returns timestamptz
language sql
immutable
as $$
  select case
    when p_mode = 'rolling_24h' then now() + interval '24 hours'
    else (((now() at time zone 'Asia/Kolkata')::date + 1)::timestamp - interval '1 second') at time zone 'Asia/Kolkata'
  end;
$$;

-- Helper: Count customer bookings created today (IST) excluding cancelled/rejected
create or replace function public.get_customer_bookings_today(p_customer_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.bookings
  where customer_id = p_customer_id
    and (created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
    and status not in ('CANCELLED', 'REJECTED');
$$;

-- 1. Create Parcel Booking (validates daily free booking or active pass + generates OTP)
create or replace function public.create_booking(
  p_pickup_area_id uuid,
  p_pickup_landmark text,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_drop_area_id uuid,
  p_drop_landmark text,
  p_drop_lat double precision,
  p_drop_lng double precision,
  p_sender_name text,
  p_sender_phone text,
  p_receiver_name text,
  p_receiver_phone text,
  p_parcel_size text,
  p_parcel_description text,
  p_delivery_instructions text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.pricing_settings%rowtype;
  v_size_extra numeric(10, 2) := 0;
  v_today_count integer;
  v_has_pass boolean;
  v_is_free boolean := false;
  v_platform_fee numeric(10, 2) := 0;
  v_estimated_fare numeric(10, 2) := null;
  v_existing public.bookings%rowtype;
  v_booking public.bookings%rowtype;
  v_otp text;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  -- Idempotency check to prevent duplicate submissions on weak 3G/4G
  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select * into v_existing from public.bookings where idempotency_key = p_idempotency_key and customer_id = v_uid;
    if found then
      return jsonb_build_object(
        'booking_id', v_existing.id,
        'booking_code', v_existing.booking_code,
        'status', v_existing.status,
        'duplicate', true
      );
    end if;
  end if;

  if length(trim(coalesce(p_pickup_landmark, ''))) < 3 or length(trim(coalesce(p_drop_landmark, ''))) < 3 then
    raise exception 'Please provide clear pickup and drop landmarks';
  end if;
  if p_parcel_size not in ('small', 'medium', 'large') then
    raise exception 'Invalid parcel size';
  end if;
  if length(trim(coalesce(p_parcel_description, ''))) < 2 then
    raise exception 'Please describe the parcel';
  end if;

  select * into v_settings from public.pricing_settings where id = 1;
  select coalesce(extra_charge, 0) into v_size_extra
  from public.parcel_sizes where code = p_parcel_size and is_enabled = true;
  if not found then
    raise exception 'Selected parcel size is currently disabled';
  end if;

  v_today_count := public.get_customer_bookings_today(v_uid);
  v_has_pass := public.has_active_pass(v_uid, 'customer');

  if v_today_count < v_settings.free_customer_bookings_per_day then
    v_is_free := true;
    v_platform_fee := 0;
  elsif v_has_pass then
    v_is_free := false;
    v_platform_fee := 0; -- already covered by active daily pass
  else
    raise exception 'CUSTOMER_PASS_REQUIRED: You have used your free booking for today. Please activate the ₹% daily pass to place another booking.', v_settings.customer_daily_pass_price;
  end if;

  -- Configurable delivery fare (never invented when mode is tbd_by_client)
  if v_settings.pricing_mode = 'fixed_zone' then
    v_estimated_fare := v_settings.fixed_zone_fare + v_size_extra;
  elsif v_settings.pricing_mode = 'distance_based' then
    v_estimated_fare := v_settings.base_delivery_fare + v_size_extra;
  else
    v_estimated_fare := null;
  end if;

  v_code := 'ED-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  v_otp := lpad((floor(random() * 10000))::integer::text, 4, '0');

  insert into public.bookings (
    booking_code, customer_id, status,
    pickup_area_id, pickup_landmark, pickup_lat, pickup_lng,
    drop_area_id, drop_landmark, drop_lat, drop_lng,
    sender_name, sender_phone, receiver_name, receiver_phone,
    parcel_size, parcel_description, delivery_instructions,
    is_free_daily_booking, platform_pass_fee, estimated_delivery_fare, pricing_mode_snapshot,
    dispatch_deadline_at, idempotency_key
  ) values (
    v_code, v_uid, 'REQUESTED',
    p_pickup_area_id, trim(p_pickup_landmark), p_pickup_lat, p_pickup_lng,
    p_drop_area_id, trim(p_drop_landmark), p_drop_lat, p_drop_lng,
    trim(p_sender_name), trim(p_sender_phone), trim(p_receiver_name), trim(p_receiver_phone),
    p_parcel_size, trim(p_parcel_description), nullif(trim(coalesce(p_delivery_instructions, '')), ''),
    v_is_free, v_platform_fee, v_estimated_fare, v_settings.pricing_mode,
    now() + make_interval(mins => v_settings.dispatch_timeout_minutes),
    nullif(trim(coalesce(p_idempotency_key, '')), '')
  ) returning * into v_booking;

  insert into public.booking_otps (booking_id, otp_hash, otp_customer_view, expires_at, max_attempts)
  values (
    v_booking.id,
    encode(digest(v_booking.id::text || ':' || v_otp, 'sha256'), 'hex'),
    v_otp,
    now() + make_interval(mins => v_settings.otp_expiry_minutes),
    v_settings.otp_max_attempts
  );

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (v_booking.id, null, 'REQUESTED', v_uid, 'customer', 'Booking placed by customer');

  return jsonb_build_object(
    'booking_id', v_booking.id,
    'booking_code', v_booking.booking_code,
    'status', v_booking.status,
    'delivery_otp', v_otp,
    'is_free_daily_booking', v_is_free,
    'duplicate', false
  );
end;
$$;

-- 2. Get Delivery OTP (ONLY booking customer or admin — riders NEVER see this)
create or replace function public.get_my_booking_otp(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_otp public.booking_otps%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.customer_id <> v_uid and not public.is_admin() then
    raise exception 'Not authorized to view delivery OTP';
  end if;

  select * into v_otp from public.booking_otps where booking_id = p_booking_id;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'otp', v_otp.otp_customer_view,
    'expires_at', v_otp.expires_at,
    'attempts', v_otp.attempts,
    'max_attempts', v_otp.max_attempts,
    'verified_at', v_otp.verified_at
  );
end;
$$;

-- 3. Atomic Rider Booking Acceptance (prevents race conditions via FOR UPDATE)
create or replace function public.accept_booking(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rider public.rider_profiles%rowtype;
  v_booking public.bookings%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_rider from public.rider_profiles where user_id = v_uid;
  if not found or v_rider.approval_status <> 'approved' then
    raise exception 'Only admin-approved riders can accept bookings';
  end if;
  if not v_rider.is_online then
    raise exception 'You must be Online to accept bookings';
  end if;
  if not public.has_active_pass(v_uid, 'rider') then
    raise exception 'RIDER_PASS_REQUIRED: Please activate your daily rider pass to accept bookings';
  end if;

  -- Lock the row so two riders accepting simultaneously cannot both succeed
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if v_booking.status <> 'REQUESTED' or v_booking.rider_id is not null then
    raise exception 'ALREADY_TAKEN: This booking has already been accepted or is no longer available';
  end if;

  update public.bookings
  set rider_id = v_uid,
      status = 'ACCEPTED',
      accepted_at = now()
  where id = p_booking_id;

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (p_booking_id, 'REQUESTED', 'ACCEPTED', v_uid, 'rider', 'Booking accepted by rider');

  return jsonb_build_object('booking_id', p_booking_id, 'status', 'ACCEPTED', 'rider_id', v_uid);
end;
$$;

-- 4. Mark Parcel Picked Up
create or replace function public.mark_booking_picked_up(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings%rowtype;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if v_booking.rider_id <> v_uid and not public.is_admin() then
    raise exception 'Only the assigned rider can mark this parcel picked up';
  end if;
  if v_booking.status <> 'ACCEPTED' then
    raise exception 'Parcel can only be marked picked up from ACCEPTED status';
  end if;

  update public.bookings
  set status = 'PICKED_UP',
      picked_up_at = now()
  where id = p_booking_id;

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (
    p_booking_id, 'ACCEPTED', 'PICKED_UP', v_uid,
    case when public.is_admin() then 'admin' else 'rider' end,
    'Parcel picked up'
  );

  return jsonb_build_object('booking_id', p_booking_id, 'status', 'PICKED_UP');
end;
$$;

-- 5. Verify Delivery OTP & Complete Delivery (server-side, expiry + attempt limits)
create or replace function public.verify_delivery_otp(p_booking_id uuid, p_otp text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_otp public.booking_otps%rowtype;
  v_input_hash text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if v_booking.rider_id <> v_uid then
    raise exception 'Only the assigned rider can verify delivery OTP';
  end if;
  if v_booking.status <> 'PICKED_UP' then
    raise exception 'Delivery OTP can only be verified after parcel is picked up';
  end if;

  select * into v_otp from public.booking_otps where booking_id = p_booking_id for update;
  if not found then
    raise exception 'OTP record missing for this booking';
  end if;
  if v_otp.verified_at is not null then
    raise exception 'Delivery already verified';
  end if;
  if v_otp.expires_at < now() then
    raise exception 'OTP has expired. Contact admin for assistance.';
  end if;
  if v_otp.attempts >= v_otp.max_attempts then
    raise exception 'Maximum OTP attempts exceeded. Contact admin for assistance.';
  end if;

  v_input_hash := encode(digest(p_booking_id::text || ':' || trim(coalesce(p_otp, '')), 'sha256'), 'hex');
  if v_input_hash <> v_otp.otp_hash then
    update public.booking_otps set attempts = attempts + 1 where booking_id = p_booking_id;
    raise exception 'Invalid OTP. % attempt(s) remaining.', (v_otp.max_attempts - v_otp.attempts - 1);
  end if;

  update public.booking_otps
  set verified_at = now(), attempts = attempts + 1
  where booking_id = p_booking_id;

  update public.bookings
  set status = 'DELIVERED',
      delivered_at = now()
  where id = p_booking_id;

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (p_booking_id, 'PICKED_UP', 'DELIVERED', v_uid, 'rider', 'Delivery completed via OTP verification');

  return jsonb_build_object('booking_id', p_booking_id, 'status', 'DELIVERED');
end;
$$;

-- 6. Cancel Booking
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_settings public.pricing_settings%rowtype;
  v_is_admin boolean := public.is_admin();
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  select * into v_settings from public.pricing_settings where id = 1;

  if not v_is_admin then
    if v_booking.customer_id <> v_uid then
      raise exception 'Not authorized to cancel this booking';
    end if;
    if v_booking.status not in ('REQUESTED', 'ACCEPTED') then
      raise exception 'Booking cannot be cancelled once picked up or completed';
    end if;
    if v_booking.status = 'ACCEPTED'
       and v_booking.accepted_at is not null
       and now() > v_booking.accepted_at + make_interval(mins => v_settings.cancellation_window_minutes) then
      raise exception 'Cancellation window has expired. Please contact support.';
    end if;
  elsif v_booking.status in ('DELIVERED', 'CANCELLED') then
    raise exception 'Booking is already finalized';
  end if;

  update public.bookings
  set status = 'CANCELLED',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancellation_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_booking_id;

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (
    p_booking_id, v_booking.status, 'CANCELLED', v_uid,
    case when v_is_admin then 'admin' else 'customer' end,
    coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Cancelled')
  );

  return jsonb_build_object('booking_id', p_booking_id, 'status', 'CANCELLED');
end;
$$;

-- 7. Submit Manual UPI Pass Transaction (reads price strictly from server settings)
create or replace function public.submit_pass_transaction(p_pass_type text, p_utr_number text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.pricing_settings%rowtype;
  v_amount numeric(10, 2);
  v_utr text := upper(trim(coalesce(p_utr_number, '')));
  v_tx public.pass_transactions%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_pass_type not in ('customer', 'rider') then
    raise exception 'Invalid pass type';
  end if;
  if length(v_utr) < 6 or length(v_utr) > 40 then
    raise exception 'Please enter a valid UPI UTR / reference number (6–40 characters)';
  end if;

  select * into v_settings from public.pricing_settings where id = 1;
  v_amount := case
    when p_pass_type = 'rider' then v_settings.rider_daily_pass_price
    else v_settings.customer_daily_pass_price
  end;

  insert into public.pass_transactions (user_id, pass_type, amount, payment_method, utr_number, status)
  values (v_uid, p_pass_type, v_amount, 'manual_upi', v_utr, 'pending')
  returning * into v_tx;

  return jsonb_build_object(
    'transaction_id', v_tx.id,
    'amount', v_tx.amount,
    'status', v_tx.status,
    'utr_number', v_tx.utr_number
  );
end;
$$;

-- 8. Admin: Verify or Reject Manual UPI Pass Transaction (activates pass atomically)
create or replace function public.admin_verify_pass_transaction(
  p_tx_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tx public.pass_transactions%rowtype;
  v_settings public.pricing_settings%rowtype;
  v_expires timestamptz;
  v_pass_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_tx from public.pass_transactions where id = p_tx_id for update;
  if not found then
    raise exception 'Transaction not found';
  end if;
  if v_tx.status <> 'pending' then
    raise exception 'Transaction has already been processed';
  end if;

  select * into v_settings from public.pricing_settings where id = 1;

  if p_approve then
    v_expires := public.compute_pass_expiry(v_settings.pass_validity_mode);

    update public.pass_transactions
    set status = 'verified', verified_by = v_uid, verified_at = now()
    where id = p_tx_id;

    insert into public.active_passes (user_id, pass_type, starts_at, expires_at, status, source_transaction_id, activated_by)
    values (v_tx.user_id, v_tx.pass_type, now(), v_expires, 'active', v_tx.id, v_uid)
    returning id into v_pass_id;

    insert into public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
    values (
      v_uid, 'verify_pass_payment', 'pass_transaction', p_tx_id::text,
      jsonb_build_object('pass_id', v_pass_id, 'user_id', v_tx.user_id, 'pass_type', v_tx.pass_type, 'amount', v_tx.amount, 'expires_at', v_expires)
    );

    return jsonb_build_object('status', 'verified', 'pass_id', v_pass_id, 'expires_at', v_expires);
  else
    update public.pass_transactions
    set status = 'rejected',
        verified_by = v_uid,
        verified_at = now(),
        rejection_reason = nullif(trim(coalesce(p_reason, '')), '')
    where id = p_tx_id;

    insert into public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
    values (
      v_uid, 'reject_pass_payment', 'pass_transaction', p_tx_id::text,
      jsonb_build_object('reason', p_reason, 'user_id', v_tx.user_id)
    );

    return jsonb_build_object('status', 'rejected');
  end if;
end;
$$;

-- 9. Admin: Approve / Reject / Block Rider
create or replace function public.admin_review_rider(
  p_rider_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('approved', 'rejected', 'blocked', 'pending') then
    raise exception 'Invalid approval status';
  end if;

  update public.rider_profiles
  set approval_status = p_status,
      rejection_reason = case when p_status in ('rejected', 'blocked') then nullif(trim(coalesce(p_reason, '')), '') else null end,
      is_online = case when p_status <> 'approved' then false else is_online end,
      approved_by = case when p_status = 'approved' then v_uid else approved_by end,
      approved_at = case when p_status = 'approved' then now() else approved_at end
  where user_id = p_rider_id;

  if not found then
    raise exception 'Rider profile not found';
  end if;

  insert into public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
  values (v_uid, 'review_rider', 'rider_profile', p_rider_id::text, jsonb_build_object('status', p_status, 'reason', p_reason));

  return jsonb_build_object('rider_id', p_rider_id, 'approval_status', p_status);
end;
$$;

-- 10. Admin: Manually Assign Rider to a Booking
create or replace function public.admin_assign_rider(p_booking_id uuid, p_rider_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_rider public.rider_profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if v_booking.status not in ('REQUESTED', 'ACCEPTED') then
    raise exception 'Only REQUESTED or ACCEPTED bookings can be assigned/reassigned';
  end if;

  select * into v_rider from public.rider_profiles where user_id = p_rider_id;
  if not found or v_rider.approval_status <> 'approved' then
    raise exception 'Selected rider is not approved';
  end if;

  update public.bookings
  set rider_id = p_rider_id,
      status = 'ACCEPTED',
      accepted_at = coalesce(accepted_at, now())
  where id = p_booking_id;

  insert into public.booking_status_history (booking_id, from_status, to_status, actor_id, actor_role, note)
  values (p_booking_id, v_booking.status, 'ACCEPTED', v_uid, 'admin', 'Manually assigned by admin');

  insert into public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
  values (v_uid, 'manual_dispatch', 'booking', p_booking_id::text, jsonb_build_object('rider_id', p_rider_id));

  return jsonb_build_object('booking_id', p_booking_id, 'rider_id', p_rider_id, 'status', 'ACCEPTED');
end;
$$;

-- 11. Customer Pass Status Summary (single lightweight RPC for weak 3G/4G)
create or replace function public.get_my_pass_summary(p_pass_type text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_settings public.pricing_settings%rowtype;
  v_pass public.active_passes%rowtype;
  v_pending_tx public.pass_transactions%rowtype;
  v_bookings_today integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_settings from public.pricing_settings where id = 1;
  select * into v_pass
  from public.active_passes
  where user_id = v_uid and pass_type = p_pass_type and status = 'active' and expires_at > now()
  order by expires_at desc
  limit 1;

  select * into v_pending_tx
  from public.pass_transactions
  where user_id = v_uid and pass_type = p_pass_type and status = 'pending'
  order by created_at desc
  limit 1;

  if p_pass_type = 'customer' then
    v_bookings_today := public.get_customer_bookings_today(v_uid);
  end if;

  return jsonb_build_object(
    'has_active_pass', v_pass.id is not null,
    'active_pass', case when v_pass.id is not null then jsonb_build_object('id', v_pass.id, 'expires_at', v_pass.expires_at, 'starts_at', v_pass.starts_at) else null end,
    'pending_transaction', case when v_pending_tx.id is not null then jsonb_build_object('id', v_pending_tx.id, 'utr_number', v_pending_tx.utr_number, 'amount', v_pending_tx.amount, 'created_at', v_pending_tx.created_at) else null end,
    'pass_price', case when p_pass_type = 'rider' then v_settings.rider_daily_pass_price else v_settings.customer_daily_pass_price end,
    'bookings_today', v_bookings_today,
    'free_bookings_per_day', v_settings.free_customer_bookings_per_day
  );
end;
$$;
