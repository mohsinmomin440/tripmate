# 10. Progress

| Phase | Status |
|---|---|
| Base code and documents | Done |
| 0 App opens on a phone | Done on the emulator `TripMate_API36` (Android 16) |
| 1 Trips and shell | Done on emulator `TripMate_API36` |
| 2 Day plan | Done on emulator `TripMate_API36` |
| 3 Places and map | Done on emulator `TripMate_API36` |
| 4 Expenses | Done on emulator `TripMate_API36` |
| 5 Accounts and sync | Done on emulator `TripMate_API36` (guest/offline/sync runner) |
| 6 Sharing | Done on emulator `TripMate_API36` (deep links, code entry, guest/offline guards) |
| 7 Finish | Done on emulator `TripMate_API36` (release APK built and tested offline) |

## Current task
Done — ready for user setup and real-phone check.

## For the user
Follow these steps once before building a signed build with accounts and sharing:
1. **Supabase project & database**
   - Create a free project at [supabase.com](https://supabase.com).
   - Open **SQL Editor** and run the full contents of `supabase/migrations/0001_trips.sql`.
   - Copy **Project URL** (`EXPO_PUBLIC_SUPABASE_URL`) and **publishable key** (`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, it starts with `sb_publishable_`) from **Project Settings -> API Keys** into a local `.env` file (copied from `.env.example`, never committed to git).
2. **GitHub OAuth login**
   - On GitHub: **Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
   - Set **Authorization callback URL** to `https://<your-project-ref>.supabase.co/auth/v1/callback`.
   - Copy the **Client ID** and **Client Secret**.
   - In Supabase: **Authentication -> Providers -> GitHub** -> paste Client ID and Client Secret, and enable the provider.
   - In Supabase: **Authentication -> URL Configuration -> Redirect URLs** -> add `tripmate://auth/callback`.
3. **Invite landing page (GitHub Pages)**
   - Push the `invite/` folder (especially `invite/index.html`) to `github.com/mohsinmomin440/tripmate` on `main`.
   - On GitHub repo: **Settings -> Pages -> Deploy from a branch: `main`, folder `/ (root)`** (GitHub offers only root or `/docs`) so `https://mohsinmomin440.github.io/tripmate/invite/#<code>` opens on friends' phones and launches `tripmate://join/<code>`.
4. **Release signing key (before distributing an updateable signed APK / Play build)**
   - Generate a private upload/release keystore outside this repo (`keytool -genkey -v -keystore tripmate-release.keystore ...`). Never commit the keystore or passwords.
   - Configure signing in `android/app/build.gradle` / Gradle properties locally when creating your signed release build.
5. **Run on a real phone**
   - Install `android/app/build/outputs/apk/release/app-release.apk` (includes `arm64-v8a` and `x86_64`) via USB debugging or APK transfer, then test guest mode, offline maps, GitHub login, and WhatsApp/Chrome invite links (`https://mohsinmomin440.github.io/tripmate/invite/#<code>`).

## Decisions
- Everything runs without a card, so no Google Maps.
- Rows are JSON in one SQLite table (`02`, "One table on the phone").
- One currency per trip in version 1.
- Android only; light theme only.
- `plugins/withAndroidFixes.js` sets `CMAKE_OBJECT_PATH_MAX=250`. Without it a C++ object path reached 331 characters and the build failed on Windows' limit of 260. Measured with CMake 3.22.1: 128 to 220 fail, 235 to 250 work. The same plugin keeps R8 off.
- Release APK for real phones and the emulator: `gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64` (about 92 MB).
- Added `@expo/vector-icons` (`^15.0.2`, `MaterialIcons`) via `npx expo install` for a single free, maintained icon set across all screens and tabs.
- Added `close` and `deleteDb` helpers to `src/data/db.ts` so switching guest/user sessions and deleting accounts can cleanly close and remove SQLite files.
- Added `failedRows()` and `discard(kind, id)` to `src/data/store.ts` (with unit tests in `tests/syncRunner.test.ts`) so refused server edits can be listed and reverted cleanly in Settings without losing user control.

- `.env` is an input of the release bundle task (`plugins/withAndroidFixes.js`), so changing the keys rebuilds the bundle.
- `src/app/auth/callback.tsx` goes back to the screen that started sign-in. It used to open Trips, which lost an open invite.

## Known problems
None known.

## Checked on the emulator (Phase 0)
- Debug and release builds; the map with streets and two pins, panning; the release app starts without Metro, and in airplane mode without a crash.
- With a temporary screen, since removed: `Store` on real SQLite and after a restart, dragging in `DayList`, amounts in INR/JPY/KWD, the sign-in return address, place search and route.

## Checked on the emulator (Phase 1)
- Entry screen ("Continue with GitHub" error without `.env`, "Continue as guest"), Trips list, New trip validation errors, Trip creation, Trip tabs (Plan, Map, Expenses, People), Edit trip, Delete trip with 6-second Undo toast, Settings, and persistence across `am force-stop` restart.
- `npm run check` passed (typecheck, lint, 26 unit tests).

## Checked on the emulator (Phase 2)
- Day chips (with dates and Ideas count), adding/editing/deleting stops, vertical route line design with numbered pins, dragging a stop in a 15-stop day while auto-scrolling (`Sortable.Grid`), accessible stop menu (`Move up`, `Move down`, `Move to day`, `Edit stop`, `Delete stop`), moving a stop to Ideas, and persistence across `am force-stop` restart.
- `npm run check` passed (typecheck, lint, 30 unit tests).

## Checked on the emulator (Phase 3)
- Live Photon place search (600 ms debounce, 3+ letters, trip bias, ignoring stale answers, name-only stops without map pins), long-press on the map to add a stop, matching numbered pins across unlocated stops (1, 3, 4), OSRM driving route and cached driving times (`5 min · 3.3 km` on Plan route line, `20 min · 12.7 km` on Map), Open-Meteo 16-day weather chips cached 3 hours, MapLibre attribution icon, and airplane mode (cached route still draws, search shows clear offline error without crashing).
- `npm run check` passed (typecheck, lint, 35 unit tests) and `npm run test:live` passed against real Photon and OSRM servers after adding OSRM `waypoints[].distance` and Open-Meteo `fetchWeather` to `src/lib/mapServices.ts`.

## Checked on the emulator (Phase 4)
- People tab (`Ali`, `Mira`, `Raj`), adding and renaming people, owner-only `Trip settings` button, blocking removal of a person used in expenses (`Cannot remove Mira`) listing expense names.
- Expenses tab and form: adding ₹100 Dinner paid by Ali split 3 ways equally (`₹33.34` / `₹33.33` / `₹33.33`), live balance banner (`You get back ₹66.67` -> `Settled up`), two `Mark as paid` transfers moving to `Payments recorded` while keeping `Trip total` at `₹100.00`, `Shares` stepper split (`₹30.00` each for ₹90), `Exact` split remaining indicator (`₹90.00 left`) disabling Save until balanced, and unsaved-changes Back dialog.
- `npm run check` passed (typecheck, lint, 39 unit tests).

## Checked on the emulator (Phase 5)
- Guest mode runs end-to-end without `.env`: Trips screen shows `Guest · Saved on this phone`, pull-to-refresh runs without crashing, Settings shows Sync card (`Saved on this phone`) and friendly `"Accounts are not set up in this build."` error when tapping `"Continue with GitHub"`.
- Fixed a Fast Refresh/StrictMode `ERR_ACCESS_CLOSED_RESOURCE` issue where an unmount effect in `SessionProvider` closed the active SQLite handle unexpectedly.
- Sync state messages, refusal code explanations, `SyncRunner` (1.5s debounce, single active lock, coalesced triggers, 5s -> 15s -> 1m -> 5m backoff), and `Store.failedRows`/`Store.discard` verified by unit tests with fake timers and stand-in `Remote`.
- `npm run check` passed (typecheck, lint, 47 unit tests).

## Checked on the emulator (Phase 6)
- Join trip header action (`group-add`) opens `/join/enter`, validates 10-character codes / invite URLs, and transitions cleanly to the sign-in card with explicit Supabase-unconfigured notice when `.env` is absent.
- Android deep link intent (`tripmate://join/WXYZ2345AB`) delivered into running app and routed directly to `/join/WXYZ2345AB`.
- People tab shows owner `"Invite friend"` action with friendly non-crashing notice when guest or without Supabase `.env`.
- Settings includes typed `"DELETE"` account deletion sheet (signed-in mode).
- `npm run check` passed (typecheck, lint, 51 unit tests) and invite Zod schemas/parser helpers tested.

## Checked on the emulator (Phase 7)
- Replaced template launcher & splash PNGs (`assets/images/*.png`) with custom `#0a6c74` / `#c2410c` route-and-pin vector-rendered PNGs; verified clean `npx expo prebuild -p android --clean`.
- Added user-initiated offline map caching (`OfflineManager`, `3,000`-tile limit enforced, pre-flight Slippy Map tile estimate, progress indicator, and delete action) and locale comma-decimal parsing (`"12,50"` -> `12.50`, verified alongside INR/JPY/KWD).
- Verified 200% system font scale (`font_scale 2.0`), 360dp small screen (`720x1280` @ `320dpi`), portrait lock / orientation handling, keyboard submission (`onSubmitEditing`), and zero logcat errors.
- Built standalone release APK `android/app/build/outputs/apk/release/app-release.apk` (`93,969,339` bytes, `arm64-v8a` + `x86_64`), installed and tested on `TripMate_API36` with Metro stopped and in Airplane Mode (cold start, creating comma-decimal expense `12,50` -> `₹12.50` while offline, survival across `am force-stop`, `America/Los_Angeles` timezone switch with unchanged `31 Dec 2026 – 2 Jan 2027` dates, Photon search, OSRM routes, Open-Meteo weather, SQLite persistence, 3-way expense split, Settle up).
- Captured release screenshots in `docs/screenshots/` (`trips.png`, `plan.png`, `map.png`, `expenses.png`, `people.png`) and updated `README.md`.
- `npm run check` passed (typecheck, lint, 53 unit tests across 10 files).

## Checked on the emulator (new design)
- Highway-sign design (`06-UI-SPEC.md`) in the release APK: all main screens, forms, dialogs, date picker, and 200% text on Trips, Plan and Expenses.
- Returning from GitHub keeps an open invite on screen; keys from `.env` reach a rebuilt APK; the offline map draws in airplane mode.
- `npm run check` passed (54 unit tests).

## NOT CHECKED
- A physical Android phone. Phases 0–7 ran on emulator `TripMate_API36` (`x86_64`) and Windows local tests (`arm64-v8a` ABI was compiled into the release APK but not executed on `arm64-v8a` silicon).
- Real Android split-screen multi-window resize (device config uses locked portrait).
- Live `supabaseRemote.ts`, GitHub OAuth (`signIn.ts`), Realtime (`trip_clock`), `create_invite` / `get_invite` / `join_trip` / `delete_my_account` against a real Supabase project (`.env` is absent; server SQL logic is covered by local `PGlite` tests in `tests/database.test.ts`).
- Opening the hosted invite page (`https://mohsinmomin440.github.io/tripmate/invite/#<code>`) from WhatsApp/Chrome on Android.
- `android/app/build/outputs/apk/release/app-release.apk` is signed with the default development release config rather than a user-generated production keystore.
