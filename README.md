# DropLocal — Rural Hyperlocal Parcel Pickup & Drop Application

Working MVP for local parcel pickup and drop around **Elamanchili, Andhra Pradesh, India**.

> **Strictly parcel pickup & drop.** Not food delivery, grocery delivery, e-commerce, passenger bike rides, or long-distance courier logistics.

## Tech Stack

- **Frontend (Customer, Rider, Admin & Legal Pages):** React 19 + TypeScript + Vite + Tailwind CSS v4
- **Mobile Packaging:** Capacitor 7 (Android)
- **Backend:** Supabase (PostgreSQL + Auth + Realtime + Private Storage + `SECURITY DEFINER` RPCs)
- **Maps:** Leaflet (on-demand load) + village/landmark fallback + free Google Maps external navigation
- **Payments (MVP):** Manual UPI QR + UTR Admin verification (payment adapter ready for future Razorpay)
- **Hosting (Admin & Legal URLs):** Cloudflare Pages Free tier (`$0/mo`, commercial use permitted)

## Quick Start (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your client-owned Supabase project values:
   ```bash
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```
   > **Security:** Never place your Supabase `service_role` key in `.env` or any frontend file.

3. **Run database migrations & seed**
   In your Supabase project SQL Editor (or via Supabase CLI `supabase db push`), run in order:
   1. `supabase/migrations/202612300001_initial_schema.sql`
   2. `supabase/migrations/202612300002_rls_and_storage.sql`
   3. `supabase/migrations/202612300003_rpc_functions.sql`
   4. `supabase/seed.sql`

4. **Grant Admin access (never available via public signup)**
   After creating your operator user in Supabase Auth (or signing up in the app), run in Supabase SQL Editor:
   ```sql
   insert into public.admin_roles (user_id, note)
   values ('YOUR_ADMIN_USER_UUID', 'Initial operator admin');

   update public.profiles set role = 'admin' where id = 'YOUR_ADMIN_USER_UUID';
   ```

5. **Run dev server**
   ```bash
   npm run dev
   ```
   - Customer / Rider app: `http://localhost:5173/`
   - Admin Dashboard: `http://localhost:5173/admin`
   - Privacy Policy: `http://localhost:5173/privacy`
   - Account Deletion: `http://localhost:5173/delete-account`

## Scripts

- `npm run typecheck` — Strict TypeScript check
- `npm test` — Run Vitest unit tests
- `npm run build` — Production build to `dist/`
- `npm run cap:sync` — Build web app & sync into Capacitor `android/` project

## Documentation

- [Research & Stack Decision](docs/RESEARCH_AND_STACK_DECISION.md)
- [Architecture & Database Design](docs/ARCHITECTURE.md)
- [Deployment & Client Handover Guide](docs/DEPLOYMENT_AND_HANDOVER.md)
- [Google Play Store Checklist](docs/PLAY_STORE_CHECKLIST.md)
- [Development Status](DEVELOPMENT_STATUS.md)
