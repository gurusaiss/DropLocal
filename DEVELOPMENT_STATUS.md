# Development Status

Last updated: 2026-12-30

## Phases

| Phase | Status | Notes |
| --- | --- | --- |
| 1. Workspace Inspection | Completed | Empty workspace; Node v24.14.0, npm 11.5.2, Java 22, Git 2.50, Supabase CLI, Android SDK detected at `%LOCALAPPDATA%\Android\Sdk`. |
| 2. Research & Architecture | Completed | `docs/RESEARCH_AND_STACK_DECISION.md` and `docs/ARCHITECTURE.md` created. |
| 3. Application Foundation | Completed | React 19 + TS + Vite + Tailwind v4 + Capacitor 7 scaffolded; 3 SQL migrations + `seed.sql` created with strict RLS & `SECURITY DEFINER` RPCs. |
| 4. Customer Module | Completed | Pickup/drop village & landmark + on-demand GPS/map picker, parcel size/details, draft persistence & idempotency key, daily pass UPI flow, realtime status, OTP reveal, rider call, cancel. |
| 5. Rider Module | Completed | Onboarding + private ID image upload, admin approval gate, online/offline toggle, realtime feed, atomic accept, pickup, Google Maps external nav, sender/receiver call, 4-digit OTP delivery verification, pass UPI flow, history. |
| 6. Admin Dashboard | Completed | Lazy-loaded `/admin` protected by `admin_roles`, KPI overview, overdue dispatch alerts, rider approval + signed ID image viewer, manual dispatch, UPI pass verification, configurable pricing/villages/parcel sizes, audit logs. |
| 7. Legal & Compliance Pages | Completed | `/privacy`, `/terms`, `/restrictions`, `/refund-policy`, `/delete-account` (wired to `account_deletion_requests`). |
| 8. Testing & Build Verification | Completed | `typecheck` passed, 13/13 unit tests passed (`pricing`, `validation`, `export`), production `vite build` passed. |
| 9. Web PWA (Add to Home Screen) | Completed | Added `public/manifest.webmanifest`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `public/apple-touch-icon.png`, lightweight `public/sw.js` (app-shell only, never caches Supabase API), and 1-tap `InstallPromptBanner.tsx`. |
| 10. Android Release Package | Synced (Local SDK License Step Needed) | `android/` Capacitor project synced with custom mipmap launcher icons & optional GPS permissions. Gradle 8.11.1 configured cleanly; needs `build-tools;34.0.0` & `platforms;android-35` installed with accepted Android SDK licenses to emit `app-debug.apk`. |

## Blocked / Pending Client Actions

1. Create client-owned Supabase project, set `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), run migrations + `seed.sql`, and grant initial admin row in `public.admin_roles`.
2. Confirm final brand name, app icon/splash assets, and Android package ID (`com.droplocal.parcel` is a placeholder).
3. Provide final delivery fare model, rider compensation rules, operating hours, covered villages, and legal policy approvals.
4. Provide real client UPI ID & payee name inside `/admin` → Settings before enabling live payments.
5. Supply client-owned Android upload keystore (`.jks`) to build signed release `.aab` for Google Play Console.
6. Optional: Register TRAI DLT (₹5,900/yr) if Phone SMS OTP is required later.
