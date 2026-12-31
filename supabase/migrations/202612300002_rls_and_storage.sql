-- ============================================================================
-- DropLocal: Row Level Security (RLS) Policies & Private Storage
-- ============================================================================

-- Helper: strict admin check (reads admin_roles only)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_roles ar where ar.user_id = auth.uid()
  );
$$;

-- Helper: check if caller is an approved rider
create or replace function public.is_approved_rider()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.rider_profiles rp
    where rp.user_id = auth.uid()
      and rp.approval_status = 'approved'
  );
$$;

-- Helper: check if caller has an active pass of a given type
create or replace function public.has_active_pass(p_user_id uuid, p_pass_type text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.active_passes ap
    where ap.user_id = p_user_id
      and ap.pass_type = p_pass_type
      and ap.status = 'active'
      and ap.expires_at > now()
  );
$$;

-- Automatically create profile on auth signup (NEVER allows role = 'admin')
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_name text;
  v_phone text;
  v_vehicle text;
begin
  v_role := case
    when (new.raw_user_meta_data ->> 'role') = 'rider' then 'rider'
    else 'customer'
  end;
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));
  v_phone := coalesce(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), '');
  v_vehicle := coalesce(nullif(trim(new.raw_user_meta_data ->> 'vehicle_number'), ''), '');

  insert into public.profiles (id, full_name, phone, email, role)
  values (new.id, v_name, v_phone, new.email, v_role)
  on conflict (id) do nothing;

  if v_role = 'rider' then
    insert into public.rider_profiles (user_id, vehicle_number, approval_status, is_online)
    values (new.id, upper(v_vehicle), 'pending', false)
    on conflict (user_id) do nothing;
  else
    insert into public.customer_profiles (user_id)
    values (new.id)
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Enable RLS on ALL public tables
alter table public.service_areas enable row level security;
alter table public.parcel_sizes enable row level security;
alter table public.pricing_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.rider_profiles enable row level security;
alter table public.pass_transactions enable row level security;
alter table public.active_passes enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_otps enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.account_deletion_requests enable row level security;

-- service_areas: readable by everyone (needed during signup/booking), writable by admin
create policy "service_areas_read" on public.service_areas for select using (true);
create policy "service_areas_admin_all" on public.service_areas for all using (public.is_admin()) with check (public.is_admin());

-- parcel_sizes: readable by everyone, writable by admin
create policy "parcel_sizes_read" on public.parcel_sizes for select using (true);
create policy "parcel_sizes_admin_all" on public.parcel_sizes for all using (public.is_admin()) with check (public.is_admin());

-- pricing_settings: readable by everyone, writable by admin
create policy "pricing_settings_read" on public.pricing_settings for select using (true);
create policy "pricing_settings_admin_all" on public.pricing_settings for all using (public.is_admin()) with check (public.is_admin());

-- profiles
create policy "profiles_self_select" on public.profiles for select using (
  id = auth.uid()
  or public.is_admin()
  -- allow customer to see their assigned rider's basic profile, and rider to see assigned customer
  or exists (
    select 1 from public.bookings b
    where (b.customer_id = auth.uid() and b.rider_id = profiles.id)
       or (b.rider_id = auth.uid() and b.customer_id = profiles.id)
  )
);
create policy "profiles_self_update" on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));
create policy "profiles_admin_all" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- admin_roles: strictly read-only for self & admin; NO public inserts/updates/deletes
create policy "admin_roles_self_read" on public.admin_roles for select using (user_id = auth.uid() or public.is_admin());

-- customer_profiles
create policy "customer_profiles_self_all" on public.customer_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "customer_profiles_admin_all" on public.customer_profiles for all using (public.is_admin()) with check (public.is_admin());

-- rider_profiles: riders cannot self-approve; only admin changes approval_status
create policy "rider_profiles_select" on public.rider_profiles for select using (
  user_id = auth.uid()
  or public.is_admin()
  or exists (
    select 1 from public.bookings b
    where b.customer_id = auth.uid() and b.rider_id = rider_profiles.user_id
  )
);
create policy "rider_profiles_self_update" on public.rider_profiles for update
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and approval_status = (select rp.approval_status from public.rider_profiles rp where rp.user_id = auth.uid())
  );
create policy "rider_profiles_admin_all" on public.rider_profiles for all using (public.is_admin()) with check (public.is_admin());

-- pass_transactions: users read their own; writes happen via submit_pass_transaction RPC or admin
create policy "pass_tx_self_read" on public.pass_transactions for select using (user_id = auth.uid() or public.is_admin());
create policy "pass_tx_admin_all" on public.pass_transactions for all using (public.is_admin()) with check (public.is_admin());

-- active_passes: users read their own; writes happen via admin RPC only
create policy "active_passes_self_read" on public.active_passes for select using (user_id = auth.uid() or public.is_admin());
create policy "active_passes_admin_all" on public.active_passes for all using (public.is_admin()) with check (public.is_admin());

-- bookings: customer reads own; assigned rider reads own; approved online rider with active pass can see open REQUESTED bookings
create policy "bookings_select" on public.bookings for select using (
  public.is_admin()
  or customer_id = auth.uid()
  or rider_id = auth.uid()
  or (
    status = 'REQUESTED'
    and rider_id is null
    and public.is_approved_rider()
    and public.has_active_pass(auth.uid(), 'rider')
  )
);
create policy "bookings_admin_all" on public.bookings for all using (public.is_admin()) with check (public.is_admin());

-- booking_otps: ZERO direct client/rider access (RPC only!)
create policy "booking_otps_admin_none" on public.booking_otps for select using (false);

-- booking_status_history
create policy "booking_history_select" on public.booking_status_history for select using (
  public.is_admin()
  or exists (
    select 1 from public.bookings b
    where b.id = booking_status_history.booking_id
      and (b.customer_id = auth.uid() or b.rider_id = auth.uid())
  )
);

-- admin_audit_logs: admin read-only
create policy "admin_audit_select" on public.admin_audit_logs for select using (public.is_admin());

-- account_deletion_requests: anyone can submit (for Play Store public URL); only admin reads
create policy "deletion_req_insert" on public.account_deletion_requests for insert with check (true);
create policy "deletion_req_admin_all" on public.account_deletion_requests for all using (public.is_admin()) with check (public.is_admin());

-- Private Storage Bucket for Rider ID Images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rider-documents', 'rider-documents', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "rider_docs_upload_own" on storage.objects for insert
  with check (
    bucket_id = 'rider-documents'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "rider_docs_read_own_or_admin" on storage.objects for select
  using (
    bucket_id = 'rider-documents'
    and (
      auth.uid()::text = (storage.foldername(name))[1]
      or public.is_admin()
    )
  );
