# Testing & Verification Report

Date: 2026-12-30

## Automated Checks Executed

| Check | Command | Result | Details |
| --- | --- | --- | --- |
| TypeScript Strict Check | `npm run typecheck` | **PASSED** | 0 errors across all `src/` files |
| Unit Tests (Vitest) | `npm test` | **PASSED** | 3 test files, 13/13 tests passed (`pricing.test.ts`, `validation.test.ts`, `export.test.ts`) |
| Production Web Build | `npm run build` | **PASSED** | Clean Vite production build with lazy-loaded `AdminDashboard` chunk (6.70 kB gzipped) + PWA manifest, icons, and service worker |
| Capacitor Android Sync | `npx cap sync android` | **PASSED** | Synced latest `dist/` + `@capacitor/geolocation` & `@capacitor/status-bar` plugins into `android/` |
| Android Debug APK Build | `.\gradlew.bat assembleDebug` | **BLOCKED (Local SDK Licenses)** | Gradle 8.11.1 configured `:app` cleanly, then stopped because `C:\Users\Guru Sai Sumith\AppData\Local\Android\Sdk` only has `platform-tools` and no accepted licenses for `build-tools;34.0.0` / `platforms;android-35`. |

## Unit Test Coverage Summary

- **Customer Daily Pass Eligibility:** First booking free, subsequent bookings blocked without active pass, allowed with active daily pass.
- **Configurable Delivery Fare Modes:** `tbd_by_client` returns `null` (never invents pricing), `fixed_zone` adds size extra charge, `distance_based` calculates Haversine distance accurately.
- **Manual UPI Deep Link:** Standard `upi://pay` URI with payee, INR currency, and exact amount.
- **Input Validation:** Indian 10-digit mobile numbers & normalization, alphanumeric UTR length, 4-digit OTP format, vehicle registration format, and email validation.

## Manual Integration / Live Tests Still Required (Needs Client Supabase Project)

1. Execute SQL migrations (`0001`, `0002`, `0003`) and `seed.sql` on the client's Supabase project.
2. Verify RLS blocks riders from querying `booking_otps` directly and blocks public signup from gaining `admin_roles`.
3. Test concurrent booking acceptance by two approved online riders with active passes (verify only first wins via `SELECT ... FOR UPDATE`).
4. Verify OTP expiry and 5-attempt lockout on `verify_delivery_otp`.
5. Test full end-to-end flow: Customer books → Rider receives → Rider accepts → Rider picks up → Receiver shares OTP → Rider completes → Admin sees `DELIVERED`.
6. Build debug APK (`cd android && ./gradlew assembleDebug`) and test on physical Android devices over weak 3G/4G.
7. Build signed release AAB (`./gradlew bundleRelease`) using client-owned keystore once final app ID & credentials are provided.
