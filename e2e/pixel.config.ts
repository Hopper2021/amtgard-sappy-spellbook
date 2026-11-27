import { defineConfig } from '@playwright/test'

// Runs the player flows and the device-only checks inside the app on an
// Android phone connected over adb. Started by e2e/tools/pixel-run.js, which
// builds and installs the test build first and sets these variables.
const reportDir = process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest'

if (!process.env.E2E_ANDROID_PACKAGE) throw new Error('E2E_ANDROID_PACKAGE is not set. Run this through: node e2e/tools/pixel-run.js')

export default defineConfig({
  testDir: '.',
  testMatch: ['tests/flows-*.spec.ts', 'device/*.spec.ts'],
  snapshotPathTemplate: 'golden/{testFileName}/{arg}{ext}',
  outputDir: `../${reportDir}/artifacts`,
  // One phone, one app: tests run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: `../${reportDir}/results.json` }]],
  use: { trace: 'off' },
  projects: [{ name: 'pixel-webview' }],
})
