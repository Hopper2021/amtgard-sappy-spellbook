# To do

## Check dark mode on a phone

Dark mode is built (Options > Theme: Same as phone, Light or Dark; `src/theme.ts`). The desktop tests check every screen on both themes (`e2e/tests/options-theme.spec.ts`). Still to check on the Pixel with the phone's dark theme on: that "Same as phone" follows the phone, including a switch made while the app is in the background, that the launch screen does not flash white, and that the navigation bar icons stay readable. The device run's screenshots should then cover both themes.
