import { test, expect } from '@playwright/test'
import { longPress, mainText, open, savedList, seedAndOpen, settle, trackErrors } from '../helpers/app'
import { choiceGroups, martialButtons, newMartialList, readMartialEdit } from '../helpers/martial'
import { RAW, spellName } from '../helpers/rules'

const options = (items: Awaited<ReturnType<typeof readMartialEdit>>) => items.filter(i => i.kind === 'option') as any[]
const chosenNames = (items: Awaited<ReturnType<typeof readMartialEdit>>) => options(items).filter(o => o.chosen).map(o => o.name)

test.describe('martial list details', () => {
  test('shows the class equipment and the abilities of each level', async ({ page }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, [newMartialList(1, 'Archer', 6, false)], '/listDetails/1')
    const text = await mainText(page)
    const equipment = RAW.ARCHER_EQUIPMENT
    expect(text).toContain(`Armor: ${equipment.armor}`)
    expect(text).toContain(`Shields: ${equipment.shields}`)
    expect(text).toContain(`Weapons: ${equipment.weapons}`)
    for (let level = 1; level <= 6; level++) expect(text).toContain(`Level ${level}`)
    expect(text).toContain('Look the part:\n-\nLevel 1')
    expect(errors).toEqual([])
  })

  test('Look The Part fills its section', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Archer', 6, true)], '/listDetails/1')
    expect(await mainText(page)).toContain('Look the part:\nPick one in edit mode:')
  })

  test('Edit opens the martial editor and Done Editing comes back', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Warrior', 6, false)], '/listDetails/1')
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/#\/editMartialList\/1$/)
    await page.getByRole('button', { name: 'Done Editing' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
  })
})

test.describe('martial choices', () => {
  test('pick one: the choice is highlighted, saved, and can be switched and cleared', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Scout', 4, false)], '/editMartialList/1')
    let items = await readMartialEdit(page)
    const [first, second] = options(items)
    await martialButtons(page).nth(first.button).click()
    await settle(page)
    expect(chosenNames(await readMartialEdit(page))).toEqual([first.name])
    expect(choiceGroups(await savedList(page, 1)).flatMap(g => g.options.filter(o => o.chosen).map(o => spellName(o.id)))).toEqual([first.name])

    await martialButtons(page).nth(second.button).click()
    await settle(page)
    expect(chosenNames(await readMartialEdit(page))).toEqual([second.name])

    items = await readMartialEdit(page)
    await martialButtons(page).nth((items.find(i => i.kind === 'clear') as any).button).click()
    await settle(page)
    expect(chosenNames(await readMartialEdit(page))).toEqual([])
    expect(choiceGroups(await savedList(page, 1)).flatMap(g => g.options.filter(o => o.chosen))).toEqual([])
  })

  test('pick two of three: a third choice replaces the earliest one', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Archer', 1, false)], '/editMartialList/1')
    const [a, b, c] = options(await readMartialEdit(page))
    for (const option of [a, b]) {
      await martialButtons(page).nth(option.button).click()
      await settle(page)
    }
    expect(chosenNames(await readMartialEdit(page))).toEqual([a.name, b.name])
    await martialButtons(page).nth(c.button).click()
    await settle(page)
    expect(chosenNames(await readMartialEdit(page))).toEqual([b.name, c.name])
    await martialButtons(page).nth(b.button).click()
    await settle(page)
    expect(chosenNames(await readMartialEdit(page))).toEqual([c.name])
  })

  test('the chosen archetype shows on the details page', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Paladin', 6, false)], '/editMartialList/1')
    await page.getByRole('button', { name: 'Guardian', exact: true }).click()
    await settle(page)
    await open(page, '/listDetails/1')
    expect(await mainText(page)).toContain('Archetype chosen: Guardian')
  })

  test('choices survive a reload', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Scout', 6, true)], '/editMartialList/1')
    await page.getByRole('button', { name: 'Apex', exact: true }).click()
    await settle(page)
    const before = await savedList(page, 1)
    await page.reload()
    expect(chosenNames(await readMartialEdit(page))).toEqual(['Apex'])
    expect(await savedList(page, 1)).toEqual(before)
  })

  test('a long press on an ability shows its text', async ({ page }) => {
    await seedAndOpen(page, [newMartialList(1, 'Paladin', 2, false)], '/editMartialList/1')
    const ability = (await readMartialEdit(page)).find(i => i.kind === 'ability') as any
    await longPress(page, martialButtons(page).nth(ability.button))
    const modal = page.locator('.modal.show')
    await expect(modal).toContainText(ability.name)
    await expect(modal).toContainText('Frequency for Paladin:')
  })
})
