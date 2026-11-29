import { Page } from '@playwright/test'
import { test, expect } from '../helpers/test'
import { addSpell, EditView, mainText, open, readEdit, savedList, seedAndOpen, trackErrors } from '../helpers/app'
import { emptyCasterList, SavedList } from '../helpers/model'
import { CASTER_ARCHETYPES, CASTER_CLASSES, casterEntries, casterSpellId, EXPERIENCED_ID, spellById } from '../helpers/rules'

// What the caster screens show for every class, level, Look The Part setting
// and archetype. These are records of current behaviour, not statements of
// what the rules say.

const editText = (view: EditView) =>
  view.levels
    .flatMap(level => [
      `Level ${level.level} (${level.points}) available: ${level.available}`,
      ...level.spells.map(s => `  ${s.name}${s.purchased ? ` x${s.purchased}` : ''} | cost ${s.cost ?? '-'}${s.restricted ? ' | restricted' : ''}`),
    ])
    .join('\n')

async function showEverything(page: Page) {
  for (const label of ['show type/school', 'show incantation', 'show strips/materials', 'show range']) await page.getByLabel(label).check()
}

/** A list holding one of every ordinary spell of the class, to render every entry on the details page. */
function everySpellList(className: string, archetype?: string): SavedList {
  const list = emptyCasterList(1, className, 6, false, `Every ${className} spell`)
  for (const entry of casterEntries(className)) {
    const isArchetype = spellById(entry.id).type === 'Archetype'
    if (entry.id === EXPERIENCED_ID) continue
    if (isArchetype && spellById(entry.id).name !== archetype) continue
    list.levels[entry.level - 1].spells.push({ id: entry.id, purchased: 1, rolledDown: { [entry.level]: entry.cost }, experienced: 0 })
  }
  list.levels.forEach((level: any) => (level.points = 0))
  return list
}

for (const className of CASTER_CLASSES) {
  test.describe(`${className} screens`, () => {
    test('edit screen for every level, with and without Look The Part', async ({ page }) => {
      const errors = trackErrors(page)
      const blocks: string[] = []
      for (let level = 1; level <= 6; level++) {
        for (const lookThePart of [false, true]) {
          await seedAndOpen(page, [emptyCasterList(1, className, level, lookThePart)], '/editList/1')
          blocks.push(`=== ${className}, level ${level}, Look The Part ${lookThePart ? 'on' : 'off'}\n${editText(await readEdit(page))}`)
        }
      }
      expect(blocks.join('\n\n') + '\n').toMatchSnapshot(`edit-${className.toLowerCase()}.txt`)
      expect(errors).toEqual([])
    })

    test('details screen with every spell', async ({ page }) => {
      const errors = trackErrors(page)
      await seedAndOpen(page, [everySpellList(className)], '/listDetails/1')
      await showEverything(page)
      expect((await mainText(page)) + '\n').toMatchSnapshot(`details-${className.toLowerCase()}.txt`)
      expect(errors).toEqual([])
    })

    for (const archetype of CASTER_ARCHETYPES[className]) {
      test(`edit screen after taking ${archetype}`, async ({ page }) => {
        const errors = trackErrors(page)
        await seedAndOpen(page, [emptyCasterList(1, className, 6, false)], '/editList/1')
        await addSpell(page, className, casterSpellId(className, archetype))
        expect(editText(await readEdit(page)) + '\n').toMatchSnapshot(`edit-${className.toLowerCase()}-${archetype.toLowerCase()}.txt`)
        expect(errors).toEqual([])
      })

      test(`details screen with every spell and ${archetype}`, async ({ page }) => {
        const errors = trackErrors(page)
        await seedAndOpen(page, [everySpellList(className, archetype)], '/listDetails/1')
        await showEverything(page)
        expect((await mainText(page)) + '\n').toMatchSnapshot(`details-${className.toLowerCase()}-${archetype.toLowerCase()}.txt`)
        expect(errors).toEqual([])
      })

      test(`${archetype}: opening the editor on a list with every spell removes what the archetype forbids`, async ({ page }) => {
        const errors = trackErrors(page)
        await seedAndOpen(page, [everySpellList(className, archetype)], '/editList/1')
        const view = await readEdit(page)
        const saved = await savedList(page, 1)
        const kept = saved.levels.flatMap((l: any) => l.spells.map((s: any) => spellById(s.id).name))
        const lines = [`Kept (${kept.length}): ${kept.join(', ')}`, '', editText(view)]
        expect(lines.join('\n') + '\n').toMatchSnapshot(`cleanup-${className.toLowerCase()}-${archetype.toLowerCase()}.txt`)
        expect(errors).toEqual([])
      })
    }

  })
}
