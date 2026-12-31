# 7. Phases

Finish one, check it on a device, commit, and go straight on to the next. What needs the user goes to `## For the user` in `docs/10-PROGRESS.md`.

## Phase 0: the app opens on a phone
`npm ci`, `git init` with a first commit, `npm run check`, `npm run android`. `index.tsx` already shows two pins in Goa.
**Accept:** all checks pass · the map draws with streets and both pins · panning is smooth · no red error in logcat · a release build (`docs/09-SETUP.md`) also opens. This phase exists to find native build problems early.

## Phase 1: trips and shell
Theme, fonts, components, `StoreProvider`, entry screen (GitHub button present, guest works), trip list, create, edit and delete a trip, trip tabs.
**Accept:** a trip survives closing the app · wrong dates show a message at the field · undo works · shorter trip moves stops to Ideas (test).

## Phase 2: day plan
Day chips, Ideas, add, edit and delete stops, drag, move menu, the route line design.
**Accept:** drag in a day with 15 stops while it scrolls · order survives a restart · everything can be done without dragging, with TalkBack.

## Phase 3: places and map
Search, add by long press, pins, route, driving times, cache, attribution, weather (P2).
**Accept:** the numbers in list and map match · the same route is not fetched twice · airplane mode shows clear messages and never crashes · typing fast sends few requests.

## Phase 4: expenses
People as names, add and edit expenses with three split types, balances, settle up, payments.
**Accept:** the ₹100 among three example · balances add up to zero · after marking all payments as paid nobody owes · a used person cannot be removed.

## Phase 5: accounts and sync
GitHub sign-in, guest import, sync runner, status, failed changes, sign out.
Without the user's Firebase project, test with stand-ins and leave the real check under `NOT CHECKED`.
**Accept:** the same account on two devices shows the same trip · edits made in airplane mode arrive later · closing the app during sync loses nothing · with no `google-services.json` the guest app still works.

## Phase 6: sharing
Invites, invite page, join, live changes, remove a person, leave, delete the account.
**Accept, with two real accounts:** a friend joins by link and by code · changes appear within a few seconds · both edit the same stop offline and both edits survive · a removed person loses the trip · a third account sees nothing.

## Phase 7: finish
App icon and splash, About, offline map (P2), accessibility pass, start time, README with screenshots, signed APK.
**Accept:** the full checklist in `docs/08-TESTING.md` · the APK installs on a phone that never had the app.
