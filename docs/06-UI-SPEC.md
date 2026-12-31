# 6. Screens and design

**Idea:** Indian highway signs. The current trip is a green board with a white frame, days are yellow-capped milestones, and the day plan is a road line whose pin numbers match the map.

## Colours (`theme.ts`)
| Name | Use |
|---|---|
| `board`, `boardDeep` | Headers, trip board, route line, pins, selected chips |
| `boardSoft`, `boardFaint` | Second buttons; quiet text on a board |
| `marigold`, `marigoldSoft` | Pin numbers, day tag, driving times |
| `ink`, `muted`, `page`, `surface`, `line` | Text, background, cards, field borders |
| `danger`, `good` | Delete, errors, "you owe"; "you get back" |

Gradients are in `gradients`: marigold with dark text for the main button, red for the final delete, green for boards. No purple. One main button per screen; others use `outline`. A delete button that asks first uses `dangerQuiet`.

Colour is never the only signal: "You owe ₹340" is written out.

Font: Overpass 400 to 800, drawn from highway sign lettering. Sizes 13, 15, 17, 22, 32. Spacing 4, 8, 12, 16, 24, 32. Corners 14, sheets 20. Light theme only in version 1. No glass effects, no emoji as icons.

## Trip navigation
`FloatingTabBar`: a white capsule over the screen, 16 dp from the sides. Every tab keeps its size; on a change only the marigold pill and the label colour fade (160 ms, off with reduced motion). Screens leave `useTabBarSpace()` free at the bottom; the map runs behind the bar.

## Screens
- **Entry:** app name, one sentence, a small route drawing, two buttons. Under guest: "Trips stay on this phone. You can sign in later."
- **Trips:** current trip large with "Day 2 of 5", then upcoming, then past. Button "New trip". Empty: "No trips yet" and the same button.
- **Trip, Plan tab:** day chips across the top with date and weather, Ideas last. Below, the line with stops: number, name, time, note, and driving time between two stops. Grip on the right, button "Add stop".
- **Trip, Map tab:** full-size map, the same day chips, a bottom card for the chosen pin.
- **Trip, Expenses tab:** trip total and your balance, settle-up list, then expenses by date. Button "Add expense".
- **Trip, People tab:** names, who has joined, Invite. Trip settings for the owner.
- **Add expense:** amount first with a large number field, then title, who paid, split. The split shows each person's amount while typing.
- **Join, Settings, About.**

## Behaviour
- Touch areas at least 48 × 48. Labels stay visible above inputs. The keyboard never covers the field or the Save button.
- Forms open as a full screen or a sheet; Back asks only when something would be lost.
- Pressed buttons darken and shrink slightly. A dragged stop lifts with a shadow and its number changes after the drop. Movements take 150 to 250 ms and stop when the phone asks for reduced motion.
- Every list has loading, empty and error states. Names of 40 characters and text at 200% must not break a row.
- Android edge-to-edge: respect the safe areas at top and bottom. System Back always works.
