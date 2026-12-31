# System Architecture & Database Design

## 1. High-Level Architecture

```mermaid
flowchart LR
  C["Customer App (React + Capacitor Android)"] -->|"HTTPS / WSS"| SB["Supabase (Auth + Postgres + RLS + RPC + Realtime + Storage)"]
  R["Rider App (React + Capacitor Android)"] -->|"HTTPS / WSS"| SB
  A["Admin Dashboard (Cloudflare Pages Web)"] -->|"HTTPS / WSS"| SB
  R -->|"External Intent"| GM["Google Maps App (Free Navigation)"]
  C -->|"tel: Link"| TEL["Phone Dialer"]
  R -->|"tel: Link"| TEL
  SB -->|"Private Bucket"| ST["Rider ID Images (Signed URLs)"]
```

## 2. Role & Navigation Model

A single React + TypeScript + Vite codebase builds both:
1. **Android App (Capacitor):** Launches directly into Customer/Rider authentication and role-based mobile tab layout.
2. **Web Admin & Legal Portal (Cloudflare Pages):** Lazy-loaded routes:
   - `/admin` — Admin dashboard (protected by `admin_roles` DB check).
   - `/privacy` — Privacy Policy.
   - `/terms` — Terms & Conditions.
   - `/restrictions` — Permitted & Prohibited Parcels.
   - `/delete-account` — Account Deletion Request page.
   - `/refund-policy` — Cancellation & Refund Policy template.

## 3. Core Database Tables

| Table | Purpose |
| --- | --- |
| `profiles` | Base user record linked to `auth.users` (`id`, `full_name`, `phone`, `role`: `customer`/`rider`/`admin`, `is_active`). |
| `customer_profiles` | Customer-specific metadata (`default_village_id`, `default_landmark`). |
| `rider_profiles` | Rider registration & verification (`vehicle_number`, `vehicle_type`, `id_document_path`, `approval_status`: `pending`/`approved`/`rejected`/`blocked`, `is_online`, `service_area_id`, `rejection_reason`). |
| `admin_roles` | Explicit admin privilege table (`user_id`, `granted_by`, `created_at`). **Never writable by public signup.** |
| `service_areas` | Configurable villages/zones around Elamanchili (`name`, `code`, `is_active`, `center_lat`, `center_lng`). |
| `pricing_settings` | Single-row configurable business parameters (`customer_daily_pass_price`, `rider_daily_pass_price`, `free_customer_bookings_per_day`, `pricing_mode`, `base_fare`, `per_km_fare`, `fixed_zone_fare`, `parcel_size_surcharges`, `dispatch_timeout_minutes`, `upi_id`, `upi_payee_name`, `upi_qr_note`, `enable_live_payments`, `service_hours_text`, `cancellation_window_minutes`). |
| `parcel_sizes` | Configurable parcel size options (`Small`, `Medium`, `Large`) with weight/dimension notes and enabled flag. |
| `active_passes` | Issued customer/rider daily passes (`user_id`, `pass_type`, `starts_at`, `expires_at`, `status`, `source_transaction_id`). |
| `pass_transactions` | Manual UPI pass payment submissions (`user_id`, `pass_type`, `amount`, `utr_number`, `status`: `pending`/`verified`/`rejected`, `verified_by`, `verified_at`, `rejection_reason`). |
| `bookings` | Parcel pickup/drop orders with full lifecycle (`REQUESTED`, `ACCEPTED`, `PICKED_UP`, `DELIVERED`, `CANCELLED`, `EXPIRED`, `REJECTED`), locations, contacts, parcel details, pricing snapshot, assigned rider, and timestamps. |
| `booking_otps` | **Strictly private backend-only OTP table** (zero public `SELECT` access via RLS). Stores hashed 4-digit OTP, `expires_at`, `attempts`, `max_attempts`, `verified_at`. |
| `booking_status_history` | Append-only audit log of every status transition (`booking_id`, `from_status`, `to_status`, `actor_id`, `actor_role`, `note`). |
| `admin_audit_logs` | Audit trail for admin approvals, rejections, pass verifications, manual dispatch, and settings updates. |
| `account_deletion_requests` | Public/authenticated requests for Google Play Data Safety compliance. |

## 4. Privileged Server-Side RPC Functions (`SECURITY DEFINER`)

All sensitive business operations run inside atomic PostgreSQL functions with explicit auth/role checks:

1. `create_booking(...)` — Validates customer pass eligibility (free first booking of the day OR active daily pass), snapshots pricing settings, inserts booking + initial status history, and generates a 4-digit delivery OTP into `booking_otps`. Returns booking ID and the OTP to the customer *only*.
2. `get_my_booking_otp(p_booking_id)` — Allows **only** the booking's customer (or admin) to view the plaintext delivery OTP via an encrypted/one-way-check or secure `otp_plain_for_customer` column restricted inside `booking_otps` (never selectable directly by riders or public).
3. `accept_booking(p_booking_id)` — Uses `SELECT ... FOR UPDATE` row-level lock on `bookings`. Verifies rider is `approved`, `is_online = true`, has an active `rider` pass, and booking is `REQUESTED` with `rider_id IS NULL`. Prevents race conditions so only the first rider wins.
4. `mark_booking_picked_up(p_booking_id)` — Verifies assigned rider and transitions `ACCEPTED` → `PICKED_UP`.
5. `verify_delivery_otp(p_booking_id, p_otp)` — Verifies assigned rider, checks expiry and attempt limit (`max_attempts = 5`), validates OTP hash using `pgcrypto`/`crypt` (or `sha256` comparison), and on success atomically transitions `PICKED_UP` → `DELIVERED`.
6. `cancel_booking(p_booking_id, p_reason)` — Validates cancellation rules (customer can cancel while `REQUESTED` or `ACCEPTED` within configured window; admin anytime).
7. `admin_assign_rider(p_booking_id, p_rider_id)` — Admin manual dispatch with rider approval check and audit log.
8. `admin_review_rider(p_rider_id, p_status, p_reason)` — Approve / reject / block rider with audit log.
9. `admin_verify_pass_transaction(p_tx_id, p_approve, p_reason)` — Atomically marks transaction `verified`/`rejected` and, if approved, inserts a 24-hour (or end-of-day IST) `active_passes` record and audit log.
10. `submit_pass_transaction(p_pass_type, p_utr_number)` — Validates unique UTR and creates a `pending` payment record using server-configured pass price (never trusts client-submitted amount).

## 5. Security Principles

- Zero `service_role` key in frontend code or git.
- RLS enabled on **every** table in `public`.
- Rider ID documents stored in a **private** Supabase Storage bucket (`rider-documents`), accessible only by the uploading rider and verified admins.
- Admin role checked strictly via `public.is_admin()` reading `admin_roles`.
- Rider can only view customer/sender/receiver phone numbers for bookings assigned to them (or minimal pickup/drop village summary while browsing open requests).
