# Test report: Pixel, release-3.1.0

Started 2026-12-17T05:07:01.661Z. Wall time 4.3 min.

| Result | Tests |
| --- | --- |
| Pass | 112 |
| Fails because of a logged bug | 0 |
| Unexpected failure | 1 |
| Passes although a logged bug says it should fail | 0 |
| Flaky | 0 |
| Skipped | 2 |
| Total | 115 |

## By file

| File | Pass | Logged bug | Other |
| --- | --- | --- | --- |
| device/backup.spec.ts | 0 | 0 | 1 |
| device/device.spec.ts | 15 | 0 | 1 |
| device/share.spec.ts | 3 | 0 | 0 |
| device/theme.spec.ts | 1 | 0 | 0 |
| device/update-from-release.spec.ts | 1 | 0 | 0 |
| device/upgrade.spec.ts | 1 | 0 | 0 |
| device/use-mode.spec.ts | 4 | 0 | 0 |
| tests/flows-app.spec.ts | 28 | 0 | 1 |
| tests/flows-caster.spec.ts | 23 | 0 | 0 |
| tests/flows-lists.spec.ts | 28 | 0 | 0 |
| tests/flows-martial.spec.ts | 8 | 0 | 0 |

## Tests failing because of a logged bug

## Needs attention

- unexpected failure: device/device.spec.ts: installed app > screenshots of the main screens
  Error: the screen dump shows no WebView

