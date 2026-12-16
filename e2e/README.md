# End-to-end tests

These tests drive the built app in Chrome with Playwright. They run against the production build in `./build`, so they test what ships.

## Running

```
npm install
npm run build
npm run test:e2e
```

Chrome has to be installed. To use Playwright's own browser instead, run `npx playwright install chromium` once and set `E2E_CHANNEL=chromium`. The report is written to `e2e/reports/latest` (`results.json` and an HTML report in `html`). `npm run test:e2e:summary` prints a short summary and writes `summary.md` and `outcomes.json` next to it. `npm run test:unit` runs the Jest checks in `src`.

Environment variables:

- `E2E_BASE_URL`: test an app that is already being served, instead of `./build`.
- `E2E_STRICT=1`: run the tests for logged bugs as ordinary tests, to see their failures.
- `E2E_REPORT_DIR`: where to write the report.
- `E2E_RANDOM_STEPS`: steps per random sequence (60 by default).
- `E2E_COLOR_SCHEME=dark`: run with the browser in dark mode, so the app's default theme (same as the phone) is dark.

The whole suite takes about 20 minutes on two CPU cores. The random sequences are most of that.

## On an Android phone

```
node e2e/tools/pixel-run.js <label>
```

Plug in one phone with USB debugging on. The script builds the app as a test build, installs it as `com.swiftgard.app.e2e` next to the Play Store app (which it never touches), and runs the player flows and the checks in `e2e/device` inside the app's WebView. It needs Node.js, the Android SDK and a JDK 17 or newer (it uses the one that ships with Android Studio if `JAVA_HOME` is not set). The report, the log and the screenshots go to `e2e/reports/pixel-<label>`. `--skip-build` reuses the test build already on the phone, and `--check` only reports on the tools and the phone.

`--upgrade` also runs `e2e/device/upgrade.spec.ts`: it installs the app players have now (the V8.7 web app of Play release 17, `24a4e2a`, in the Capacitor 7 Android project of `ded8013`) as the test build, saves the six lists of `fixtures/v8.7-migration.json` in it, installs the new build over it as an update, and checks every list is still there and was brought up to V8.08 with the expected warnings. The old build is made once in a temporary folder (npm ci, web build, Gradle: a few minutes) and kept as `e2e/reports/upgrade-from/swiftgard-24a4e2a-e2e.apk`.

The summary of the phone run on the phase 1 fixes is kept in `e2e/reports/pixel-phase-1` (Pixel 9 Pro, Android 17: 90 pass, 7 fail with BUG-003 and BUG-011, 1 skipped). Compare a later phone run with it: `node e2e/tools/compare-runs.js e2e/reports/pixel-phase-1/outcomes.json e2e/reports/pixel-<label>/outcomes.json`. Phase 4 (Capacitor 8, target API 36, the back button and the system bars), run with `--upgrade`, is kept in `e2e/reports/pixel-phase-4` (102 pass, 1 skipped: the test that describes the website build).

## On GitHub

`.github/workflows/tests.yml` runs on every push and pull request: the Jest checks, the desktop suite in Chrome on Ubuntu, and an Android debug build. The report of the desktop suite is attached to each run as `desktop-report`.

## Release builds

`android/app/build.gradle` signs a release build with the upload key only when the environment names it: `SWIFTGARD_KEYSTORE` (the keystore file), `SWIFTGARD_KEYSTORE_PASSWORD`, and optionally `SWIFTGARD_KEY_ALIAS` (default `upload`) and `SWIFTGARD_KEY_PASSWORD` (default: the keystore password). Without `SWIFTGARD_KEYSTORE` the release build is unsigned. The keystore and its passwords are never in the repository.

`android/build-release.ps1` builds the bundle for Google Play from a clean checkout of the tagged release commit: `powershell -ExecutionPolicy Bypass -File android\build-release.ps1 -Keystore <upload keystore>`. It runs npm ci, the web build and `npx cap sync android`, asks for the keystore password itself (the text is hidden), runs `gradlew bundleRelease` with the variables above for that run only, and prints the bundle's path and the certificate it was signed with. Raise `versionCode` in `android/app/build.gradle` for every upload; Play refuses a number it has seen before.

## What is covered

- `flows-*.spec.ts`: what a player does. Creating, renaming, modifying and deleting lists for all 12 classes, buying and removing spells, the three refusal messages, the long-press pop-up, Experienced, martial choices, tips, patch notes, bug reporting, the back arrow, direct links, and lists saved by old versions.
- `snapshots-*.spec.ts`: records of what the app shows and of the rules tables. The files are in `e2e/golden`. A snapshot test fails when the output changes, and the change shows as a text diff.
- `saved-lists.spec.ts`: 78 lists saved by three generations of the app (before versions were tracked, V8.6.4, V8.7), opened in the current build, plus six V8.7 lists (`fixtures/v8.7-migration.json`, made with `make-fixtures.js --migration`) that each hold something V8.08 no longer allows. The V8.7 and V8.6.4 lists are brought up to V8.08 at start-up, and the tests check the warnings, the refunds and the Got it button. The lists are in `e2e/fixtures` and were made by `tools/make-fixtures.js` from real builds of those commits.
- `src/migrateLists.test.js` (Jest): the V8.08 migration on its own, with hand-built lists for each rule and every real V8.7 and V8.6.4 fixture.
- `invariants-caster.spec.ts`: random sequences of adds and removes, checked after every step against the point rules in `helpers/caster-run.ts`. `helpers/model.ts` holds the reference calculation the app is compared with.
- `invariants-martial.spec.ts`: random presses on martial choices.
- `archetype-consistency.spec.ts`: for every caster archetype, the greyed-out spells, the spells removed from a list and the refusal message have to agree.
- `bugs-points.spec.ts`: the shortest known steps for the point bugs.
- `points-repair.spec.ts`: lists saved with wrong point totals are put right, a list that holds more than it can pay for is flagged, and archetypes that change prices reprice what the list holds.
- `src/points.test.js` (Jest): the point calculation on its own.
- `e2e/device/device.spec.ts` (phone only): cold start, lists surviving an app restart, the system back button (including on the home screen, where it puts the app in the background), the layout under the status and navigation bars (with real screen taps), and screenshots of the main screens.
- `e2e/device/upgrade.spec.ts` (phone only, with `--upgrade`): an update from the V8.7 app keeps every saved list.
- `e2e/device/update-from-release.spec.ts` (phone only): an update from 3.0.1 (Play release 18) keeps every saved list and setting, and use mode and Options work on them. It runs when `E2E_UPDATE_FROM_APK` names a test build of release 18 (`git archive 4291887`, built with `-Pe2eSuffix=.e2e`) and `E2E_UPDATE_TO_APK` names the new test build.
- `e2e/device/theme.spec.ts` (phone only): the default theme follows the phone inside the app. Playwright makes the WebView report a light phone while it is attached, so this test starts the app without it and reads the colour off the screen.
- `e2e/device/backup.spec.ts` (only with `E2E_BACKUP_TEST=1`): Android's backup and restore bring the saved lists and options back. It needs a device whose backup goes to Android's local transport, such as an emulator set up with `bmgr enable true` and `bmgr transport com.android.localtransport/.LocalTransport`. With a phone and an emulator connected, `E2E_ANDROID_SERIAL` picks the device.
- `e2e/device/use-mode.spec.ts`, `e2e/device/share.spec.ts` (phone only): use mode keeps the screen on and shows over the lock screen, the back button, share links opening the app, and the QR codes read back by Android.
- `use-mode.spec.ts`, `print.spec.ts`, `share.spec.ts`, `practice.spec.ts`, `move-to-https.spec.ts`, `offline-site.spec.ts`: the 3.1.0 features on the website. The 3.1.0 desktop runs are kept in `e2e/reports/release-3.1.0` and `e2e/reports/release-3.1.0-dark`.

## Logged bugs

`BUGS.md` describes every bug the suite found. A test that shows a logged bug is expected to fail, and the suite reports it as passing as long as it does. When the bug is fixed, set `fixedIn` in `helpers/known-bugs.ts` and the test has to pass from then on.

## After a change

1. Run the suite. An unexpected failure is something the change broke.
2. A snapshot test that fails shows a diff. If the new output is what the change intended, run `npx playwright test --update-snapshots` and commit the changed files in `e2e/golden`, so the diff is reviewed with the change.
3. `node e2e/tools/compare-runs.js e2e/reports/baseline/outcomes.json e2e/reports/latest/outcomes.json` lists every test whose result differs from the baseline run.

## Checking the rules data against the rulebook

`tools/rules-audit.mjs` compares the rules data in `src/appConstants.js` with the rulebook and lists every difference: each ability's type, school, range, incantation, materials, effect, limitations and note for every class that uses it, the caster tables, the martial tables with their choices, Look The Part, equipment, and what each archetype grants.

```
node e2e/tools/rules-audit.mjs --pdf <rulebook.pdf> --rop <amtgard-rop checkout> --out e2e/reports/phase-2/rules-audit-v8.08.txt
```

The official PDF is the authority. It is read with `pdftotext`, which comes with Git for Windows (set `PDFTOTEXT` to use another copy), and every text field in the app also has to be found in the PDF word for word. `--rop` points at a checkout of https://github.com/baltinerdist/amtgard-rop, the markdown conversion of the rulebook. Next to the PDF it is a cross-check, and the report lists where the two disagree. On its own it is the source, which is how the app was checked against V8.7 (commit `55842d4` of that repo). Differences the app keeps on purpose are listed in `tools/rules-audit-exceptions.json` with the reason. The script exits with 1 while anything is left that is neither fixed nor listed.

After a rulebook update, `node e2e/tools/check-golden-diff.mjs --before <ref> --out <report>` reads the snapshot diff against `<ref>` and ties each changed line to an ability, table or equipment entry whose data changed. It lists the lines it cannot tie, for a person to review. The phase 2 report and its review are in `reports/phase-2`.

## When a random sequence fails

The test's attachments hold the full sequence. To cut it down to the fewest steps that still break one rule:

```
E2E_MINIMIZE='{"className":"Wizard","maxLevel":2,"plainOnly":true,"seed":15900,"rule":"points-on-wrong-level"}' npx playwright test -c e2e/tools/minimize.config.ts
```

`seed` is the value `seedFor()` in `invariants-caster.spec.ts` gives for that test. After a strict run, `node e2e/tools/triage.js <results.json>` rewrites `expected-failures.json` and stops if a failure has no logged bug to explain it.
