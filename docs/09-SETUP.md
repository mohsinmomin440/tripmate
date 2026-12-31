# 9. Setup

## Phone and computer (Phase 0)
Already on this computer: Node 24, JDK 21, Android SDK 36 and 37, NDK 27 and 28.
1. Phone: Settings, About phone, tap Build number 7 times. Then Developer options, USB debugging on. Connect the cable and allow it. `adb devices` must show `device`.
2. `npm ci`, then `npm run android`. The first build downloads several GB and takes a while.
3. **Drive C has little free space** (about 22 GB when this was written). If it gets tight, close the terminals, set the Windows user variable `GRADLE_USER_HOME` to `D:\gradle`, and open a new one.

## Firebase (accounts, sync and sharing)
Free Spark plan. Do not upgrade to Blaze: that is the one that asks for a card.
1. [console.firebase.google.com](https://console.firebase.google.com): Create a project, name `tripmate`. Google Analytics off.
2. Add app, Android, package name `com.mohsinali.tripmate`. Download `google-services.json` and put it in the root of this project. It is not in git.
3. Project settings, Your apps, Add fingerprint. Add both, or GitHub sign-in fails:
   - development builds, SHA-1: `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`
   - the signed release APK, SHA-256: `37e3adda3d4934c19e013217003c43e84deddce99c749b808bae304f3d8f8708`
4. Firestore Database, Create database, production mode, location `asia-south1` (Mumbai). The location cannot be changed later.
5. Publish the rules: Firestore, Rules, paste `firebase/firestore.rules`, Publish. Or `firebase deploy --only firestore:rules --project <project id>`.

## Google sign-in
Firebase: Authentication, Get started, Sign-in method, Google, Enable. Choose the public name `TripMate` and a support email, Save. Nothing else is needed.

## GitHub sign-in
1. Firebase: Authentication, Get started, Sign-in method, GitHub. Copy the callback address shown there: `https://<project id>.firebaseapp.com/__/auth/handler`.
2. GitHub: Settings, Developer settings, OAuth Apps, New OAuth App. Homepage: the repository. Callback URL: the address from step 1.
3. Put the client ID and a new client secret into the Firebase page and save. The secret goes only there, never into chat, code or a file.

A GitHub OAuth App has one callback, so do not reuse the one from Resume Builder.

After `google-services.json` is added or changed: `npx expo prebuild -p android --clean`, then build again.

## Firebase on this computer
Needs the Firebase CLI and Java 21. No account and no internet.
- `npm run test:rules` starts Firestore, runs the tests and stops it.
- To run the app against it: `firebase emulators:start --project demo-tripmate`, and `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=10.0.2.2` in `.env` (the Android emulator's name for this computer). The sign-in page is then a stand-in for GitHub. A release build also needs `android:usesCleartextTraffic="true"` in the generated manifest. **Remove the line from `.env` before a real build.**

## Invite page (Phase 6)
Publish `invite/index.html` with GitHub Pages of the `tripmate` repository. If the repository gets another name, change the address in the page and in the app.

## Release APK
```powershell
npx expo prebuild -p android
cd android
.\gradlew assembleRelease "-PreactNativeArchitectures=arm64-v8a"
```
`arm64-v8a` is for phones (about 32 MB). The emulator can also run `x86_64`, which doubles the size, so leave it out of a release.

Gradle signs the result with a public debug key: fine for testing, **not for sharing**. Sign it again with the private key, which stays outside this folder:
```powershell
apksigner sign --ks <path>\tripmate.keystore --ks-key-alias tripmate --out ..\release\TripMate-1.0.0.apk app\build\outputs\apk\release\app-release.apk
apksigner verify --print-certs ..\release\TripMate-1.0.0.apk
```
`apksigner` is in the Android build-tools. **Back up the key and its password.** Without them, phones refuse every later update.

Raise `version` and `android.versionCode` in `app.json` for each release. Publish the APK in GitHub Releases, after asking the user.
