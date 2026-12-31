# 2. Architecture

## Stack
| Part | Choice | Why |
|---|---|---|
| App | Expo 58, React Native 0.88, TypeScript strict | Native Android app, one language |
| Navigation | Expo Router | Files are screens; invite links work by themselves |
| Data on the phone | `expo-sqlite` | The app must work offline |
| Server | Firebase: Auth and Cloud Firestore | Free Spark plan, no card, security in one rules file |
| Map | MapLibre with OpenFreeMap | No key, no card |
| Search, route, weather | Photon, OSRM, Open-Meteo | No key, no card |
| Drag and drop | `react-native-sortables` | Maintained, works with the installed Reanimated |
| Checks | Zod, Vitest, Firestore emulator | Rules are tested without a phone |

React state and `useSyncExternalStore` are enough. Do not add Redux, Zustand, React Query, an ORM or a UI kit.

## Data flow

```
 screen ──reads──> Store (SQLite on the phone) <──writes── screen
                      │  ▲
             waiting  │  │  received, merged
                      ▼  │
                    sync.ts ──> Firestore (documents + security rules)
                      ▲                 │
                      └── "trip changed" (listener)
```

A screen never waits for the internet. It writes to the phone, the screen updates at once, and sync runs later.

## Folders

```
src/
  app/                   screens (Expo Router), thin: get data, show a feature
    _layout.tsx          providers and fonts
    index.tsx            entry (guest / GitHub) or the trip list
    trip/[id]/           tabs: plan, map, expenses, people
    join/[code].tsx      opened by tripmate://join/CODE
  core/      *           pure rules: rows, merge, money, plan
  data/      *           Store, sync, Firestore, guest import
  lib/       *           Firebase start, map services
  features/              trips, plan, map*, expenses, people, auth*, sync
  components/            Button, Field, Sheet, Toast, EmptyState
  theme.ts               colours, spacing, type
firebase/firestore.rules * who may read and write what
invite/ *                small web page behind invite links
tests/ *
```

`*` already exists. Imports go one way: `app → features → data/lib → core`.

## One table on the phone
`Store` keeps every trip, person, stop and expense as JSON in one SQLite table with the sync state beside it. A trip has a few hundred rows, so reading a whole trip is fast, and a new field needs no migration on the phone. When a field is added later, give it a `.default()` in `rows.ts`, or old data on phones cannot be read.

## Accounts
Each user has a separate database file, and the guest has another. Signing out closes the user's file and returns to the entry screen. Nothing is mixed.
