import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { listRow } from '../helpers/app'
import { loadFixture } from '../helpers/fixtures'
import { emptyCasterList } from '../helpers/model'
import { CURRENT_AMTGARD_VERSION } from '../helpers/rules'
import { routeToBuild } from '../helpers/serve-build'

// The website moves from http://swiftgard.com to https://swiftgard.com
// (src/moveToHttps.ts). Both addresses are answered from ./build here, and
// each keeps its own saved data, as in a real browser.

const v87 = loadFixture('v8.7')
const HTTP = 'http://swiftgard.com/'
const HTTPS = 'https://swiftgard.com/'

/** Saves data on one address without running the app there. */
async function saveOn(page: Page, origin: string, data: Record<string, string>) {
  await page.goto(`${origin}robots.txt`)
  await page.evaluate(entries => {
    localStorage.clear()
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
  }, data)
}

const readOn = async (page: Page, origin: string) => {
  await page.goto(`${origin}robots.txt`)
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)!])))
}

test.describe('moving the website to https', () => {
  test.beforeEach(async ({ context }) => {
    await context.route(/^https?:\/\/(www\.)?swiftgard\.com\//, routeToBuild())
  })

  test('the first visit to the http address takes every list and setting to https', async ({ page }) => {
    await saveOn(page, HTTP, {
      allSpellLists: JSON.stringify(v87),
      enableTips: 'false',
      swiftgardOptions: JSON.stringify({ version: 1, general: { theme: 'dark' }, lists: {} }),
    })
    await page.goto(`${HTTP}#/patchNotes`)
    await expect(page).toHaveURL(`${HTTPS}#/`)
    await expect(listRow(page, 'Wizard L6 LTP')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText(
      'Swiftgard moved to its secure address, swiftgard.com with https, and your lists came with it. If you have a bookmark, update it to this address.',
    )
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark')
    await page.screenshot({ path: test.info().outputPath('moved.png') })
    await page.getByRole('status').getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('status')).toHaveCount(0)

    const moved = JSON.parse((await readOn(page, HTTPS)).allSpellLists)
    const kept = JSON.parse((await readOn(page, HTTP)).allSpellLists)
    expect(moved).toEqual(kept)
    expect(moved.map((l: any) => l.id)).toEqual(v87.map(l => l.id))
    expect(moved.every((l: any) => l.version === CURRENT_AMTGARD_VERSION)).toBe(true)

    // Later visits to the http address go to https without carrying anything.
    await page.goto(`${HTTP}#/patchNotes`)
    await expect(page).toHaveURL(`${HTTPS}#/patchNotes`)
    expect(JSON.parse((await readOn(page, HTTPS)).allSpellLists)).toHaveLength(v87.length)
  })

  test('lists already on https are kept, and only new ones are added', async ({ page }) => {
    await saveOn(page, HTTP, { allSpellLists: JSON.stringify(v87) })
    await page.goto(HTTP)
    await expect(page).toHaveURL(`${HTTPS}#/`)
    const onHttps = JSON.parse((await readOn(page, HTTPS)).allSpellLists)
    // A second browser profile: https has one list of its own and one the same as on http.
    const own = emptyCasterList(1, 'Bard', 2, false, 'Made on https')
    await saveOn(page, HTTPS, { allSpellLists: JSON.stringify([own, { ...onHttps[3], id: 2 }]) })
    await saveOn(page, HTTP, { allSpellLists: JSON.stringify(v87) })
    await page.goto(HTTP)
    await expect(page).toHaveURL(`${HTTPS}#/`)
    await expect(page.getByRole('status')).toHaveText(
      `Swiftgard moved to its secure address, swiftgard.com with https. ${v87.length - 1} lists from the old address were added here. If you have a bookmark, update it to this address.`,
    )
    const after = JSON.parse((await readOn(page, HTTPS)).allSpellLists)
    expect(after).toHaveLength(v87.length + 1)
    expect(after[0].name).toBe('Made on https')
    expect(new Set(after.map((l: any) => l.id)).size).toBe(after.length)
  })

  test('a new visitor on the http address just goes to https', async ({ page }) => {
    await saveOn(page, HTTP, {})
    await page.goto(`${HTTP}#/options`)
    await expect(page).toHaveURL(`${HTTPS}#/options`)
    await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
  })
})
