# To do

## Dark mode on the web and on Android

Swiftgard should get a dark mode, both on swiftgard.com and in the Android app. Nothing is built for it yet, apart from a commented-out line in `src/components/Home.tsx` that reads a `theme` setting from local storage.

The app already uses Bootstrap 5.3, whose components switch to dark with `data-bs-theme="dark"` on the page. On Android the app theme (`AppTheme.NoActionBar` in `android/app/src/main/res/values/styles.xml`) already follows the phone's day and night setting, which should let the page read it through `prefers-color-scheme` (still to be checked on a phone). Once dark mode exists, the snapshot tests and the device run's screenshots should cover both modes.
