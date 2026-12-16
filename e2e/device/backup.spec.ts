import { savedLists, listRow } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { expect, launchApp, test } from '../helpers/test'

// Android's own backup (allowBackup in the manifest): the saved lists are in
// the WebView's storage inside the app's data, and have to come back when
// Android restores the app, as on a new phone.
//
// Runs only with E2E_BACKUP_TEST=1, on a device where backup is on and goes
// to Android's local test transport, such as an emulator set up with
//   adb -s <emulator> shell bmgr enable true
//   adb -s <emulator> shell bmgr transport com.android.localtransport/.LocalTransport
// It never changes those settings itself. Pick the device with E2E_ANDROID_SERIAL.

const pkg = process.env.E2E_ANDROID_PACKAGE!

test('a backup and restore brings the saved lists and options back', async ({ androidDevice }) => {
  test.skip(!process.env.E2E_BACKUP_TEST, 'set E2E_BACKUP_TEST=1 on a device with the local backup transport')
  test.setTimeout(240_000)
  const device = androidDevice!
  const shell = async (command: string) => (await device.shell(command)).toString()
  expect(await shell('bmgr enabled')).toMatch(/enabled/)
  expect(await shell('bmgr list transports')).toMatch(/\* com\.android\.localtransport\/\.LocalTransport/)

  const lists = loadFixture('v8.7')
  let page = await launchApp(device)
  await page.evaluate(saved => {
    localStorage.clear()
    localStorage.setItem('allSpellLists', JSON.stringify(saved))
    localStorage.setItem('swiftgardOptions', JSON.stringify({ general: { theme: 'dark' } }))
  }, lists)
  await page.reload()
  await expect(listRow(page, lists[0].name).first()).toBeVisible()
  const before = await savedLists(page)
  const optionsBefore = await page.evaluate(() => localStorage.getItem('swiftgardOptions'))
  // The WebView writes storage to disk about a second after a change. The app
  // goes to the background as a player leaves it: Android skips the backup of
  // an app that was force-stopped.
  await page.waitForTimeout(2500)
  await shell('input keyevent KEYCODE_HOME')
  await page.waitForTimeout(1500)

  const backup = await shell(`bmgr backupnow ${pkg}`)
  expect(backup).toMatch(/Success/)
  await shell(`pm clear ${pkg}`)
  page = await launchApp(device)
  expect(await savedLists(page)).toEqual([])
  await shell(`am force-stop ${pkg}`)

  // The token of the backup set, from "bmgr list sets" ("  1 : Local disk image").
  // Android refuses a restore session while a backup pass is still running, so ask until it answers.
  let token: string | undefined
  await expect
    .poll(async () => (token = /^\s*([0-9a-f]+)\s*:/m.exec(await shell('bmgr list sets'))?.[1]), { timeout: 60_000, intervals: [2000] })
    .toBeTruthy()
  const restore = await shell(`bmgr restore ${token} ${pkg}`)
  expect(restore).toMatch(/restoreFinished: 0|done/i)
  page = await launchApp(device)
  await expect(listRow(page, lists[0].name).first()).toBeVisible()
  expect(await savedLists(page)).toEqual(before)
  expect(await page.evaluate(() => localStorage.getItem('swiftgardOptions'))).toBe(optionsBefore)
})
