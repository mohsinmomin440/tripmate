# 5. Database

Cloud Firestore, on the free Spark plan. There is no server code of our own: the app talks to Firestore directly, and `firebase/firestore.rules` decides what each user may read and write. The phone keeps everything in SQLite and only sends changes, see `04-LOGIC.md`.

| Document | Holds | Written by |
|---|---|---|
| `clocks/{trip}` | `owner`, `members`, `people` (person → account or null), `rev`, current `invite` | Members, one allowed change at a time |
| `trips/{trip}` | The trip | Owner |
| `trips/{trip}/people/{id}` | A person, with or without an account | Members |
| `trips/{trip}/stops/{id}` | A place in the plan | Members |
| `trips/{trip}/expenses/{id}` | An expense or a payment, with its split | Members |
| `invites/{code}` | Only the trip id, to find the trip from a code | Owner |
| `passes/{user}` | The invite code this user typed | That user |

## Why there is a clock
Every write is a transaction on two documents: the row and the trip's clock. The clock's `rev` goes up by one and the row gets the same number. So:
- two phones can never get the same number, and none is skipped;
- a phone asks for "everything after 40" and reads only that, which keeps the free quota low;
- phones listen to one query, "clocks where I am a member", instead of every collection.

The clock also lists the members and people, because rules can open one known document but cannot search.

## What the rules guarantee
- Signed-out users and strangers reach nothing. Nobody can list trips, invites or passes.
- `rev` cannot be chosen, a row cannot move to another trip, a trip cannot change its owner.
- You can link only your own account, once per trip. Only the owner removes a joined person, the owner cannot be removed, and a removal ends the invite.
- Every field has a type and a size. An expense uses people of the trip, and its split adds up to the amount.
- Deleting sets `deleted_at`, so other phones learn about it. Real deletes are only for the owner, when the account is deleted.

## What the rules cannot do
- **`person_in_use`:** rules cannot search the expenses. The app checks before it removes a person and repeats if the trip changed meanwhile. A changed app could skip this, but its user is a member, who may edit those expenses anyway.
- **A split has at most 30 people.** Rules have no loops and stop after 1,000 steps.
- **There is no limit on how many trips a user can create.** Add one before promoting the app widely.

## Invites
A code has 10 characters from 32, about 50 bits, so guessing is not practical. It works for 7 days, and a new code replaces the old one.
1. The owner writes the code into the clock and `invites/{code}`.
2. A friend types the code. The app writes it to `passes/{friend}`, which lets the friend read the clock, the trip and its people while the code is valid. Never the places or expenses.
3. The friend picks a free name or adds one. The same transaction makes them a member.

## Free limits per day
50,000 reads, 20,000 writes, 20,000 deletes, 1 GiB stored. One edit costs 2 writes and a few reads. Without a card nothing can be billed: when a limit is reached, sync waits until the next day and the app keeps working on the phone.

## Tested
`npm run test:rules` runs the app's own sync, invite and delete code, and forged writes, against the real rules in the Firestore emulator on this computer.
