# 1. What the app does

**For:** a group of friends planning a trip of a few days. **Problem:** the plan is in a chat, places are in a map app, and expenses are in someone's notes.

**Goal for the portfolio:** a real app that a visitor can install and use within a minute, and code that can be explained in an interview.

## Features

| ID | Priority | Feature | Done when |
|---|---|---|---|
| F1 | P1 | Trips: name, destination, dates, currency | Create, edit, delete with undo; the list shows upcoming, current and past trips |
| F2 | P1 | Day plan with stops | Add, edit, delete with undo, drag to reorder, move to another day; every change is still there after closing the app |
| F3 | P1 | "Ideas" list | Stops without a day; they can be moved into a day and back |
| F4 | P1 | Place search and map | Search a place, add it; numbered pins match the day list |
| F5 | P1 | Driving route for a day | Line on the map, distance and time between stops; clear message when it is not available |
| F6 | P1 | People and shared expenses | Equal, by shares or exact split; totals always add up |
| F7 | P1 | Settle up | Shows who pays whom; "Mark as paid" records it |
| F8 | P1 | Offline | Everything except search, route, weather, sign-in and sharing works in airplane mode |
| F9 | P1 | Enter as a guest, or with Google or GitHub | First screen asks; a guest can sign in later and keep all trips |
| F10 | P1 | Share a trip by link or code | A friend joins, picks their name, and both see changes within a few seconds |
| F11 | P1 | Remove a person, leave a trip, delete the account | The removed person loses access |
| F12 | P2 | Weather for the days of the trip | Only for days within the forecast |
| F13 | P2 | Save the map of a trip for offline use | Started by the user, within the limits in `04` section 6 |

## Not in version 1
Hotel or flight booking, chat, photos, AI plans, several currencies in one trip, walking or bus routes, iOS, push notifications, live location of friends.

## Quality
- Opens in under 3 seconds on a mid-range phone, release build.
- Usable with one hand and with TalkBack; text can be enlarged to 200%.
- Free to run: no service that needs a card.
