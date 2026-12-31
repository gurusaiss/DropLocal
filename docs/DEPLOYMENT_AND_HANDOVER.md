# Deployment & Client Handover Guide

## 1. Accounts Owned by the Client

All production accounts must be created and owned directly by the client:
1. **GitHub** repository (source control).
2. **Supabase** project (Mumbai `ap-south-1` region recommended for low rural latency in AP).
3. **Cloudflare** account (Pages Free tier for Admin Dashboard & legal URLs).
4. **Google Play Console** account ($25 one-time fee).
5. **Optional:** MapTiler or Geoapify free-tier API key for commercial-licensed map tiles (`VITE_MAP_TILE_URL`).

## 2. Supabase Production Checklist

- Run all 3 migration files + `supabase/seed.sql`.
- Confirm **RLS is enabled** on all 14 tables in `public`.
- Confirm storage bucket `rider-documents` is **Private**.
- Grant admin role strictly via SQL (`insert into public.admin_roles`).
- Configure **real UPI ID & payee name** inside `/admin` → Settings before enabling live payments.
- Confirm final **delivery fare model** (`fixed_zone` or `distance_based`) inside `/admin` → Settings.
- **Free Tier Reminder:** Supabase Free pauses projects after 7 days of inactivity and has no automatic backups. Upgrade to Supabase Pro ($25/mo) before full commercial launch.

## 3. Deploy Admin & Legal Pages on Cloudflare Pages ($0/mo)

1. Connect the GitHub repository to **Cloudflare Pages**.
2. Build settings:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Output directory: `dist`
3. Add environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_MAP_TILE_URL` (optional commercial tile provider)
4. `public/_redirects` automatically routes `/admin`, `/privacy`, `/terms`, `/restrictions`, `/refund-policy`, and `/delete-account` to `index.html`.
5. Use the generated `https://<project>.pages.dev` URLs in Google Play Console.

## 4. Third-Party Cost Summary

| Service | Pilot / MVP | Commercial Growth |
| --- | --- | --- |
| Supabase | $0/mo (Free tier) | $25/mo (Pro recommended for backups & no pause) |
| Cloudflare Pages | $0/mo | $0/mo |
| Google Maps External Nav | $0/mo | $0/mo |
| Map Tiles (MapTiler free) | $0/mo | Usage-based only if >100k loads/mo |
| Google Play Console | $25 one-time | — |
| Indian SMS OTP / DLT (optional) | ₹0 (email auth MVP) | ₹5,900/yr DLT + ~₹0.20/SMS |

## 5. Unresolved Client Business Decisions

1. Final app name, logo, and Android package ID (`com.droplocal.parcel` is a placeholder).
2. Parcel delivery fare structure & rider compensation split.
3. Official operating hours and final list of covered villages around Elamanchili.
4. Daily pass validity window (`end_of_day_ist` vs. `rolling_24h`).
5. Legal review of Privacy Policy, Terms, Restrictions, and Refund Policy templates.
6. Decision on enabling SMS OTP (requires TRAI DLT registration).
