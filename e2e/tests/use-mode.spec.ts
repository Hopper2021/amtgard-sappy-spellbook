import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { appUrl, longPress, seedAndOpen, trackErrors } from '../helpers/app'
import { lowContrastText } from '../helpers/contrast'
import { loadFixture } from '../helpers/fixtures'

// Use mode (src/components/UseMode.tsx): per Life on the left above Respawn,
// per Refresh on the right above Refresh. A tap opens a row, a tap on its bar
// marks one used, a hold gives one back, and the counts are saved.

const v87 = loadFixture('v8.7')
const row = (page: Page, name: string, left: number, full: number) => page.getByRole('button', { name: `${name}, ${left} of ${full} left`, exact: true })
const toast = (page: Page) => page.getByRole('status')
const useCounts = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('swiftgardUse') || 'null'))

async function openUse(page: Page, id: number) {
  await seedAndOpen(page, v87, `/listDetails/${id}`)
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`#/use/${id}$`))
  await expect(page.locator('.um')).toBeVisible()
}

test.describe('use mode', () => {
  test('shows per Life on the left and per Refresh on the right, with no header', async ({ page }) => {
    const errors = trackErrors(page)
    await openUse(page, 7)
    await expect(page.locator('nav.navbar')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Wizard L6 LTP')
    const [life, refresh] = await page.locator('.um-col').all()
    await expect(life.locator('.um-colhead')).toContainText('Per Life')
    await expect(refresh.locator('.um-colhead')).toContainText('Per Refresh')
    await expect(life.getByRole('button', { name: 'Banish, 1 of 1 left' })).toBeVisible()
    await expect(refresh.getByRole('button', { name: 'Dispel Magic, 1 of 1 left' })).toBeVisible()
    // Range and Charge on the second line, the incantation's first words on the third.
    await expect(row(page, 'Dispel Magic', 1, 1)).toContainText('Charge x3')
    await expect(row(page, 'Dispel Magic', 1, 1).locator('.um-cue')).toBeVisible()
    await expect(page.getByRole('button', { name: /Respawn/ })).toContainText('Life 1')
    await expect(page.getByRole('button', { name: /Refresh per Refresh/ })).toBeVisible()
    // Chips for what is not counted.
    await expect(page.locator('.um-strip')).toContainText('Battlemage')
    // Every row fits on the screen without scrolling.
    const cols = page.locator('.um-cols')
    expect(await cols.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
    expect(await lowContrastText(page, 3, '.um')).toEqual([])
    await page.screenshot({ path: test.info().outputPath('wizard-light.png') })
    expect(errors).toEqual([])
  })

  test('a tap opens a spell, a tap on its bar marks one used, and Undo puts it back', async ({ page }) => {
    await openUse(page, 7)
    await row(page, 'Dispel Magic', 1, 1).click()
    const card = page.getByRole('dialog', { name: 'Dispel Magic' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('Tap again: mark 1 used')
    await expect(card).toContainText('Out of battle I pause to rest,')
    await page.screenshot({ path: test.info().outputPath('wizard-opened.png') })
    await card.getByRole('button', { name: /Tap again/ }).click()
    await expect(card).toHaveCount(0)
    await expect(toast(page)).toContainText('Dispel Magic: 0 of 1 left')
    await expect(row(page, 'Dispel Magic', 0, 1)).toHaveClass(/spent/)
    expect((await useCounts(page)).lists['7'].used).toEqual({ [String(await spellId(page, 'Dispel Magic'))]: 1 })

    // With none left the bar says so and cannot be used.
    await row(page, 'Dispel Magic', 0, 1).click()
    await expect(page.getByRole('dialog', { name: 'Dispel Magic' })).toContainText('None left. Charge x3 gives 1 back.')
    await page.getByRole('dialog', { name: 'Dispel Magic' }).getByRole('button', { name: 'Close' }).click()

    await toast(page).getByRole('button', { name: 'Undo' }).click()
    await expect(row(page, 'Dispel Magic', 1, 1)).toBeVisible()
  })

  test('holding a row gives one back', async ({ page }) => {
    await openUse(page, 7)
    await row(page, 'Throw', 1, 1).click()
    await page.getByRole('dialog', { name: 'Throw' }).getByRole('button', { name: /Tap again/ }).click()
    await expect(row(page, 'Throw', 0, 1)).toBeVisible()
    await longPress(page, row(page, 'Throw', 0, 1))
    await expect(row(page, 'Throw', 1, 1)).toBeVisible()
    await expect(toast(page)).toContainText('Throw: 1 back, 1 of 1 left')
    // Nothing opened from the hold.
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('Respawn and Refresh take two taps and reset only their own column', async ({ page }) => {
    await openUse(page, 7)
    for (const name of ['Banish', 'Throw']) {
      await row(page, name, 1, 1).click()
      await page.getByRole('dialog', { name }).getByRole('button', { name: /Tap again/ }).click()
    }
    const respawn = page.locator('.um-reset').first()
    await respawn.click()
    await expect(respawn).toContainText('Tap again')
    await expect(respawn).toContainText('to put 6 per Life back to full')
    await respawn.click()
    await expect(row(page, 'Banish', 1, 1)).toBeVisible()
    await expect(row(page, 'Throw', 0, 1)).toBeVisible()
    await expect(respawn).toContainText('Life 2')

    const refresh = page.locator('.um-reset').last()
    await refresh.click()
    await refresh.click()
    await expect(row(page, 'Throw', 1, 1)).toBeVisible()
    await expect(respawn).toContainText('Life 2')
  })

  test('an armed reset button goes back after 3 seconds', async ({ page }) => {
    await openUse(page, 7)
    const refresh = page.locator('.um-reset').last()
    await refresh.click()
    await expect(refresh).toContainText('Tap again')
    await expect(refresh).not.toContainText('Tap again', { timeout: 4500 })
  })

  test('counts are kept, the app opens in use mode again, and leaving returns to the list', async ({ page }) => {
    await openUse(page, 7)
    await row(page, 'Banish', 1, 1).click()
    await page.getByRole('dialog', { name: 'Banish' }).getByRole('button', { name: /Tap again/ }).click()
    await expect(row(page, 'Banish', 0, 1)).toBeVisible()

    // Closed and opened again: straight back into use mode with the count.
    await page.goto(appUrl('./'))
    await page.reload()
    await expect(page).toHaveURL(/#\/use\/7$/)
    await expect(row(page, 'Banish', 0, 1)).toBeVisible()

    await page.getByRole('button', { name: 'Leave use mode' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/7$/)
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
    expect((await useCounts(page)).open).toBeNull()
    await page.goBack()
    await expect(page).toHaveURL(/#\/$/)

    // The count is still there next time.
    await page.goto(appUrl('./#/listDetails/7'))
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await expect(row(page, 'Banish', 0, 1)).toBeVisible()
    // Leaving goes back to the list it came from.
    await page.getByRole('button', { name: 'Leave use mode' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/7$/)
  })

  test('counts from more than 6 hours ago ask about a new game', async ({ page }) => {
    await seedAndOpen(page, v87, '/listDetails/7')
    const banish = await spellId(page, 'Banish')
    await page.evaluate(
      ({ banish }) =>
        localStorage.setItem(
          'swiftgardUse',
          JSON.stringify({ version: 1, open: null, lists: { 7: { used: { [banish]: 1 }, life: 3, changedAt: Date.now() - 7 * 3600 * 1000 } } }),
        ),
      { banish },
    )
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    const ask = page.getByRole('dialog', { name: 'Start a new game?' })
    await expect(ask).toBeVisible()
    await ask.getByRole('button', { name: 'Keep these counts' }).click()
    await expect(row(page, 'Banish', 0, 1)).toBeVisible()

    await page.getByRole('button', { name: 'Options for this list' }).click()
    await page.getByRole('button', { name: 'Start a new game (all uses back to full)' }).click()
    await expect(row(page, 'Banish', 1, 1)).toBeVisible()
    await expect(page.locator('.um-reset').first()).toContainText('Life 1')
  })

  test('options for one list change only that list', async ({ page }) => {
    await openUse(page, 7)
    await expect(page.locator('.um-cue').first()).toBeVisible()
    await page.getByRole('button', { name: 'Options for this list' }).click()
    const sheet = page.getByRole('dialog', { name: 'Options for this list' })
    await expect(sheet).toContainText('Changes here apply to Wizard L6 LTP only.')
    await sheet.getByRole('group', { name: 'Incantation in each row' }).getByRole('button', { name: 'Off' }).click()
    await sheet.getByRole('group', { name: 'Order' }).getByRole('button', { name: 'A to Z' }).click()
    await sheet.getByRole('button', { name: 'Done' }).click()
    await expect(page.locator('.um-cue')).toHaveCount(0)
    const names = await page.locator('.um-col').first().locator('.um-nm').allInnerTexts()
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))

    // Another list keeps the defaults.
    await page.goto(appUrl('./#/listDetails/8'))
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await expect(page.locator('.um-cue').first()).toBeVisible()

    // And the first list can go back to them.
    await page.goto(appUrl('./#/listDetails/7'))
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await page.getByRole('button', { name: 'Options for this list' }).click()
    await page.getByRole('button', { name: 'Set this list back to my defaults' }).click()
    await expect(page.getByRole('button', { name: 'Set this list back to my defaults' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.locator('.um-cue').first()).toBeVisible()
  })

  test('the defaults on the Options screen reach every list that has not changed them', async ({ page }) => {
    await seedAndOpen(page, v87, '/options')
    await page.getByLabel('Incantation in each row').selectOption('Off')
    await page.getByLabel('Range, strip and Charge line').uncheck()
    await page.goto(appUrl('./#/listDetails/8'))
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await expect(page.locator('.um-row').first()).toBeVisible()
    await expect(page.locator('.um-cue')).toHaveCount(0)
    await expect(page.locator('.um-meta')).toHaveCount(0)
    // The list's own choice wins over the default.
    await page.getByRole('button', { name: 'Options for this list' }).click()
    await page.getByRole('group', { name: 'Incantation in each row' }).getByRole('button', { name: 'First words' }).click()
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.locator('.um-cue').first()).toBeVisible()
    await expect(page.locator('.um-meta')).toHaveCount(0)
  })

  test('a martial list merges an ability taken twice and shows chips and equipment', async ({ page }) => {
    // Archer L6 LTP: Sniper makes specialty arrows counted per Life.
    await openUse(page, 11)
    await expect(row(page, 'Pinning Arrow', 3, 3)).toBeVisible()
    await expect(row(page, 'Suppression Arrow', 1, 1)).toContainText('Charge x3')
    await expect(page.locator('.um-strip')).toContainText('Momentum')
    await expect(page.locator('.um-strip')).toContainText('Sniper')
    await page.getByRole('button', { name: 'Equipment', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Equipment' })).toContainText('Armor:')
    await page.getByRole('dialog', { name: 'Equipment' }).getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: /^Momentum/ }).click()
    await expect(page.getByRole('dialog', { name: 'Momentum' })).toContainText('Unlimited')
    await page.screenshot({ path: test.info().outputPath('archer-chip.png') })
  })

  test('a long list still fits, and the dark theme is readable', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await openUse(page, 5)
    const cols = page.locator('.um-cols')
    expect(await cols.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
    expect(await lowContrastText(page, 3, '.um')).toEqual([])
    await page.screenshot({ path: test.info().outputPath('healer-dark.png') })
    await row(page, 'Greater Heal', 1, 1).click()
    expect(await lowContrastText(page, 3, '.um-card')).toEqual([])
    await page.screenshot({ path: test.info().outputPath('healer-dark-opened.png') })
  })

  test('Escape closes an opened spell first, then leaves use mode', async ({ page }) => {
    await openUse(page, 7)
    await row(page, 'Banish', 1, 1).click()
    await expect(page.getByRole('dialog', { name: 'Banish' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/#\/use\/7$/)
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/#\/listDetails\/7$/)
  })
})

async function spellId(page: Page, name: string): Promise<number> {
  const { ALL_SPELLS } = await import('../helpers/rules')
  const spell = ALL_SPELLS.find((s: any) => s.name === name)
  if (!spell) throw new Error(`No spell named ${name}`)
  return spell.id
}
