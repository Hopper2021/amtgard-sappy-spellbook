import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { listRow, mainText, savedList, savedLists, seedAndOpen, trackErrors } from '../helpers/app'
import { loadFixture, slug } from '../helpers/fixtures'
import { knownBug } from '../helpers/known-bugs'
import { CASTER_CLASSES, CURRENT_AMTGARD_VERSION } from '../helpers/rules'

// Lists written by three generations of the app. Whatever the current build
// does with them is recorded here, so a later change in how old lists are
// treated shows up as a snapshot difference.

// Both list pages, current and legacy, always draw all four boxes. check()
// waits for each box, so the page does not have to be drawn yet when this runs.
async function showEverything(page: Page) {
  for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
}

test.describe('lists saved before versions were tracked', () => {
  const lists = loadFixture('legacy-unversioned')
  for (const list of lists) {
    test(`${list.name} (id ${list.id}) opens read-only`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/legacyListDetails/${list.id}$`))
      await expect(page.getByText('This list is out of date with the current rulebook versions and cannot be edited.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0)
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`legacy-unversioned/${slug(list.name)}.txt`)
      expect(await savedLists(page)).toEqual(lists)
      expect(errors).toEqual([])
    })
  }
})

test.describe('lists saved as V8.6.4', () => {
  const lists = loadFixture('v8.6.4')
  for (const list of lists) {
    const isCaster = CASTER_CLASSES.includes(list.class)

    test(`${list.name} (id ${list.id}) opens as a current list`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
      await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible()
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`v8.6.4/${slug(list.name)}.txt`)
      const saved = await savedList(page, list.id)
      expect(saved.version).toBe(CURRENT_AMTGARD_VERSION)
      expect({ name: saved.name, class: saved.class, maxLevel: saved.maxLevel, lookThePart: saved.lookThePart }).toEqual({
        name: list.name,
        class: list.class,
        maxLevel: list.maxLevel,
        lookThePart: list.lookThePart,
      })
      if (isCaster) expect(saved.levels).toEqual(list.levels)
      expect(errors).toEqual([])
    })

    if (!isCaster) {
      test(`${list.name} (id ${list.id}) keeps its Look The Part abilities`, async ({ page }) => {
        knownBug('BUG-009')
        await seedAndOpen(page, lists)
        await listRow(page, list.name).first().click()
        await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
        expect((await savedList(page, list.id)).lookThePartSpells).toEqual(list.lookThePartSpells)
      })
    }
  }
})

test.describe('lists saved as V8.7', () => {
  const lists = loadFixture('v8.7')
  for (const list of lists) {
    const isCaster = CASTER_CLASSES.includes(list.class)
    test(`${list.name} (id ${list.id}) opens and edits without errors`, async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, lists)
      await listRow(page, list.name).first().click()
      await expect(page).toHaveURL(new RegExp(`#/listDetails/${list.id}$`))
      await showEverything(page)
      expect(await mainText(page)).toMatchSnapshot(`v8.7/${slug(list.name)}.txt`)
      await page.getByRole('button', { name: 'Edit' }).click()
      await expect(page).toHaveURL(new RegExp(`#/${isCaster ? 'editList' : 'editMartialList'}/${list.id}$`))
      await expect(page.getByRole('button', { name: 'Done Editing' })).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('looking at lists does not change what is saved', async ({ page }) => {
    await seedAndOpen(page, lists)
    for (const list of lists) {
      await listRow(page, list.name).first().click()
      await expect(page.getByText(`Class: ${list.class}`)).toBeVisible()
      await page.getByRole('button', { name: 'Edit' }).click()
      await expect(page.getByRole('button', { name: 'Done Editing' })).toBeVisible()
      await page.goBack()
      await page.goBack()
      await expect(page).toHaveURL(/#\/$/)
    }
    const after = await savedLists(page)
    for (const [i, list] of lists.entries()) expect(after[i], list.name).toEqual(list)
  })
})
