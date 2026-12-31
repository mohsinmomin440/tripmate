# 4. Logic of every feature

## 1. Entering the app
1. First start: "Continue with Google", "Continue with GitHub" and "Continue as guest". Without `google-services.json`, signing in says "Accounts are not set up in this build."
2. The choice is remembered. Later starts go straight to the trips, also offline: a saved session is enough, do not wait for the server.
3. Guest → `openDb(null)`. Signed in → `openDb(user.id)`.
4. When a guest signs in and has trips, ask: "Move your 2 trips into this account?" Yes → `importGuestTrips`, then sync. No → they stay in guest mode.
5. Sign out with changes that are not sent: warn and offer "Sync now", "Sign out anyway" or "Cancel". The file stays on the phone, so the changes are sent after the next sign-in.
6. An invite link opened before signing in is kept and continues after sign-in.

## 2. Trips, days and stops
- A trip has 1 to 61 days. Creating one also creates its first person, the user: for a guest store `me:<tripId>` with `setMeta`, for an account set `user_id`.
- A stop's `day` is a number from 1, not a date, so moving the trip to other dates keeps the plan. `null` means Ideas.
- **Shorter trip:** stops after the last day move to Ideas in the same batch. Say how many before saving.
- **Order:** `position` is a decimal number. A stop dropped between 1 and 2 gets 1.5, so usually only one row changes. `moveStop` renumbers the day when the gap is used up.
- Dragging has a second way: a menu on each stop with Move up, Move down and Move to day. TalkBack users need it.
- `start_time` is only shown. It does not sort the list; if times are out of order show a small hint.
- Only the owner edits or deletes the trip itself. Every member edits stops, people and expenses.
- Delete shows an Undo message for 6 seconds.

## 3. Offline and sync
**On the phone** each row has `rev` (server version it is based on), `base` (server copy from before the local edit) and `seq`.

**One run, `syncAll`:**
1. Send waiting rows in the order trips, people, stops, expenses.
2. Ask for the `rev` of every trip the user can open. Fetch only rows newer than the phone's cursor.
3. A trip that was synced before and is not in the answer was deleted or is no longer shared: remove it from the phone and say so.
4. Send again what a merge left waiting.

**Two people change the same row:** the update says "only if rev is still 7". If not, fetch the server's row and merge field by field: a field I changed keeps my value, everything else takes the server's. If both changed the same field, the one who sends last wins. Fields that belong together are never mixed: `amount`, `paid_by`, `split`, `kind` move as one, so a split always adds up.

**The answer is lost:** the row's id was made on the phone, so sending it again cannot create a copy.

**Why `rev` is safe:** each trip has one clock document. A write changes the row and the clock in one transaction, so numbers become visible in order and nothing is skipped.

**When it runs** (`features/sync`, to be written): only one run at a time; a request during a run starts one more afterwards. Triggers: 1.5 s after a local change, app comes to the front, internet returns, Firestore says a trip changed, pull to refresh. After a network error wait 5 s, 15 s, 1 min, then 5 min; a trigger from the user resets it.

**Listening:** one query, the clocks where I am a member (`watchTrips`). It only means "run sync"; never use its content as data. Stop it in the background.

**What the user sees:** a small status: "Saved on this phone", "Syncing", "Up to date", "Offline, 3 changes waiting", or "1 change could not be saved" with the row and a way to edit or discard it (`failed()`). Never a blocking spinner.

Refusals to translate into plain words: `person_in_use`, `unknown_person`, `bad_split`, `owner_only`, `owner_stays`, `trip_missing`, `too_many_people`, and `not_allowed` for anything else the rules refuse. Discard: with an older server copy go back to it, otherwise delete the local row. This needs a small tested method on `Store`.

## 4. People and invites
- A person can be only a name, so expenses work before anyone joins.
- The owner taps Invite → `createInvite` → share `https://mohsinmomin440.github.io/tripmate/invite/#CODE` with the Android share sheet, with the code as text. A new code replaces the old one; it lasts 7 days.
- WhatsApp does not make `tripmate://` links clickable, so the link is a small web page with "Open in TripMate" and the code.
- Joining: sign in, `previewInvite` shows the trip and the free names, then "I am Mira" or "Add me as a new person" → `joinTrip` → sync.
- A person with expenses cannot be removed: say which expenses, and suggest changing them first. Only the owner removes a joined person; the invite then stops working. A member can leave under the same rule.

## 5. Expenses
- Amounts are whole numbers in the smallest unit: ₹1,250.50 is 125050. JPY has no decimals, KWD has three. Use `parseAmount` and `currencyDigits`.
- **Equal:** `splitByWeight` with 1 for each chosen person. **Shares:** whole numbers such as 2 and 1. **Exact:** typed amounts; Save stays off until "₹0.00 left".
- **Rounding:** ₹100 among three is 33.34, 33.33, 33.33. Leftover units go to the largest remainders, then by id, so every phone gets the same result.
- The currency cannot change once the trip has an expense.
- **Balance** = what a person paid − their share. All balances of a trip add up to zero.
- **Settle up:** the person who owes most pays the person who gets most, repeated. For *n* people this needs at most *n − 1* payments. It is short, not always the shortest possible; say so in the viva.
- "Mark as paid" saves a row with `kind: "payment"`, `paid_by` = who paid, `split` = `{ receiver: amount }`. The same balance formula then works with no special case. Payments are listed separately and are not counted in "Trip total".

## 6. Map services
All free and shared by everyone, so be careful. Send the User-Agent that is already in `mapServices.ts`. Never put a name, email or trip title in a request.

| Service | Rule |
|---|---|
| OpenFreeMap (map) | No key. An offline area may have at most 3,000 tiles and 50 MB, started by the user |
| Photon (search) | Fair use, no guarantee. Search 600 ms after typing stops, from 3 letters, at most one request a second |
| OSRM (route) | Non-commercial, at most one request a second. Car only |
| Open-Meteo (weather) | Non-commercial. Fetch once in 3 hours for a trip |

- **Search:** ignore an answer when the text has changed since. Search near the trip's stops first. A place can also be added by name only, or by a long press on the map.
- **Route:** only when the Map tab is open and a day has 2 to 25 stops with a location. Cache by the list of coordinates with `setMeta("route:…")`. On failure draw a straight dashed line, say "Route not available", and show no distance or time: a straight line is not a driving distance.
- **OSRM can snap a point to a road far away.** If the snapped point is more than 1 km from the stop, treat that part as not available. This needs `waypoints[].distance` in the schema.
- **Weather:** the forecast covers at most 16 days. Outside it show nothing. Always show when it was fetched if it is older than 6 hours.
- **Attribution must stay visible:** the map's own button, plus an About screen naming OpenStreetMap contributors, OpenFreeMap, Photon, OSRM and Open-Meteo.

## 7. Deleting an account
Explain first: own trips are deleted for everyone; in other people's trips the name and expenses stay. The user types DELETE → the user signs in once more, because Firebase deletes an account only shortly after a sign-in → `deleteCloudData` → delete the account → delete the phone file → entry screen. Closing the sign-in page deletes nothing. It needs internet.
