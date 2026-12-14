import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { appUrl, open, seedAndOpen, trackErrors } from '../helpers/app'
import { lowContrastText } from '../helpers/contrast'
import { loadFixture } from '../helpers/fixtures'

// The Options screen and the light and dark themes (src/options.ts, src/theme.ts).

const menu = (page: Page) => page.locator('nav .dropdown-toggle, nav .custom-dropdown-toggle').first()
const theme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-bs-theme'))
const savedTheme = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('swiftgardOptions') || '{}')?.general?.theme ?? null)

async function chooseTheme(page: Page, choice: 'dark' | 'light') {
  await page.evaluate(choice => {
    localStorage.setItem('swiftgardOptions', JSON.stringify({ version: 1, general: { theme: choice }, lists: {} }))
  }, choice)
}

test.describe('Options and the theme', () => {
  test('the menu opens Options, which starts on Same as phone', async ({ page }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, [])
    await menu(page).click()
    await page.getByRole('button', { name: 'Options' }).click()
    await expect(page).toHaveURL(/#\/options$/)
    await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible()
    await expect(page.getByLabel('Same as phone')).toBeChecked()
    await expect(page.getByLabel('Show tips')).not.toBeChecked()
    expect(await savedTheme(page)).toBe(null)
    expect(errors).toEqual([])
  })

  test('Dark and Light change the page at once and are remembered', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await seedAndOpen(page, [], '/options')
    expect(await theme(page)).toBe('light')

    await page.getByLabel('Dark').check()
    await expect.poll(() => theme(page)).toBe('dark')
    expect(await savedTheme(page)).toBe('dark')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(33, 37, 41)')
    await page.reload()
    await expect.poll(() => theme(page)).toBe('dark')
    await expect(page.getByLabel('Dark')).toBeChecked()

    await page.getByLabel('Light').check()
    await expect.poll(() => theme(page)).toBe('light')
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await page.reload()
    await expect.poll(() => theme(page)).toBe('light')
  })

  test('Same as phone follows the device, also while the app is open', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await seedAndOpen(page, [], '/options')
    expect(await theme(page)).toBe('dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(() => theme(page)).toBe('light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(() => theme(page)).toBe('dark')
  })

  test('a chosen theme overrides the device', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await seedAndOpen(page, [], '/options')
    await page.getByLabel('Light').check()
    await expect.poll(() => theme(page)).toBe('light')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.waitForTimeout(100)
    expect(await theme(page)).toBe('light')
  })

  test('a saved dark theme is set before the app runs, so the page never flashes white', async ({ page }) => {
    test.skip(!!process.env.E2E_ANDROID_PACKAGE, 'needs to stop the app script from loading')
    await seedAndOpen(page, [])
    await chooseTheme(page, 'dark')
    // With the app's own script blocked, only public/index.html's inline script runs.
    await page.route('**/static/js/**', route => route.abort())
    await page.goto(appUrl('./'))
    await page.reload()
    expect(await theme(page)).toBe('dark')
    expect(await page.locator('#root').innerHTML()).toBe('')
  })

  test('unreadable saved options fall back to Same as phone', async ({ page }) => {
    const errors = trackErrors(page)
    await page.emulateMedia({ colorScheme: 'dark' })
    await seedAndOpen(page, [])
    await page.evaluate(() => localStorage.setItem('swiftgardOptions', '{not json'))
    await open(page, '/options')
    await expect(page.getByLabel('Same as phone')).toBeChecked()
    expect(await theme(page)).toBe('dark')
    expect(errors).toEqual([])
  })
})

test.describe('contrast on both themes', () => {
  const lists = loadFixture('v8.7')
  const migrated = loadFixture('v8.7-migration')

  const screens: { name: string; lists: any[]; route: string; prepare?: (page: Page) => Promise<void> }[] = [
    { name: 'home with tips', lists, route: '/' },
    {
      name: 'caster list with everything shown',
      lists,
      route: '/listDetails/7',
      prepare: async page => {
        for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
      },
    },
    {
      name: 'martial list with everything shown',
      lists,
      route: '/listDetails/21',
      prepare: async page => {
        for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
      },
    },
    { name: 'list with the V8.08 notice', lists: migrated, route: '/listDetails/1' },
    {
      name: 'caster edit screen, every level open',
      lists,
      route: '/editList/7',
      prepare: async page => {
        const buttons = page.locator('.accordion-button.collapsed')
        while ((await buttons.count()) > 0) await buttons.first().click()
      },
    },
    { name: 'martial edit screen', lists, route: '/editMartialList/21' },
    { name: 'create a list', lists, route: '/createList' },
    { name: 'modify a list', lists, route: '/modifyList/7' },
    { name: 'options', lists, route: '/options' },
    {
      name: 'patch notes',
      lists,
      route: '/patchNotes',
      prepare: async page => {
        await page.locator('.accordion-button').first().click()
      },
    },
    { name: 'bug reporting', lists, route: '/bugsAndFeatures' },
  ]

  for (const choice of ['dark', 'light'] as const) for (const screen of screens) {
    test(`${screen.name} is readable on the ${choice} theme`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, screen.lists, '/', { tips: true })
      await chooseTheme(page, choice)
      await open(page, screen.route)
      expect(await theme(page)).toBe(choice)
      if (screen.prepare) await screen.prepare(page)
      await page.waitForTimeout(400)
      expect(await lowContrastText(page, 3)).toEqual([])
      expect(errors).toEqual([])
    })
  }
})
