# Research & Technology Stack Decision

**Project:** Elamanchili Rural Hyperlocal Parcel Pickup & Drop Application (working name: **DropLocal**)  
**Date:** 2026-12-30  
**Goal:** Lowest-cost, reliable, production-appropriate Android-first parcel pickup & drop service with Customer, Rider, and Admin workflows.

---

## 1. Selected Stack Summary

| Layer | Selected Technology | Alternative Rejected | Primary Reason |
| --- | --- | --- | --- |
| Frontend (Mobile + Admin + Legal) | **React + TypeScript + Vite + Tailwind CSS** | Next.js, Flutter, React Native | Single codebase & language, lightweight static bundles for 3G/4G rural networks, zero server runtime cost, trivial Capacitor packaging. |
| Mobile Packaging | **Capacitor (Android)** | Native Kotlin Android | Reuses the exact tested React/TS codebase; gives native APK/AAB builds, GPS permissions, status bar, and splash/icon support with much lower maintenance cost. |
| Backend, DB, Auth, Realtime, Storage | **Supabase (PostgreSQL + Auth + Realtime + Storage)** | Firebase, Custom Node.js + Postgres | Relational integrity (FKs, constraints, atomic RPC transactions for dispatch & OTP), strong RLS security, generous free tier, no backend VM to maintain. |
| Admin & Legal Pages Hosting | **Cloudflare Pages (Free Tier)** | Vercel Hobby | Commercial use is **explicitly allowed** on Cloudflare Pages Free tier with unlimited static bandwidth; Vercel Hobby restricts commercial use. Free `*.pages.dev` HTTPS URL covers Admin, Privacy Policy, and Account Deletion without buying a domain. |
| Maps & Navigation | **Leaflet + Configurable Tile Provider + Google Maps External Intent** | Google Maps SDK (in-app) | Zero billing card required for MVP. Supports village/landmark fallback when GPS is weak. Riders navigate via native Google Maps app (`https://www.google.com/maps/dir/...`) for free. |
| Notifications | **Supabase Realtime (in-app) + Optional FCM later** | Paid SMS/Push SaaS | Instant live booking updates inside active Customer/Rider/Admin sessions at $0. FCM push can be added later once client provides Firebase project credentials. |
| Authentication (MVP) | **Supabase Email/Password (with phone number stored in profile) + SMS OTP adapter ready** | Immediate live SMS OTP | Avoids mandatory Indian TRAI DLT fee (₹5,900/yr incl. GST) + per-SMS cost before client confirms launch. Ready for MSG91/2Factor once client completes DLT. |
| Payments (MVP) | **Manual UPI QR + UTR Admin Verification** | Razorpay automated gateway | Matches client requirement, avoids gateway KYC/MDR delays during initial pilot. Payment adapter structured for future Razorpay drop-in. |
| Source Control | **GitHub** | Self-hosted Git | Free private repositories and CI/CD integration with Cloudflare Pages. |

---

## 2. Detailed Comparisons

### Frontend
- **React + TypeScript + Vite + Tailwind CSS (Selected):** Fast builds, strict type safety, tiny production bundles via route-level code splitting (Admin dashboard is lazy-loaded so the mobile APK stays small). Works seamlessly with Capacitor and Cloudflare Pages.
- **Next.js (Rejected):** Server-side rendering adds hosting complexity and does not package cleanly into a Capacitor static Android bundle without disabling SSR features anyway.
- **Flutter (Rejected):** Excellent mobile UI, but requires maintaining Dart separately from a web Admin dashboard and produces heavier web builds for Admin/legal pages.
- **React Native (Rejected):** Higher native dependency churn and requires a separate web framework for the Admin dashboard and legal pages.

### Mobile Packaging
- **Capacitor (Selected):** Bundles the Vite `dist/` web app into a real Android Gradle project (`android/`), generating standard APK and signed AAB files. Supports Android permissions (`ACCESS_FINE_LOCATION`, `CALL_PHONE`/`tel:` links, `CAMERA` or file picker for rider ID uploads).
- **Native Android / Kotlin (Rejected):** Doubles development and maintenance effort for a separate Admin web app.

### Backend
- **Supabase (Selected):** PostgreSQL gives true ACID transactions for race-condition-free booking acceptance (`SELECT ... FOR UPDATE`), atomic pass activation, secure OTP hashing/attempt limiting via `SECURITY DEFINER` RPC functions, Row Level Security (RLS), built-in Storage with private buckets for rider ID images, and Realtime websockets.
- **Firebase (Rejected):** NoSQL makes relational reporting, financial/pass audit trails, and atomic cross-table dispatch logic more fragile and harder to audit.
- **Custom Node.js + PostgreSQL (Rejected):** Requires hosting, SSL, auth implementation, websocket server, file storage, and ongoing server patching—unnecessary operational cost for a hyperlocal MVP.

### Admin Hosting
- **Cloudflare Pages (Selected):** Free tier explicitly permits commercial use, includes unlimited static asset bandwidth, 500 builds/month, 100 custom domains if added later, and free HTTPS `*.pages.dev` subdomains.
- **Vercel Hobby (Rejected):** Hobby plan prohibits commercial use; Pro costs $20/month.

### Maps
- **Leaflet + Configurable Tiles + Google Maps External Navigation (Selected):** Lightweight map pin picker with text village/landmark fallback for rural areas where GPS or OSM coverage is patchy. Uses `VITE_MAP_TILE_URL` so the client can supply a free MapTiler or Geoapify API key for commercial production. Turn-by-turn navigation opens Google Maps externally at ₹0.
- **Public `tile.openstreetmap.org` (Warning):** OSM Foundation tile usage policy prohibits heavy commercial production apps from relying directly on public OSM tile servers. Default fallback is only for local development/testing; production `.env` should configure a commercial-allowed free tier such as MapTiler or Geoapify.
- **Google Maps Platform SDK (Rejected for MVP):** Requires billing account setup and incurs per-load costs once free credits are exceeded.

### Authentication & Indian SMS OTP / DLT Rules
- In India, sending commercial SMS/OTP requires mandatory **TRAI DLT (Distributed Ledger Technology)** registration on a telecom operator portal (Jio, Airtel, Vi, Tata).
  - **DLT Principal Entity Registration:** ₹5,000 + 18% GST = **₹5,900** (typically renewed annually).
  - **Local OTP Providers:** MSG91 (~₹0.16–₹0.25/SMS + GST) or 2Factor (volume/pay-per-delivery).
  - **Global Providers:** Twilio is significantly costlier (~$0.08+/SMS ≈ ₹7–₹8/SMS) and still requires DLT for Indian sender IDs.
- **Decision:** Launch MVP with **Supabase Email + Password Auth** (collecting and validating the user's 10-digit Indian mobile number in their profile for calling/coordination) with zero DLT cost during pilot/testing. Keep an isolated auth adapter ready to enable Phone OTP via MSG91/2Factor once the client registers on DLT.

### Domain Name Decision
- A custom `.in` domain (~₹500–₹800/year) is **NOT required** for MVP.
- Cloudflare Pages provides a free HTTPS URL (`https://<project>.pages.dev`) which satisfies:
  - Browser-based Admin Dashboard
  - Google Play Privacy Policy URL
  - Google Play Account Deletion URL

---

## 3. Official Documentation References

- Supabase Pricing & Limits: https://supabase.com/pricing
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Cloudflare Pages Limits & Pricing: https://developers.cloudflare.com/pages/platform/limits/
- Capacitor Android Docs: https://capacitorjs.com/docs/android
- Google Play Target API Level Requirements: https://support.google.com/googleplay/android-developer/answer/11926878
- Google Play Closed Testing (12 testers, 14 days for new personal accounts): https://support.google.com/googleplay/android-developer/answer/14151465
- OpenStreetMap Tile Usage Policy: https://operations.osmfoundation.org/policies/tiles/
- MapTiler Pricing: https://www.maptiler.com/cloud/pricing/
- Stadia Maps Pricing (note: free tier is non-commercial): https://stadiamaps.com/pricing/
- MSG91 DLT Guide: https://msg91.com/help/dlt-registration

---

## 4. Cost Breakdown

### One-Time Expenses
| Item | Cost | Notes |
| --- | --- | --- |
| Google Play Developer Console | **$25 USD** (~₹2,100) | One-time client account fee. |
| Custom `.in` domain (Optional) | ₹0 (optional ~₹600/yr) | Not needed for MVP; Cloudflare Pages HTTPS URL is sufficient. |

### Monthly / Annual Recurring Expenses (MVP Pilot)
| Service | Free Tier Limit | Monthly Cost (MVP) | Scaling Trigger |
| --- | --- | --- | --- |
| Supabase Free Tier | 500 MB DB, 1 GB Storage, 50,000 MAU, 5 GB egress, 200 concurrent Realtime connections, 2M msgs/mo | **$0** | **Caution:** Auto-pauses after 7 days of inactivity; no automated backups. Upgrade to Pro ($25/mo) before high-volume commercial launch. |
| Cloudflare Pages | Unlimited static bandwidth, 500 builds/mo, commercial use allowed | **$0** | Free for static SPA Admin & legal pages. |
| Map Tiles (MapTiler / Geoapify free tier) | Generous free tier (e.g. ~100k map loads/mo on MapTiler) | **$0** | Monitor monthly map loads; keep map loading on-demand only. |
| Google Maps External Navigation | Unlimited app deep-links | **$0** | Free. |
| TRAI DLT + SMS OTP (Optional later) | Mandatory only if enabling SMS OTP | **₹0 now** (₹5,900/yr + ~₹0.20/SMS when enabled) | Required for real Indian SMS OTP in production. |

---

## 5. Google Play Compliance Notes (2026)

- **Target API Level:** New apps submitted to Google Play starting August 31, 2026 must target **Android 16 (API level 36)** or higher.
- **Closed Testing Rule:** Personal developer accounts created on or after Nov 13, 2023 must run a closed test with **at least 12 opted-in testers for 14 consecutive days** before applying for production access. Organization accounts (with DUNS verification) are exempt.
- **Data Safety & Account Deletion:** Both in-app account deletion instructions/request flow and a publicly accessible web URL (`/delete-account`) are required.
- **Privacy Policy URL:** Public HTTPS URL (`/privacy`) hosted on Cloudflare Pages.

---

## 6. Future Scaling Considerations

1. Move Supabase Free → Pro ($25/mo) for automated daily backups, no inactivity pausing, and higher Realtime/egress limits.
2. Enable Phone OTP via MSG91/2Factor + Supabase custom SMS hook after client completes DLT.
3. Plug in Razorpay checkout using the existing `pass_transactions` table and payment gateway adapter interface.
4. Add Firebase Cloud Messaging (FCM) push notifications for background booking alerts to riders.
5. Add Telugu (`te`) localization using the centralized i18n dictionary structure.
