# 3. Code guide

## What already exists
Read these before writing anything. They are the standard for new code.

| File | What it gives you |
|---|---|
| `core/rows.ts` | Zod schemas and types for all rows. Names match the Firestore documents |
| `core/money.ts` | `parseAmount`, `splitByWeight`, `balances`, `settle`, `currencyDigits` |
| `core/plan.ts` | `dayCount`, `dateOfDay`, `stopsOfDay`, `moveStop` |
| `core/merge.ts` | Joins two edits of the same row |
| `data/store.ts` | `list`, `get`, `save`, `batch`, `subscribe`, small values with `getMeta`/`setMeta` |
| `data/sync.ts` | `syncAll(store, remote)` |
| `data/firestoreRemote.ts` | The server side of sync: a transaction for each row |
| `data/firestoreInvites.ts`, `data/firestoreAccount.ts` | Create, preview and join an invite; delete an account's data |
| `data/importGuest.ts` | Moves guest trips into an account |
| `lib/mapServices.ts` | `searchPlaces`, `fetchRoute`, already spaced to one request a second |
| `features/map/TripMap.tsx` | Map with numbered pins and a route line |
| `features/plan/DayList.tsx` | Drag list for one day |
| `features/auth/signIn.ts` | GitHub sign-in through the browser |

`core`, `data/store`, `data/sync`, `importGuest`, the `firestore*` files and the security rules have automated tests, and `mapServices` was run against the real servers. `TripMap`, `DayList` and `db.ts` ran on the emulator in Phase 0. What still needs a real Firebase project is in `10-PROGRESS.md`.

## Reading data
```tsx
const useRows = <K extends Kind>(kind: K, tripId: string): Rows[K][] => {
  const store = useStore(); // from a context in _layout.tsx
  return useSyncExternalStore(store.subscribe, () => store.list(kind, tripId));
};

const stops = useRows("stops", tripId);
const today = stopsOfDay(stops, day); // sort and filter with core functions
```
`list` never returns deleted rows and returns the same array until something changes.

## Writing data
```tsx
// Always inside batch: one transaction, one screen update.
store.batch(() => store.save("stops", { ...stop, name }));

// A new row gets its id on the phone.
const id = Crypto.randomUUID(); // expo-crypto

// Delete, and undo it.
store.batch(() => store.save("stops", { ...stop, deleted_at: new Date().toISOString() }));
store.batch(() => store.save("stops", { ...stop, deleted_at: null }));
```
`save` checks the row with Zod and throws when it is wrong, so check the form first and show the message next to the field. Take the newest row with `store.get` before changing it; the one in a form may be old.

## Style
- TypeScript strict. No `any`, no `!`, no `as` to silence an error.
- Components under about 150 lines, one job each. Styles with `StyleSheet.create` and values from `theme.ts`.
- Names say what a thing is. Comments only explain why.
- Handle an error where something useful can be done: tell the user, keep their data, offer to try again.
- React Compiler is on, so do not add `useMemo` or `useCallback` by habit.
- Long lists use `FlatList`. Text inputs keep their own state and save on blur or on the Save button, not on every key.

## Android traps
- Start Metro without `CI=1`. With it, Metro does not notice changed files and the phone keeps showing old code.
- After changing `app.json` plugins or adding a native package: `npx expo prebuild -p android --clean`, then `npm run android`. A Metro reload is not enough.
- Do not turn on R8/minify in version 1. It can remove classes that native packages need, and then only the release build crashes.
- Test the release build on a phone before calling a phase finished; some faults never appear in the debug build.
- `URL`, `Intl` and `AbortController` on the phone are not the same code as in Node. Check them on the device once: amounts in INR and JPY, and GitHub sign-in.
- Keep `package.json` versions. `npx expo install --check` must stay clean.
