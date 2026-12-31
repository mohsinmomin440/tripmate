# 9. Setup

## Phone and computer (Phase 0)
Already on this computer: Node 24, JDK 21, Android SDK 36 and 37, NDK 27 and 28.
1. Phone: Settings, About phone, tap Build number 7 times. Then Developer options, USB debugging on. Connect the cable and allow it. `adb devices` must show `device`.
2. `npm ci`, then `npm run android`. The first build downloads several GB and takes a while.
3. **Drive C has little free space** (about 22 GB when this was written). If it gets tight, close the terminals, set the Windows user variable `GRADLE_USER_HOME` to `D:\gradle`, and open a new one.

## Supabase (before Phase 5)
1. The free plan allows 2 active projects. If there is no room, pause one you do not need.
2. New project, region Mumbai (`ap-south-1`). No card.
3. SQL Editor: run the whole of `supabase/migrations/0001_trips.sql` once.
4. Authentication, URL Configuration: add `tripmate://auth/callback` to the redirect URLs.
5. Authentication, Providers: switch Email off.
6. Copy `.env.example` to `.env` and fill in the project URL and the **publishable** key. Build the app again; the values are put in at build time.

A free project pauses after a week without use. The app keeps working on the phone, and Restore in the dashboard starts it again.

## GitHub sign-in
1. GitHub: Settings, Developer settings, OAuth Apps, New OAuth App.
2. Callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Put the client ID and secret into Supabase, Authentication, Providers, GitHub. The secret goes only there, never into chat, code or `.env`.

A GitHub OAuth App has one callback, so do not reuse the one from Resume Builder.

## Invite page (Phase 6)
Publish `invite/index.html` with GitHub Pages of the `tripmate` repository. If the repository gets another name, change the address in the page and in the app.

## Release APK
```powershell
npx expo prebuild -p android
cd android
.\gradlew assembleRelease
```
The result is `android\app\build\outputs\apk\release\app-release.apk`. Expo signs it with a public debug key, which is fine for testing and **not for sharing**: anyone could sign an "update" with it.

Before the first public release the user makes a private key once, outside this folder, and types the passwords themselves:
```powershell
keytool -genkeypair -v -keystore D:\keys\tripmate.keystore -alias tripmate -keyalg RSA -keysize 4096 -validity 10000
```
Then sign with `apksigner` from the Android build-tools, and check with `apksigner verify --print-certs`. **Back up the key.** Without it, phones refuse every later update.

Raise `version` and `android.versionCode` in `app.json` for each release. Publish the APK in GitHub Releases, after asking the user.
