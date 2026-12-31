# TripMate

An Android app to plan a trip with friends: a plan for each day, places and driving routes on a map, and shared expenses that show who owes whom. It works without internet and as a guest out of the box; signing in with GitHub adds cloud sync and trip sharing.

**Stack:** React Native, Expo 58, TypeScript, expo-sqlite, Firebase (Auth, Cloud Firestore), MapLibre v11 with OpenStreetMap data.

**Status:** Phases 0–7 implemented. See [`docs/10-PROGRESS.md`](docs/10-PROGRESS.md) for verified emulator checks and what still needs a real phone and a live Firebase project.

## Screenshots

| Trips | Day Plan | Map & Route |
| :---: | :---: | :---: |
| <img src="docs/screenshots/trips.png" width="220" alt="Trips list" /> | <img src="docs/screenshots/plan.png" width="220" alt="Day plan" /> | <img src="docs/screenshots/map.png" width="220" alt="Trip map and route" /> |

| Shared Expenses | Trip People |
| :---: | :---: |
| <img src="docs/screenshots/expenses.png" width="220" alt="Shared expenses and settle up" /> | <img src="docs/screenshots/people.png" width="220" alt="People on trip" /> |

## Commands

```powershell
npm ci
npm run android   # needs an Android phone or emulator (Expo Go is not supported)
npm run check     # typecheck, lint, unit tests
npm run test:rules # Firestore security rules and sync, in the local emulator
npm run test:live # live checks against Photon & OSRM servers
```

### Release APK build (Windows)

```powershell
npx expo prebuild -p android --clean
Set-Location android
.\gradlew assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64"
```

Output: `android/app/build/outputs/apk/release/app-release.apk`. See [`docs/09-SETUP.md`](docs/09-SETUP.md) and [`docs/10-PROGRESS.md`](docs/10-PROGRESS.md) (`## For the user`) to connect Firebase, GitHub OAuth, the invite web page, and a release signing key.

## Credits

Map data © OpenStreetMap contributors. Vector tiles by OpenFreeMap, place search by Photon, driving routes by OSRM, weather forecast by Open-Meteo.
