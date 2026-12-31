# TripMate: project rules

An Android app (React Native, Expo) to plan a trip with friends: day plan, map, shared expenses. Works offline and as a guest.

## Read before coding
- `docs/03-CODE-GUIDE.md`: how code is written here, and what already exists.
- `docs/04-LOGIC.md`: exact behaviour of every feature. Do not invent alternatives.
- `docs/02-ARCHITECTURE.md`: folders and data flow.
- `docs/07-PHASES.md`, `docs/10-PROGRESS.md`: what to do now.
- Expo changes with every release. Before using an Expo API, read `https://docs.expo.dev/versions/v58.0.0/`. MapLibre here is v11: its names (`Map`, `Marker`, `GeoJSONSource`, `Layer`) differ from older examples, so check its types in `node_modules`.

## Commands
- `npm run android` builds and opens the app; `npm start` when it is already installed. Expo Go does not work, because the map is native code.
- `npm run check` = typecheck + lint + tests. Run it before every commit.
- `npm run test:rules` tests the security rules in the local emulator. Run it when `firebase/` or `src/data/firestore*.ts` changes.
- `npm run test:live` calls the free map servers. Run it only when `src/lib/mapServices.ts` changes.
- `npx expo install <package>` to add a package, never plain `npm install`.

## Hard rules
1. **The phone is the source of the screen.** Screens read and write `Store` only. Only `sync.ts` writes trip data to the server.
2. **Guests get the full app** except sharing. With no `google-services.json`, everything except sign-in and sharing must work.
3. **`src/core` is pure TypeScript**: no React, Expo, SQLite or Firebase.
4. **Money is whole numbers** in the smallest unit (paise). Never a float, never `parseFloat`.
5. **All outside data goes through Zod**: server rows, map services, links, stored JSON.
6. **Never lose an edit.** A failed sync keeps the change, shows it, and tries again.
7. **The database decides who may do what.** Hiding a button is not security. The rules are `firebase/firestore.rules`. Never put a service account key in the project.
8. **No service that asks for a card.** No Google Maps, no paid API. Respect the limits in `docs/04-LOGIC.md` section 6.
9. **Never edit `android/`.** It is generated. Change `app.json` instead.
10. **No unfinished code:** no TODO, dead buttons, swallowed errors or fake data.
11. **Do not weaken or skip a test**, and never claim something works without running it. Say what was not checked.
12. **Files that already exist in `src/core`, `src/data` and `firebase/` are tested.** Change them only for a real reason, with a test, and note it in `docs/10-PROGRESS.md`.

## Git
Small commits: `feat(plan): drag stops between positions`. Never push, publish or deploy rules to the user's Firebase project without being asked. A new dependency must be free, maintained and recorded in `docs/10-PROGRESS.md`.
