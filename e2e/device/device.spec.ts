import fs from 'fs'
import path from 'path'
import { AndroidDevice, Locator, Page } from '@playwright/test'
import { createListViaUi, listRow, savedLists, seedAndOpen } from '../helpers/app'
import { knownBug } from '../helpers/known-bugs'
import { emptyCasterList } from '../helpers/model'
import { newMartialList } from '../helpers/martial'
import { ANDROID_ACTIVITY, expect, launchApp, test } from '../helpers/test'

// Checks that only make sense inside the installed app: cold start, storage
// that survives the app being closed, the layout under the status and
// navigation bars, the system back button, and screenshots of the main screens.

const pkg = process.env.E2E_ANDROID_PACKAGE!
const shots = path.resolve(process.env.E2E_REPORT_DIR || 'e2e/reports/pixel-latest', 'screenshots')

const shell = async (device: AndroidDevice, command: string) => (await device.shell(command)).toString()
const inForeground = async (device: AndroidDevice) => /(mResumedActivity|topResumedActivity|ResumedActivity)[^\n]*com\.swiftgard\.app/.test(await shell(device, 'dumpsys activity activities'))
const screenshot = async (device: AndroidDevice, name: string) => {
  fs.mkdirSync(shots, { recursive: true })
  await device.screenshot({ path: path.join(shots, `${name}.png`) })
}
const pressBack = async (device: AndroidDevice, page: Page) => {
  await device.shell('input keyevent KEYCODE_BACK')
  await page.waitForTimeout(1200).catch(() => {})
}

// Screen positions, in screen pixels. Playwright's clicks go straight into the
// WebView, so they reach the page even where the status bar covers it. A tap
// sent with `input tap` goes through Android's windows the way a finger does.
type ScreenBox = { top: number; bottom: number; left: number; right: number }
const systemBar = async (device: AndroidDevice, type: 'statusBars' | 'navigationBars') => {
  const m = (await shell(device, 'dumpsys window')).match(new RegExp(`type=${type} frame=\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]`))
  if (!m) throw new Error(`dumpsys window shows no ${type} frame`)
  return { top: Number(m[2]), bottom: Number(m[4]) }
}
// The first dump after the phone starts can come back without the app in it
// (seen once, right after a system update restart), so it tries three times.
const webViewOnScreen = async (device: AndroidDevice) => {
  const file = '/data/local/tmp/e2e-ui.xml'
  let xml = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    xml = await shell(device, `uiautomator dump ${file} && cat ${file} && rm ${file}`)
    const m = xml.match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    if (m) return { left: Number(m[1]), top: Number(m[2]) }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error(`the screen dump shows no WebView:\n${xml.slice(0, 500)}`)
}
const onScreen = async (locator: Locator, webView: { left: number; top: number }): Promise<ScreenBox> => {
  const r = await locator.evaluate(el => {
    const b = el.getBoundingClientRect()
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, dpr: window.devicePixelRatio }
  })
  const y = (v: number) => Math.round(webView.top + v * r.dpr)
  const x = (v: number) => Math.round(webView.left + v * r.dpr)
  return { top: y(r.top), bottom: y(r.bottom), left: x(r.left), right: x(r.right) }
}
const headerButtons = (page: Page) => page.locator('nav.navbar button, nav.navbar a')

test.describe('installed app', () => {
  test('cold start reaches the home screen', async ({ androidDevice }) => {
    const started = Date.now()
    const page = await launchApp(androidDevice!)
    // Exact, because an empty home screen also says "No Spell Books Found".
    await expect(page.getByText('Spell Books', { exact: true })).toBeVisible()
    test.info().annotations.push({ type: 'cold start', description: `${Date.now() - started} ms from launch command to home screen` })
    expect(await inForeground(androidDevice!)).toBe(true)
  })

  test('lists are still there after the app is closed and opened again', async ({ page, androidDevice }) => {
    await seedAndOpen(page, [])
    await createListViaUi(page, { name: 'Stays Put', className: 'Healer', level: 3, lookThePart: true })
    const before = await savedLists(page)
    // The WebView writes localStorage to disk about a second after a change
    // (measured on a Pixel 9 Pro, WebView 149: lost when the app is stopped
    // within 0.75 s, kept from 1 s). launchApp stops the app first, so give
    // the write time to land.
    await page.waitForTimeout(2500)
    const reopened = await launchApp(androidDevice!)
    await expect(listRow(reopened, 'Stays Put')).toBeVisible()
    expect(await savedLists(reopened)).toEqual(before)
  })

  test('screenshots of the main screens', async ({ page, androidDevice }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 6, false, 'Shot Wizard'), newMartialList(2, 'Archer', 6, true, 'Shot Archer')], '/', { tips: true })
    await screenshot(androidDevice!, '1-home')
    // Also checks that the screen measurements the status bar tests rely on work.
    const webView = await webViewOnScreen(androidDevice!)
    const screenPixels = {
      statusBar: await systemBar(androidDevice!, 'statusBars'),
      navigationBar: await systemBar(androidDevice!, 'navigationBars'),
      webView,
      headerButtons: await Promise.all((await headerButtons(page).all()).map(button => onScreen(button, webView))),
      roundButton: await onScreen(page.locator('button.rounded-circle'), webView),
    }
    expect(screenPixels.statusBar.bottom).toBeGreaterThan(0)
    expect(screenPixels.headerButtons).toHaveLength(3)
    await listRow(page, 'Shot Wizard').click()
    await expect(page.getByText('Class: Wizard')).toBeVisible()
    await screenshot(androidDevice!, '2-details')
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page.getByRole('button', { name: 'Done Editing' })).toBeVisible()
    await screenshot(androidDevice!, '3-edit')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await screenshot(androidDevice!, '4-edit-bottom')
    const metrics = await page.evaluate(() => {
      const nav = document.querySelector('nav.navbar')!.getBoundingClientRect()
      return { innerWidth: window.innerWidth, innerHeight: window.innerHeight, devicePixelRatio: window.devicePixelRatio, navbarTop: nav.top, navbarHeight: nav.height, userAgent: navigator.userAgent }
    })
    fs.writeFileSync(path.join(shots, 'metrics.json'), JSON.stringify({ ...metrics, screenPixels }, null, 1))
  })
})

test.describe('status bar', () => {
  test('the header buttons start below the status bar', async ({ page, androidDevice }) => {
    knownBug('BUG-011')
    await seedAndOpen(page, [])
    const statusBar = await systemBar(androidDevice!, 'statusBars')
    const webView = await webViewOnScreen(androidDevice!)
    for (const button of await headerButtons(page).all()) {
      const box = await onScreen(button, webView)
      const name = (await button.textContent())?.trim() || 'icon button'
      expect(box.top, `${name} starts at ${box.top}, the status bar ends at ${statusBar.bottom}`).toBeGreaterThanOrEqual(statusBar.bottom)
    }
  })

  // Needs WebView 140 or newer. An older WebView keeps the page between the bars.
  test('the app draws under the status bar, with the header behind it', async ({ page, androidDevice }) => {
    await seedAndOpen(page, [])
    const statusBar = await systemBar(androidDevice!, 'statusBars')
    const webView = await webViewOnScreen(androidDevice!)
    expect(webView.top, 'the WebView starts at the top of the screen').toBe(0)
    const header = await onScreen(page.locator('nav.navbar'), webView)
    expect(header.top).toBe(0)
    expect(header.bottom).toBeGreaterThan(statusBar.bottom)
    expect(await page.locator('meta[name=viewport]').getAttribute('content')).toContain('viewport-fit=cover')
    // Nothing of the app's own sits between the status bar and the header (a
    // stray action bar did once), so the space above the buttons is the status
    // bar's height: 0.5rem below it, and no more.
    const firstButton = await onScreen(headerButtons(page).first(), webView)
    const dpr = await page.evaluate(() => window.devicePixelRatio)
    expect(firstButton.top - statusBar.bottom, 'gap between the status bar and the back arrow').toBeLessThanOrEqual(Math.ceil(16 * dpr))
  })

  test('the strip behind the status bar stays blue when the page scrolls', async ({ page, androidDevice }) => {
    // The patch notes page is taller than the screen.
    await seedAndOpen(page, [], '/patchNotes')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    const statusBar = await systemBar(androidDevice!, 'statusBars')
    const strip = await page.evaluate(() => {
      const style = getComputedStyle(document.body, '::before')
      return { height: parseFloat(style.height), color: style.backgroundColor, dpr: window.devicePixelRatio }
    })
    expect(Math.round(strip.height * strip.dpr), 'the strip covers the status bar').toBeGreaterThanOrEqual(statusBar.bottom - 2)
    expect(strip.color).toBe('rgb(13, 110, 253)')
    await screenshot(androidDevice!, '5-patch-notes-scrolled')
  })

  test('a tap near the top of the back arrow goes back', async ({ page, androidDevice }) => {
    knownBug('BUG-011')
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false, 'Back Test')])
    await listRow(page, 'Back Test').click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    const arrow = await onScreen(headerButtons(page).first(), await webViewOnScreen(androidDevice!))
    await androidDevice!.shell(`input tap ${Math.round((arrow.left + arrow.right) / 2)} ${arrow.top + 8}`)
    await expect(listRow(page, 'Back Test')).toBeVisible({ timeout: 3000 })
  })
})

test.describe('navigation bar', () => {
  test('the round button sits above the navigation bar', async ({ page, androidDevice }) => {
    await seedAndOpen(page, [])
    const navigationBar = await systemBar(androidDevice!, 'navigationBars')
    const button = await onScreen(page.locator('button.rounded-circle'), await webViewOnScreen(androidDevice!))
    expect(button.bottom, `the button ends at ${button.bottom}, the navigation bar starts at ${navigationBar.top}`).toBeLessThanOrEqual(navigationBar.top)
  })
})

test.describe('system back button', () => {
  const lists = () => [emptyCasterList(1, 'Bard', 2, false, 'Back Test')]

  test('on the home screen, back puts the app in the background, and it opens again where it was', async ({ page, androidDevice }) => {
    await seedAndOpen(page, lists())
    // Start fresh, so the home screen is the first page the WebView has seen and
    // there is nothing to go back to. Give the lists time to reach disk first.
    await page.waitForTimeout(2500)
    const home = await launchApp(androidDevice!)
    await expect(listRow(home, 'Back Test')).toBeVisible()
    await pressBack(androidDevice!, home)
    expect(await inForeground(androidDevice!), 'the app has left the screen').toBe(false)
    expect(await shell(androidDevice!, 'dumpsys activity activities'), 'the app is still running in the background').toContain(`${pkg}/${ANDROID_ACTIVITY}`)
    await androidDevice!.shell(`am start -n ${pkg}/${ANDROID_ACTIVITY}`)
    await expect.poll(() => inForeground(androidDevice!)).toBe(true)
    await expect(listRow(home, 'Back Test')).toBeVisible()
  })

  test('from a list, back returns to the home screen and the app stays open', async ({ page, androidDevice }) => {
    knownBug('BUG-003')
    await seedAndOpen(page, lists())
    await listRow(page, 'Back Test').click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    await pressBack(androidDevice!, page)
    expect(await inForeground(androidDevice!), 'the app is still on screen').toBe(true)
    await expect(page).toHaveURL(/#\/$/)
    await expect(listRow(page, 'Back Test')).toBeVisible()
  })

  test('from the editor, back returns to the list and the app stays open', async ({ page, androidDevice }) => {
    knownBug('BUG-003')
    await seedAndOpen(page, lists())
    await listRow(page, 'Back Test').click()
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/#\/editList\/1$/)
    await pressBack(androidDevice!, page)
    expect(await inForeground(androidDevice!), 'the app is still on screen').toBe(true)
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
  })

  for (const route of ['/createList', '/patchNotes', '/bugsAndFeatures']) {
    test(`from ${route}, back returns to the home screen and the app stays open`, async ({ page, androidDevice }) => {
      knownBug('BUG-003')
      await seedAndOpen(page, lists())
      if (route === '/createList') await page.locator('button.rounded-circle').click()
      else {
        await page.locator('nav .dropdown-toggle, nav .custom-dropdown-toggle').first().click()
        await page.locator('nav .dropdown-menu.show .dropdown-item').nth(route === '/patchNotes' ? 0 : 2).click()
      }
      await expect(page).toHaveURL(new RegExp(`#${route}$`))
      await pressBack(androidDevice!, page)
      expect(await inForeground(androidDevice!), 'the app is still on screen').toBe(true)
      await expect(page).toHaveURL(/#\/$/)
    })
  }
})

// Inside the app IS_APK is true, as in the Play Store release, because
// src/appConstants.js asks Capacitor whether it runs in the app. The app names
// its first menu entry "Patch Notes" and has no Google Play link. The website
// says "Download App" and links to Google Play.
test('the test build is made the way the Play Store app is', async ({ page }) => {
  await seedAndOpen(page, [], '/patchNotes')
  await page.locator('nav .dropdown-toggle, nav .custom-dropdown-toggle').first().click()
  const firstEntry = page.locator('nav .dropdown-menu.show .dropdown-item').first()
  await expect(firstEntry, 'the app took itself for the website').toHaveText('Patch Notes')
  await expect(page.locator('a[href*="play.google.com"]')).toHaveCount(0)
})

test('the test build is the one under test', async ({ androidDevice }) => {
  const info = await shell(androidDevice!, `dumpsys package ${pkg}`)
  expect(info).toContain(`Package [${pkg}]`)
  test.info().annotations.push({ type: 'app', description: (info.match(/versionName=\S+/) || [''])[0] + ' ' + (info.match(/versionCode=\d+/) || [''])[0] })
})
