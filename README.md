# PSG Transport mobile app

Expo / React Native client for the PSG Transport Management API. The existing Vite client and Express/MongoDB backend remain separate projects.

## Run locally

1. Copy `.env.example` to `.env` for local development.
2. Set `EXPO_PUBLIC_API_TARGET` to `local` or `render`. Keep both URLs in `.env`: `EXPO_PUBLIC_API_URL_LOCAL` for your local backend and `EXPO_PUBLIC_API_URL_RENDER` for the deployed backend. Android emulators can use `http://10.0.2.2:5000/api` via `EXPO_PUBLIC_API_URL_LOCAL_ANDROID`; iOS simulators and web can use `http://localhost:5000/api`. Physical-device builds should use HTTPS or a reachable LAN URL. Restart Expo after changing the target.
3. Start the backend and ensure the phone/emulator can reach it.
4. Run `npm install`, then `npm start` for Expo Go, or build/install the custom development client before using `npm run start:dev-client`.

## EAS environments and native builds

The EAS profiles `development`, `preview` (staging), and `production` select EAS environments with the same names. Each profile selects the Render target using `EXPO_PUBLIC_API_TARGET=render`; set `EXPO_PUBLIC_API_URL_RENDER` separately in each Expo dashboard environment as needed. The profiles set `EXPO_PUBLIC_APP_ENV`; preview and production require HTTPS. The API URLs are public app configuration, not secrets; never put credentials or private keys in an `EXPO_PUBLIC_*` variable. The native SQLite outbox uses SQLCipher; rebuild native binaries after changing this plugin configuration.

Production builds reject non-HTTPS API URLs. The app uses Expo Updates with the fingerprint runtime policy and separate `development`, `preview`, and `production` channels. Build a new native binary whenever a native dependency or config changes; publish only to the matching channel, and validate preview updates before production.

Build a push-capable development client with `npx eas-cli build --profile development --platform android` or `--platform ios`. Expo Go cannot receive remote push notifications on Android. Configure FCM and APNs credentials in EAS for remote push delivery.

The backend defaults to port `5000`. Android emulators can use `http://10.0.2.2:5000/api`; iOS simulators can usually use `http://localhost:5000/api`. Use HTTPS for deployed builds.

## Offline submissions

Custom native builds keep unsent trip sheets, advance requests (including an attached proof image), vehicle requests, and pending-request cancellations in an encrypted SQLCipher SQLite queue. Expo Go does not include SQLCipher, so offline submissions require an EAS/custom development build. The queue is scoped to the signed-in user and syncs when connectivity returns or the app is reopened. Each create operation carries an idempotency key so a lost response does not create a duplicate. A server validation/permission error is marked failed and shown in the queue status; retrying it will not alter the queued payload, so invalid data must be addressed before it can sync. Offline data is local to that installation and is lost if the app is uninstalled or its secure storage is cleared. The queue is not available in Expo Web.

## Native authentication

Native apps send `client: "native"` to the login, refresh, logout, and password-change endpoints. The API returns a rotating refresh token in the response body for native clients; native builds store it with Expo SecureStore and keep the short-lived access token in memory. Expo Web uses the API's HTTP-only refresh cookie and keeps its short-lived access token in memory; it does not store refresh tokens in browser storage. Browser authentication in the existing Vite client uses the same HTTP-only refresh-cookie flow.

When opening the Expo Web preview at `http://localhost:8081`, allow that origin in the backend `CLIENT_URL` setting (the backend `.env.example` includes the standard Expo Web development origins). Restart the backend after changing `CLIENT_URL`.

## Included workflows

- Role-aware dashboard with fleet, compliance, driver, and (admin-only) account charts and KPIs.
- Fleet search, type/status filters, pagination, vehicle create/edit/delete, document expiry dates, and proof image upload.
- Driver trip list and paginated trip-sheet history, with odometer/fuel submissions.
- Driver trip-advance requests linked to active assignments, generated request/payment receipts, optional proof images, and admin/transport-officer review/acknowledgement.
- Transport-user vehicle requests, request history pagination, and cancellation.
- Assignment search, status/type/date filters, pagination, request approval/rejection, and assignment completion/cancellation.
- Paginated trip-sheet history for managers and assigned drivers.
- Service-history search, vehicle/type/status/date filters, pagination, statistics, create/edit, and admin deletion.
- People search, role/status filters, pagination, full account and driver-profile edits, account activation/deactivation, generated temporary credentials, and password reset.
- Profile editing and password changes, including forced password changes and native idle-timeout sign-out.

## Validate

Run `npm run typecheck` to check TypeScript types. `npx expo-doctor` checks the Expo configuration and dependencies.

## Store submission

Before submission, add the institution's public privacy-policy URL to the App Store and Play Console listings and complete their privacy/data-safety declarations from the backend's actual collection and retention practices. The offline queue uses SQLCipher with its key stored in platform secure storage; review the store export-compliance questions for this encryption implementation rather than assuming a platform-managed-encryption exemption.
