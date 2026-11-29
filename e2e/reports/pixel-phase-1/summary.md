# Test report: Pixel, phase-1

Started 2026-11-29T08:56:49.011Z. Wall time 3.1 min.

| Result | Tests |
| --- | --- |
| Pass | 90 |
| Fails because of a logged bug | 7 |
| Unexpected failure | 0 |
| Passes although a logged bug says it should fail | 0 |
| Flaky | 0 |
| Skipped | 1 |
| Total | 98 |

## By file

| File | Pass | Logged bug | Other |
| --- | --- | --- | --- |
| device/device.spec.ts | 5 | 7 | 0 |
| tests/flows-app.spec.ts | 27 | 0 | 1 |
| tests/flows-caster.spec.ts | 23 | 0 | 0 |
| tests/flows-lists.spec.ts | 27 | 0 | 0 |
| tests/flows-martial.spec.ts | 8 | 0 | 0 |

## Tests failing because of a logged bug

### BUG-003: Android back gesture leaves the app instead of going back one screen

5 tests

- device/device.spec.ts: system back button > from a list, back returns to the home screen and the app stays open
- device/device.spec.ts: system back button > from the editor, back returns to the list and the app stays open
- device/device.spec.ts: system back button > from /createList, back returns to the home screen and the app stays open
- device/device.spec.ts: system back button > from /patchNotes, back returns to the home screen and the app stays open
- device/device.spec.ts: system back button > from /bugsAndFeatures, back returns to the home screen and the app stays open

### BUG-011: Android 15 and newer: the top of the header buttons sits under the status bar and ignores taps

2 tests

- device/device.spec.ts: status bar > the header buttons start below the status bar
- device/device.spec.ts: status bar > a tap near the top of the back arrow goes back

