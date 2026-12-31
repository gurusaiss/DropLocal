-- ============================================================================
-- DropLocal: Initial Relational Schema
-- Rural Hyperlocal Parcel Pickup & Drop Application (Elamanchili, AP)
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper: updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Service Areas (villages & nearby zones around Elamanchili)
create table if not exists public.service_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique,
  mandal text not null default 'Elamanchili',
  district text not null default 'Anakapalli',
  center_lat double precision,
  center_lng double precision,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Parcel Sizes (strictly permitted parcel categories)
create table if not exists public.parcel_sizes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('small', 'medium', 'large')),
  label text not null,
  description text not null,
  max_weight_note text not null,
  extra_charge numeric(10, 2) not null default 0 check (extra_charge >= 0),
  is_enabled boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Configurable Pricing & Business Settings (single row id = 1)
create table if not exists public.pricing_settings (
  id integer primary key check (id = 1),
  app_name text not null default 'DropLocal',
  customer_daily_pass_price numeric(10, 2) not null default 10 check (customer_daily_pass_price >= 0),
  rider_daily_pass_price numeric(10, 2) not null default 19 check (rider_daily_pass_price >= 0),
  free_customer_bookings_per_day integer not null default 1 check (free_customer_bookings_per_day >= 0),
  pass_validity_mode text not null default 'end_of_day_ist' check (pass_validity_mode in ('end_of_day_ist', 'rolling_24h')),
  pricing_mode text not null default 'tbd_by_client' check (pricing_mode in ('tbd_by_client', 'fixed_zone', 'distance_based')),
  base_delivery_fare numeric(10, 2) not null default 0 check (base_delivery_fare >= 0),
  per_km_fare numeric(10, 2) not null default 0 check (per_km_fare >= 0),
  fixed_zone_fare numeric(10, 2) not null default 0 check (fixed_zone_fare >= 0),
  dispatch_timeout_minutes integer not null default 10 check (dispatch_timeout_minutes between 1 and 120),
  cancellation_window_minutes integer not null default 10 check (cancellation_window_minutes between 0 and 120),
  otp_expiry_minutes integer not null default 180 check (otp_expiry_minutes between 10 and 1440),
  otp_max_attempts integer not null default 5 check (otp_max_attempts between 1 and 10),
  upi_id text not null default 'CONFIGURE_CLIENT_UPI@upi',
  upi_payee_name text not null default 'Client Business Name (Pending)',
  upi_instructions text not null default 'Pay via any UPI app and submit your 12-digit UTR/reference number. Pass activates after admin verification.',
  enable_live_payments boolean not null default false,
  service_hours_text text not null default 'Service availability depends on online riders. Hours pending client confirmation.',
  support_phone text not null default '+910000000000',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

-- 4. Base User Profiles (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text,
  role text not null check (role in ('customer', 'rider', 'admin')),
  is_active boolean not null default true,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'te')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_phone on public.profiles(phone);

-- 5. Explicit Admin Roles (NEVER assignable from public registration)
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id),
  note text,
  created_at timestamptz not null default now()
);

-- 6. Customer Profiles
create table if not exists public.customer_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  default_service_area_id uuid references public.service_areas(id),
  default_landmark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Rider Profiles
create table if not exists public.rider_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  vehicle_number text not null default '',
  vehicle_type text not null default 'Two-Wheeler',
  service_area_id uuid references public.service_areas(id),
  id_document_path text,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected', 'blocked')),
  rejection_reason text,
  is_online boolean not null default false,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rider_profiles_status_online on public.rider_profiles(approval_status, is_online);
create index if not exists idx_rider_profiles_area on public.rider_profiles(service_area_id);

-- 8. Pass Transactions (Manual UPI Verification + Future Razorpay ready)
create table if not exists public.pass_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pass_type text not null check (pass_type in ('customer', 'rider')),
  amount numeric(10, 2) not null check (amount >= 0),
  payment_method text not null default 'manual_upi' check (payment_method in ('manual_upi', 'razorpay')),
  utr_number text not null unique,
  gateway_payment_id text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pass_tx_user on public.pass_transactions(user_id, created_at desc);
create index if not exists idx_pass_tx_status on public.pass_transactions(status, created_at desc);

-- 9. Active Passes
create table if not exists public.active_passes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pass_type text not null check (pass_type in ('customer', 'rider')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'expired', 'revoked')),
  source_transaction_id uuid references public.pass_transactions(id),
  activated_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_active_passes_lookup on public.active_passes(user_id, pass_type, status, expires_at desc);

-- 10. Bookings
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique,
  customer_id uuid not null references public.profiles(id),
  rider_id uuid references public.profiles(id),
  status text not null default 'REQUESTED' check (
    status in ('REQUESTED', 'ACCEPTED', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'EXPIRED', 'REJECTED')
  ),

  -- Pickup details
  pickup_area_id uuid references public.service_areas(id),
  pickup_landmark text not null,
  pickup_lat double precision,
  pickup_lng double precision,

  -- Drop details
  drop_area_id uuid references public.service_areas(id),
  drop_landmark text not null,
  drop_lat double precision,
  drop_lng double precision,

  -- Contacts
  sender_name text not null,
  sender_phone text not null,
  receiver_name text not null,
  receiver_phone text not null,

  -- Parcel info
  parcel_size text not null check (parcel_size in ('small', 'medium', 'large')),
  parcel_description text not null,
  delivery_instructions text,

  -- Pricing snapshot (platform pass fee is separate from parcel delivery fare)
  is_free_daily_booking boolean not null default false,
  platform_pass_fee numeric(10, 2) not null default 0,
  estimated_delivery_fare numeric(10, 2),
  pricing_mode_snapshot text not null default 'tbd_by_client',

  -- Dispatch & lifecycle timestamps
  dispatch_deadline_at timestamptz,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  cancelled_by uuid references auth.users(id),
  idempotency_key text unique,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_status_created on public.bookings(status, created_at desc);
create index if not exists idx_bookings_customer on public.bookings(customer_id, created_at desc);
create index if not exists idx_bookings_rider on public.bookings(rider_id, created_at desc);
create index if not exists idx_bookings_pickup_area on public.bookings(pickup_area_id);

-- 11. Private Delivery OTPs (NEVER directly readable via RLS)
create table if not exists public.booking_otps (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  otp_hash text not null,
  otp_customer_view text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 12. Booking Status History (append-only audit trail)
create table if not exists public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid references auth.users(id),
  actor_role text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_booking_history_booking on public.booking_status_history(booking_id, created_at asc);

-- 13. Admin Audit Logs
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_created on public.admin_audit_logs(created_at desc);

-- 14. Account Deletion Requests (Google Play Compliance)
create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  phone text,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'processed', 'rejected')),
  created_at timestamptz not null default now()
);

-- Updated-at triggers
create trigger trg_service_areas_updated_at before update on public.service_areas
  for each row execute function public.set_updated_at();
create trigger trg_parcel_sizes_updated_at before update on public.parcel_sizes
  for each row execute function public.set_updated_at();
create trigger trg_pricing_settings_updated_at before update on public.pricing_settings
  for each row execute function public.set_updated_at();
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trg_customer_profiles_updated_at before update on public.customer_profiles
  for each row execute function public.set_updated_at();
create trigger trg_rider_profiles_updated_at before update on public.rider_profiles
  for each row execute function public.set_updated_at();
create trigger trg_pass_transactions_updated_at before update on public.pass_transactions
  for each row execute function public.set_updated_at();
create trigger trg_bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

-- Enable Realtime on core live tables
alter publication supabase_realtime add table public.bookings;
alter publication supabase_realtime add table public.pass_transactions;
alter publication supabase_realtime add table public.active_passes;
alter publication supabase_realtime add table public.rider_profiles;
