import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { mainText, seedAndOpen, trackErrors } from '../helpers/app'
import { lowContrastText } from '../helpers/contrast'
import { loadFixture } from '../helpers/fixtures'
import { ALL_SPELLS } from '../helpers/rules'

// A tap on a spell or ability on the list screen opens its rules
// (src/components/SpellRules.tsx), with the frequency the list shows.

const v87 = loadFixture('v8.7')
const migrated = loadFixture('v8.7-migration')
const spell = (name: string) => ALL_SPELLS.find(s => s.name === name)
const dialog = (page: Page) => page.getByRole('dialog')
const firstLine = (text: string) => text.split('\n')[0]

async function openList(page: Page, lists: any[], id: number) {
  await seedAndOpen(page, lists, `/listDetails/${id}`)
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
}

test.describe('tap a spell for its rules', () => {
  test('a caster spell opens with its frequency, incantation and rules, and closes again', async ({ page }) => {
    const errors = trackErrors(page)
    await openList(page, v87, 7)
    const before = await mainText(page)
    await page.getByRole('button', { name: 'Dispel Magic', exact: true }).click()
    await expect(dialog(page)).toBeVisible()
    const dispel = spell('Dispel Magic')
    await expect(dialog(page).getByRole('heading')).toContainText('Dispel Magic')
    await expect(dialog(page)).toContainText(`${dispel.type}, ${dispel.school} ( ${dispel.range} )`)
    await expect(dialog(page)).toContainText('Frequency: 1/Refresh Charge x3')
    await expect(dialog(page)).toContainText(firstLine(dispel.incantation))
    await expect(dialog(page)).toContainText(`Effect: ${firstLine(dispel.effect)}`)
    await expect(dialog(page)).toContainText(`Note: ${dispel.note}`)
    await expect(page.locator('.modal.show')).toHaveCSS('opacity', '1')
    expect(await lowContrastText(page, 3, '.modal.show')).toEqual([])
    await page.screenshot({ path: test.info().outputPath('dispel-magic-light.png') })
    await dialog(page).getByRole('button', { name: 'Close' }).click()
    await expect(dialog(page)).toHaveCount(0)
    expect(await mainText(page)).toBe(before)
    expect(errors).toEqual([])
  })

  test('a tap anywhere on the spell line opens it, not only on the name', async ({ page }) => {
    await openList(page, v87, 7)
    await page.getByLabel('show incantation').check()
    await page.getByText('"From thy bindings thou art released" x5').click()
    await expect(dialog(page).getByRole('heading')).toContainText('Release')
  })

  test('the name can be opened from the keyboard', async ({ page }) => {
    await openList(page, v87, 7)
    await page.getByRole('button', { name: 'Throw', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page).getByRole('heading')).toContainText('Throw')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
  })

  test('the frequency in the rules is the one the list shows, archetype included', async ({ page }) => {
    // Warlock doubles Magic Balls in the Death and Flame Schools: Fireball is 2/Ball.
    await openList(page, migrated, 2)
    expect(await mainText(page)).toContain('1x Fireball 2/Ball Unlimited')
    await page.getByRole('button', { name: 'Fireball', exact: true }).click()
    await expect(dialog(page)).toContainText('Frequency: 2/Ball Unlimited')
  })

  test('a martial archetype and its abilities open their rules', async ({ page }) => {
    // Archer L6 LTP has Sniper.
    await openList(page, v87, 11)
    await page.getByRole('button', { name: 'Archetype chosen: Sniper' }).click()
    await expect(dialog(page).getByRole('heading')).toContainText('Sniper')
    await expect(dialog(page)).toContainText(`Effect: ${firstLine(spell('Sniper').effect)}`)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    // Sniper makes specialty arrows 1 Arrow/Life Charge x3.
    expect(await mainText(page)).toContain('Suppression Arrow 1 Arrow/Life Charge x3')
    await page.getByRole('button', { name: 'Suppression Arrow', exact: true }).click()
    await expect(dialog(page).getByRole('heading')).toContainText('Suppression Arrow')
    await expect(dialog(page)).toContainText('Frequency: 1 Arrow/Life Charge x3')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    // An ability the archetype adds.
    await page.getByRole('button', { name: 'Momentum', exact: true }).click()
    await expect(dialog(page).getByRole('heading')).toContainText('Momentum')
    await expect(dialog(page)).toContainText('Frequency: 1/ Unlimited')
    await page.keyboard.press('Escape')

    // A pick-one that was chosen.
    await page.getByRole('button', { name: 'Spell chosen: Pinning Arrow' }).first().click()
    await expect(dialog(page).getByRole('heading')).toContainText('Pinning Arrow')
    await expect(dialog(page)).toContainText('Frequency: 1 Arrow/Life Charge x3')
  })

  test('the rules are readable on the dark theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await openList(page, v87, 7)
    await page.getByRole('button', { name: 'Dispel Magic', exact: true }).click()
    await expect(dialog(page)).toBeVisible()
    await expect(page.locator('.modal.show')).toHaveCSS('opacity', '1')
    expect(await lowContrastText(page, 3, '.modal.show')).toEqual([])
    await page.screenshot({ path: test.info().outputPath('dispel-magic-dark.png') })
  })
})
