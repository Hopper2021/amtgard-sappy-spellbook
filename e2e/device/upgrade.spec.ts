import fs from 'fs'
import path from 'path'
import { AndroidDevice } from '@playwright/test'
import { listRow, savedLists } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { heldByName, V87_MIGRATION_EXPECTED } from '../helpers/migration'
import { CURRENT_AMTGARD_VERSION } from '../helpers/rules'
import { expect, launchApp, test } from '../helpers/test'

// An update from the app players have now (V8.7, Play release 17) to this
// build, the way the Play Store does it: the new APK is installed over the old
// one and the app's storage stays. The saved lists have to survive and come out
// as V8.08 lists, with the warnings the migration fixtures expect.
//
// Runs only with `node e2e/tools/pixel-run.js <label> --upgrade`, which builds
// the old app as a test build and sets these variables.

const pkg = process.env.E2E_ANDROID_PACKAGE!
const oldApk = process.env.E2E_UPGRADE_FROM_APK
const newApk = process.env.E2E_UPGRADE_TO_APK
const shots = path.resolve(process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest', 'screenshots')

const screenshot = async (device: AndroidDevice, name: string) => {
  fs.mkdirSync(shots, { recursive: true })
  await device.screenshot({ path: path.join(shots, `${name}.png`) })
}

test('an update over the V8.7 app keeps every saved list and brings it up to V8.08', async ({ androidDevice }) => {
  test.skip(!oldApk || !newApk, 'run with: node e2e/tools/pixel-run.js <label> --upgrade')
  test.setTimeout(300_000)
  const device = androidDevice!
  const lists = loadFixture('v8.7-migration')

  // The V8.7 app, installed fresh. Only the test build is removed, never the Play Store app.
  await device.shell(`pm uninstall ${pkg}`)
  await device.installApk(oldApk!)
  let page = await launchApp(device)
  await page.evaluate(saved => localStorage.setItem('allSpellLists', JSON.stringify(saved)), lists)
  await page.reload()
  for (const list of lists) await expect(listRow(page, list.name)).toBeVisible()
  expect((await savedLists(page)).map(l => l.version)).toEqual(lists.map(() => 'V8.7'))
  await screenshot(device, '6-upgrade-before')
  // The WebView writes storage to disk about a second after a change.
  await page.waitForTimeout(2500)
  await device.shell(`am force-stop ${pkg}`)

  // The new build over it, as an update (installApk replaces the app and keeps its data).
  await device.installApk(newApk!)
  page = await launchApp(device)
  for (const list of lists) await expect(listRow(page, list.name)).toBeVisible()
  const after = await savedLists(page)
  expect(after.map(l => l.name)).toEqual(lists.map(l => l.name))
  for (const list of after) {
    const want = V87_MIGRATION_EXPECTED[list.name]
    expect(list.version, list.name).toBe(CURRENT_AMTGARD_VERSION)
    expect(list.migrationWarnings ?? [], list.name).toEqual(want.warnings)
    expect(heldByName(list), list.name).toEqual(want.held)
  }

  // The first list shows its warning.
  await listRow(page, lists[0].name).first().click()
  const banner = page.getByTestId('migration-warnings')
  await expect(banner).toContainText('This list was updated to the V8.08 rulebook.')
  await screenshot(device, '7-upgrade-banner')
})
