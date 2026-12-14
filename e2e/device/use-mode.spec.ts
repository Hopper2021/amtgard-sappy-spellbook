import fs from 'fs'
import path from 'path'
import { AndroidDevice, Page } from '@playwright/test'
import { seedAndOpen } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { expect, launchApp, test } from '../helpers/test'

// Use mode inside the installed app: the app's own plugin keeps the screen on
// and lets use mode show over the lock screen, the system back button closes
// what is open first, and the app opens in use mode again after it is closed.

const shots = path.resolve(process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest', 'screenshots')
const v87 = loadFixture('v8.7')

const shell = async (device: AndroidDevice, command: string) => (await device.shell(command)).toString()
const screenshot = async (device: AndroidDevice, name: string) => {
  fs.mkdirSync(shots, { recursive: true })
  await device.screenshot({ path: path.join(shots, `${name}.png`) })
}

/**
 * True when the app asks Android to keep the screen on. dumpsys window cannot
 * tell: Playwright's debugger connection keeps the WebView's screen on by
 * itself. The plugin reads the app's own window setting instead.
 */
const keepsScreenOn = (page: Page) =>
  page.evaluate(async () => (await (window as any).Capacitor.Plugins.SwiftgardDevice.status()).keepScreenOn as boolean)

/**
 * True when the app's activity may show over the lock screen. Android's
 * keyguard controller reports the lock screen as occluded by the top activity
 * whenever that activity is allowed to show over it.
 */
async function showsWhenLocked(device: AndroidDevice) {
  const dump = await shell(device, 'dumpsys activity activities')
  const m = dump.match(/KeyguardShowing=\w+[^\n]*Occluded=(true|false)[^\n]*at display=0/)
  if (!m) throw new Error('dumpsys activity shows no keyguard state for display 0')
  return m[1] === 'true'
}

async function openUse(page: Page, id: number) {
  await seedAndOpen(page, v87, `/listDetails/${id}`)
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page.locator('.um')).toBeVisible()
}

test.describe('use mode in the app', () => {
  test('keeps the screen on and shows over the lock screen until it is left', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await seedAndOpen(page, v87, '/listDetails/7')
    await expect.poll(() => keepsScreenOn(page)).toBe(false)
    expect(await showsWhenLocked(device)).toBe(false)
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await expect(page.locator('.um')).toBeVisible()
    await expect.poll(() => keepsScreenOn(page)).toBe(true)
    await expect.poll(() => showsWhenLocked(device)).toBe(true)
    await screenshot(device, 'use-mode-wizard')

    await page.getByRole('button', { name: 'Leave use mode' }).click()
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
    await expect.poll(() => keepsScreenOn(page)).toBe(false)
    await expect.poll(() => showsWhenLocked(device)).toBe(false)
  })

  test('the lock screen option can be turned off', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await seedAndOpen(page, v87, '/options')
    await page.getByLabel('Show over the lock screen').uncheck()
    await page.goto('https://localhost/#/listDetails/7')
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await expect(page.locator('.um')).toBeVisible()
    await expect.poll(() => keepsScreenOn(page)).toBe(true)
    expect(await showsWhenLocked(device)).toBe(false)
  })

  test('back closes an opened spell first, then leaves use mode', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await openUse(page, 7)
    await page.getByRole('button', { name: 'Banish, 1 of 1 left', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Banish' })).toBeVisible()
    await screenshot(device, 'use-mode-opened')
    await device.shell('input keyevent KEYCODE_BACK')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.um')).toBeVisible()
    await device.shell('input keyevent KEYCODE_BACK')
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  })

  test('closed in use mode, the app opens there again with the counts', async ({ page, androidDevice }) => {
    const device = androidDevice!
    await openUse(page, 7)
    await page.getByRole('button', { name: 'Banish, 1 of 1 left', exact: true }).click()
    await page.getByRole('dialog', { name: 'Banish' }).getByRole('button', { name: /Tap again/ }).click()
    await expect(page.getByRole('button', { name: 'Banish, 0 of 1 left', exact: true })).toBeVisible()
    // Saved at once; give the WebView a moment to write storage before the app is stopped.
    await page.waitForTimeout(1000)
    const reopened = await launchApp(device)
    await expect(reopened.getByRole('button', { name: 'Banish, 0 of 1 left', exact: true })).toBeVisible()
    await expect.poll(() => keepsScreenOn(reopened)).toBe(true)
    await screenshot(device, 'use-mode-reopened')
  })
})
