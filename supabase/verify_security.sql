-- ============================================================================
-- DropLocal: Post-Migration Security & Readiness Verification Script
-- Run this in Supabase SQL Editor after running migrations 0001-0003 & seed.sql
-- ============================================================================

-- 1. Confirm Row Level Security (RLS) is enabled on ALL public tables
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- 2. Confirm rider-documents storage bucket is PRIVATE (public = false)
select id, name, public, file_size_limit
from storage.buckets
where id = 'rider-documents';

-- 3. Confirm core seed records exist
select 'pricing_settings' as check_name, count(*) as row_count from public.pricing_settings
union all
select 'parcel_sizes', count(*) from public.parcel_sizes
union all
select 'service_areas', count(*) from public.service_areas
union all
select 'admin_roles', count(*) from public.admin_roles;

-- 4. Confirm booking_otps has zero public SELECT policies
select policyname, cmd, qual
from pg_policies
where schemaname = 'public' and tablename = 'booking_otps';
