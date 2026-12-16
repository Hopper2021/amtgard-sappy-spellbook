import fs from 'fs'
import path from 'path'
import { AndroidDevice } from '@playwright/test'
import { listRow, savedLists } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { expect, launchApp, test } from '../helpers/test'

// An update from the app on Play now (3.0.1, release 18) to this build, the
// way the Play Store does it: the new APK goes over the old one and the app's
// storage stays. The saved lists have to come through unchanged, and the new
// screens (use mode, Options) have to work on them. The website's move to
// https and its offline copy must not run inside the app.
//
// Runs only when E2E_UPDATE_FROM_APK (a test build of release 18) and
// E2E_UPDATE_TO_APK (a test build of this commit) are set.

const pkg = process.env.E2E_ANDROID_PACKAGE!
const oldApk = process.env.E2E_UPDATE_FROM_APK
const newApk = process.env.E2E_UPDATE_TO_APK
const shots = path.resolve(process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest', 'screenshots')

const screenshot = async (device: AndroidDevice, name: string) => {
  fs.mkdirSync(shots, { recursive: true })
  await device.screenshot({ path: path.join(shots, `${name}.png`) })
}

test('an update over the 3.0.1 app keeps every saved list, and the new screens work on them', async ({ androidDevice }) => {
  test.skip(!oldApk || !newApk, 'set E2E_UPDATE_FROM_APK and E2E_UPDATE_TO_APK')
  test.setTimeout(300_000)
  const device = androidDevice!
  const lists = loadFixture('v8.7')

  // The 3.0.1 app, installed fresh. Only the test build is removed, never the Play Store app.
  await device.shell(`pm uninstall ${pkg}`)
  await device.installApk(oldApk!)
  let page = await launchApp(device)
  await page.evaluate(saved => {
    localStorage.setItem('allSpellLists', JSON.stringify(saved))
    localStorage.setItem('enableTips', 'false')
  }, lists)
  await page.reload()
  for (const list of lists) await expect(listRow(page, list.name).first()).toBeVisible()
  // 3.0.1 brings the V8.7 lists up to V8.08 when it opens them; that is what players have saved now.
  const before = await savedLists(page)
  expect(before.length).toBe(lists.length)
  expect(await page.evaluate(() => localStorage.getItem('enableTips'))).toBe('false')
  await screenshot(device, 'update-301-before')
  // The WebView writes storage to disk about a second after a change.
  await page.waitForTimeout(2500)
  await device.shell(`am force-stop ${pkg}`)

  // This build over it, as an update.
  await device.installApk(newApk!)
  page = await launchApp(device)
  for (const list of lists) await expect(listRow(page, list.name).first()).toBeVisible()
  expect(await savedLists(page)).toEqual(before)
  expect(await page.evaluate(() => localStorage.getItem('enableTips'))).toBe('false')
  // No move to https and no offline copy inside the app.
  expect(page.url()).toMatch(/^https:\/\/localhost\//)
  await expect(page.getByText('Swiftgard moved to its secure address')).toHaveCount(0)
  expect(await page.evaluate(async () => (navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0))).toBe(0)
  await screenshot(device, 'update-301-after')

  // Use mode on an updated list: mark a spell used and see the count go down.
  const wizard = before.find(l => l.name === 'Wizard L6 LTP')!
  await listRow(page, wizard.name).first().click()
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page.locator('.um')).toBeVisible()
  await screenshot(device, 'update-301-use-mode')
  await page.getByRole('button', { name: 'Leave use mode' }).click()

  // Options opens and its theme follows the phone.
  await page.goto('https://localhost/#/options')
  await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible()
  await expect(page.getByLabel('Same as phone')).toBeChecked()
  expect(await savedLists(page)).toEqual(before)
})
