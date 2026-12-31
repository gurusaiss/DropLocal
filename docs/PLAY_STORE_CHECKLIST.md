# Google Play Store Publishing Checklist

> **Do not claim the app is published** until Google Play Console confirms a live production release.

## 1. Release Build Preparation (Manual Actions with Client Credentials)

- Confirm final `appId` (currently placeholder `com.droplocal.parcel`) and `appName` in `capacitor.config.ts`.
- Provide client-owned Android **upload keystore** (`.jks`) — **NEVER commit keystore files or passwords to Git**.
- Replace default app icon & splash screen assets inside `android/app/src/main/res/`.
- Ensure `targetSdkVersion` targets **Android 16 (API 36)** (required for new Play Store submissions starting August 31, 2026).
- Generate signed release bundle:
  ```bash
  npm run cap:sync
  cd android
  ./gradlew assembleDebug    # for phone testing APK
  ./gradlew bundleRelease    # for Play Store signed AAB
  ```

## 2. Play Console Store Listing Copy (Draft)

- **Title (placeholder):** DropLocal — Local Parcel Delivery
- **Short Description:** Fast local parcel pickup & drop between Elamanchili and nearby villages.
- **Full Description:**  
  Send keys, documents, and permitted local parcels between Elamanchili and nearby villages without travelling yourself.  
  • Simple village & landmark pickup/drop selection (optional GPS pin)  
  • Live booking status updates & direct rider calling  
  • Secure 4-digit delivery OTP confirmation  
  • Strictly parcel pickup & drop (not food, grocery, or passenger rides)

## 3. Mandatory Policy URLs (Hosted on Cloudflare Pages Free)

- Privacy Policy: `https://<project>.pages.dev/privacy`
- Account Deletion: `https://<project>.pages.dev/delete-account`
- Terms & Conditions: `https://<project>.pages.dev/terms`

## 4. Data Safety Declaration Guide

| Data Type | Collected | Shared | Purpose |
| --- | --- | --- | --- |
| Name, Email, Phone | Yes | Assigned rider/customer only (booking coordination) | App functionality, Account management |
| Approximate / Precise Location (Optional) | Optional (user-triggered GPS pin) | Assigned rider for navigation | App functionality |
| Photos (Rider ID / profile image) | Riders only | Admin verification only (private bucket) | Fraud prevention & verification |
| Financial Info (UPI UTR reference) | Yes (pass verification) | Admin verification only | App functionality |

- Data encrypted in transit: **Yes** (HTTPS / WSS).
- Users can request data deletion: **Yes** (`/delete-account`).
- Aadhaar collected: **No**.

## 5. Closed Testing Requirement

If using a **personal** Play Developer account created on or after November 13, 2023:
- Run a **Closed Test** with at least **12 opted-in testers** continuously for **14 consecutive days**.
- Testers must actively opt in, install, and test Customer/Rider flows before applying for Production access.
- (Verified **Organization** accounts with DUNS are generally exempt.)
