# 8. Testing

## Automatic
`npm run check` runs the types, lint and unit tests. Tests run in Node: `core` directly, `Store` on real SQLite. `npm run test:rules` runs the Firestore code and the security rules in the local emulator; run it after every change to `firebase/` or `data/firestore*.ts`. There are no automatic screen tests, so the list below matters.

Add a test for every new rule in `core`, every change to `Store` or sync, and every bug before fixing it. The random test in `sync.test.ts` must keep passing: it makes 400 edits on two phones and checks that both end the same.

## On the device
Use a real phone at least at the end of each phase.

- [ ] Fresh install, guest, first trip in under a minute
- [ ] Airplane mode: create a trip, 5 stops, 3 expenses, restart the phone, all there
- [ ] Back to online: everything reaches the second device, nothing twice
- [ ] Airplane mode on during sync, and app closed during sync
- [ ] Both devices edit the same stop and the same expense offline
- [ ] INR, JPY and KWD amounts, with a phone set to a language that writes decimals with a comma
- [ ] Phone clock in another time zone: trip days do not move
- [ ] Text at 200%, small screen (360 dp), TalkBack through add stop and add expense
- [ ] System Back from every screen, keyboard open on every form
- [ ] Rotate, split screen, app in the background for 30 minutes
- [ ] GitHub sign-in: success, closed browser, no internet
- [ ] Release APK, not only debug

Useful: `adb devices`, `adb logcat -s ReactNativeJS AndroidRuntime`, `adb exec-out screencap -p > shot.png`.

## Reporting
Write the real result. "Not checked" is a good answer; "should work" is not. Things not checked go to `docs/10-PROGRESS.md`.
