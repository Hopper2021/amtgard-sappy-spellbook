import { defineConfig } from '@playwright/test'

// E2E_BASE_URL points the suite at an already running build (for example the
// Capacitor WebView or a deployed site). Without it, the suite serves ./build.
const port = Number(process.env.E2E_PORT || 4173)
const externalUrl = process.env.E2E_BASE_URL
const baseURL = externalUrl || `http://127.0.0.1:${port}/`
const reportDir = process.env.E2E_REPORT_DIR || 'e2e/reports/latest'

export default defineConfig({
  testDir: './e2e/tests',
  // One golden set for every browser, OS and device, so the Pixel run and the
  // desktop run are compared against the same files.
  snapshotPathTemplate: 'e2e/golden/{testFileName}/{arg}{ext}',
  outputDir: `${reportDir}/artifacts`,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // No retries: a test that only passes on a retry is flaky and has to show up.
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 5_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: `${reportDir}/results.json` }],
    ['html', { outputFolder: `${reportDir}/html`, open: 'never' }],
  ],
  use: {
    baseURL,
    channel: process.env.E2E_CHANNEL || 'chrome',
    viewport: { width: 412, height: 915 },
    // E2E_COLOR_SCHEME=dark runs everything with the browser in dark mode, so
    // the app's default theme (same as the phone) is dark.
    colorScheme: process.env.E2E_COLOR_SCHEME === 'dark' ? 'dark' : 'light',
    trace: 'retain-on-failure',
    // The website's offline copy (src/offlineSite.ts) would serve every test
    // from a cache. Only e2e/tests/offline-site.spec.ts turns it on.
    serviceWorkers: 'block',
  },
  webServer: externalUrl
    ? undefined
    : {
        command: `node e2e/tools/static-server.js build ${port}`,
        url: baseURL,
        reuseExistingServer: true,
      },
  projects: [{ name: 'chrome-desktop' }],
})
