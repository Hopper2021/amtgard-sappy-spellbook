# Test report: phase 1 (bug fixes), desktop Chrome

Started 2026-11-27T02:57:47.047Z. Wall time 11.2 min.

The app under test is the production build of branch `fix/phase-1-points`. The suite ran twice in a row and all 452 tests gave the same result both times. This is the second run.

Against the baseline (`compare-with-baseline.txt`): the 106 tests that failed because of a logged bug all pass (the BUG-005 test had a mistake that made it fail for the wrong reason on the baseline; it was repaired and run against the old build, where it fails because of the bug), no test that passed on the baseline fails, and 12 tests are new. Three tests in `bugs-points.spec.ts` were renamed to describe the new behaviour, so the comparison lists them as removed and added. 23 snapshot files changed: 16 V8.6.4 martial lists now show their Look The Part section (BUG-009), and 7 `cleanup-*` snapshots of a made-up list that holds every spell now show 0 points on every level, because points are worked out from what a list holds (BUG-001).

| Result | Tests |
| --- | --- |
| Pass | 452 |
| Fails because of a logged bug | 0 |
| Unexpected failure | 0 |
| Passes although a logged bug says it should fail | 0 |
| Flaky | 0 |
| Skipped | 0 |
| Total | 452 |

## By file

| File | Pass | Logged bug | Other |
| --- | --- | --- | --- |
| archetype-consistency.spec.ts | 24 | 0 | 0 |
| bugs-points.spec.ts | 25 | 0 | 0 |
| flows-app.spec.ts | 28 | 0 | 0 |
| flows-caster.spec.ts | 23 | 0 | 0 |
| flows-lists.spec.ts | 27 | 0 | 0 |
| flows-martial.spec.ts | 8 | 0 | 0 |
| invariants-caster.spec.ts | 88 | 0 | 0 |
| invariants-martial.spec.ts | 16 | 0 | 0 |
| points-repair.spec.ts | 12 | 0 | 0 |
| saved-lists.spec.ts | 96 | 0 | 0 |
| snapshots-casters.spec.ts | 44 | 0 | 0 |
| snapshots-martial.spec.ts | 48 | 0 | 0 |
| snapshots-rules-data.spec.ts | 13 | 0 | 0 |

## Tests failing because of a logged bug

