# 5. Database

The complete SQL is `supabase/migrations/0001_trips.sql`. Run it as it is. Later changes go into a new file, never into this one.

| Table | One row is | Written by |
|---|---|---|
| `trips` | A trip | Owner |
| `people` | A person in a trip, with or without an account | Members |
| `stops` | A place in the plan | Members |
| `expenses` | An expense or a payment, with its split | Members |
| `trip_clock` | The change counter of a trip | Only the database |
| `trip_invites` | The current invite code | Only the functions |

## Security rules
- Row-level security is on for every table. A signed-in user reaches a trip only as its owner or as a person in it who was not removed.
- `anon` has no access at all. Since October 2026 Supabase does not open new tables to apps by itself, so the migration grants exactly what is needed.
- The app has no DELETE right. Deleting sets `deleted_at`, so other phones learn about it.
- The app cannot choose `rev`, move a row to another trip, change an owner, or link someone else's account.
- `private` functions are not reachable from the app's API. Every `security definer` function has an empty `search_path` and checks the user itself.

## Functions the app calls
| Function | Who | Does |
|---|---|---|
| `create_invite(target)` | Owner | New code, valid for 7 days; the old one stops |
| `get_invite(invite)` | Signed in, has the code | Trip name, dates and free names only |
| `join_trip(invite, person, new_name)` | Signed in, has the code | Takes a free name, or adds a new one when `person` is null |
| `delete_my_account()` | The user | Deletes the account and its trips |

An invite code has 10 characters from 32, about 50 bits, so guessing is not practical.

## Tested
`tests/database.test.ts` runs this exact file on a real Postgres engine (PGlite) and checks: strangers and signed-out users, `rev`, invites, removing people, wrong splits, deleting accounts. `auth.uid()` is a stand-in there, so check the same things once with two real accounts in Phase 5.

**Known limit:** there is no limit on how many trips or rows a user can create. Add one before promoting the app widely.
