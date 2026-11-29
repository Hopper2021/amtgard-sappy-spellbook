import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { mainText, open, seedAndOpen, settle, trackErrors } from '../helpers/app'
import { martialButtons, martialEditText, newMartialList, readMartialEdit } from '../helpers/martial'
import { MARTIAL_CLASSES, MARTIAL_CLASS_SPELL_LISTS, spellName } from '../helpers/rules'

// What the martial screens show for every class, level, Look The Part setting
// and archetype. Records of current behaviour.

async function showEverything(page: Page) {
  for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
}

const archetypesOf = (className: string): string[] =>
  MARTIAL_CLASS_SPELL_LISTS[className].levels.flatMap((level: any) =>
    level.spells.flatMap((group: any) => (group.optionalPickOne || []).map((option: any) => spellName(option.id))),
  )

for (const className of MARTIAL_CLASSES) {
  test.describe(`${className} screens`, () => {
    test('details and edit screens for every level, with and without Look The Part', async ({ page }) => {
      const errors = trackErrors(page)
      const blocks: string[] = []
      for (let level = 1; level <= 6; level++) {
        for (const lookThePart of [false, true]) {
          await seedAndOpen(page, [newMartialList(1, className, level, lookThePart)], '/listDetails/1')
          const details = await mainText(page)
          await open(page, '/editMartialList/1')
          const edit = martialEditText(await readMartialEdit(page))
          blocks.push(`=== ${className}, level ${level}, Look The Part ${lookThePart ? 'on' : 'off'}\n--- details\n${details}\n--- edit\n${edit}`)
        }
      }
      expect(blocks.join('\n\n') + '\n').toMatchSnapshot(`${className.toLowerCase()}.txt`)
      expect(errors).toEqual([])
    })

    test('details screen at level 6 with everything shown', async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, [newMartialList(1, className, 6, true)], '/listDetails/1')
      await showEverything(page)
      expect((await mainText(page)) + '\n').toMatchSnapshot(`${className.toLowerCase()}-details-full.txt`)
      expect(errors).toEqual([])
    })

    for (const archetype of archetypesOf(className)) {
      test(`screens after choosing ${archetype}`, async ({ page }) => {
        const errors = trackErrors(page)
        await seedAndOpen(page, [newMartialList(1, className, 6, true)], '/editMartialList/1')
        await page.getByRole('button', { name: archetype, exact: true }).click()
        await settle(page)
        const edit = martialEditText(await readMartialEdit(page))
        await open(page, '/listDetails/1')
        await showEverything(page)
        const details = await mainText(page)
        expect(`--- edit\n${edit}\n--- details\n${details}\n`).toMatchSnapshot(`${className.toLowerCase()}-${archetype.toLowerCase()}.txt`)
        expect(errors).toEqual([])
      })

      test(`${archetype} can be cleared again and the list goes back to how it was`, async ({ page }) => {
        const errors = trackErrors(page)
        await seedAndOpen(page, [newMartialList(1, className, 6, true)], '/editMartialList/1')
        const before = martialEditText(await readMartialEdit(page))
        const archetypeButton = page.getByRole('button', { name: archetype, exact: true })
        await archetypeButton.click()
        await settle(page)
        const items = await readMartialEdit(page)
        // The Clear button of the group that holds the archetype is the last Clear before it.
        const at = items.findIndex(i => i.kind === 'option' && i.name === archetype)
        const clear = items.slice(0, at).filter(i => i.kind === 'clear').pop() as any
        await martialButtons(page).nth(clear.button).click()
        await settle(page)
        expect(martialEditText(await readMartialEdit(page))).toBe(before)
        expect(errors).toEqual([])
      })
    }
  })
}
