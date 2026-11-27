import { test, expect } from '@playwright/test'
import { addSpell, expandAllLevels, readEdit, savedList, seedAndOpen, settle, toastText, trackErrors } from '../helpers/app'
import { emptyCasterList, SavedList } from '../helpers/model'
import { ARCHETYPE_BUGS, knownBug } from '../helpers/known-bugs'
import { CASTER_ARCHETYPES, CASTER_CLASSES, casterEntries, casterSpellId, EXPERIENCED_ID, spellById } from '../helpers/rules'

// An archetype forbids some spells. The app applies that in three places:
// the greyed-out entries on the edit screen, the pass that removes forbidden
// spells from a list, and the message shown when a greyed-out entry is tapped.
// These tests check that the three agree with each other. They do not check
// them against the rulebook.

function everySpellList(className: string, archetype: string): SavedList {
  const list = emptyCasterList(1, className, 6, false, `Every ${className} spell`)
  for (const entry of casterEntries(className)) {
    const spell = spellById(entry.id)
    if (entry.id === EXPERIENCED_ID) continue
    if (spell.type === 'Archetype' && spell.name !== archetype) continue
    list.levels[entry.level - 1].spells.push({ id: entry.id, purchased: 1, rolledDown: { [entry.level]: entry.cost }, experienced: 0 })
  }
  list.levels.forEach((level: any) => (level.points = 0))
  return list
}

for (const className of CASTER_CLASSES) {
  for (const archetype of CASTER_ARCHETYPES[className]) {
    test.describe(`${className} ${archetype}`, () => {
      test('the spells removed from a list are exactly the ones shown as restricted', async ({ page }) => {
        if (ARCHETYPE_BUGS[`${archetype}:removed-vs-restricted`]) knownBug(ARCHETYPE_BUGS[`${archetype}:removed-vs-restricted`])
        const errors = trackErrors(page)
        const seeded = everySpellList(className, archetype)
        await seedAndOpen(page, [seeded], '/editList/1')
        await settle(page)
        const view = await readEdit(page)
        const saved = await savedList(page, 1)
        const all = seeded.levels.flatMap((l: any) => l.spells.map((s: any) => `L${l.level} ${spellById(s.id).name}`))
        const kept = new Set(saved.levels.flatMap((l: any) => l.spells.map((s: any) => `L${l.level} ${spellById(s.id).name}`)))
        const removed = all.filter(name => !kept.has(name)).sort()
        const restricted = view.levels.flatMap(l => l.spells.filter(s => s.restricted).map(s => `L${l.level} ${s.name}`)).sort()
        expect({ removedButNotRestricted: removed.filter(n => !restricted.includes(n)), restrictedButKept: restricted.filter(n => kept.has(n)) }).toEqual({
          removedButNotRestricted: [],
          restrictedButKept: [],
        })
        expect(errors).toEqual([])
      })

      test('tapping a restricted spell names the archetype and buys nothing', async ({ page }) => {
        if (ARCHETYPE_BUGS[`${archetype}:toast`]) knownBug(ARCHETYPE_BUGS[`${archetype}:toast`])
        await seedAndOpen(page, [emptyCasterList(1, className, 6, false)], '/editList/1')
        await addSpell(page, className, casterSpellId(className, archetype))
        await expandAllLevels(page)
        const before = await savedList(page, 1)
        const buttons = page.locator('.accordion-body button.btn-danger')
        const count = await buttons.count()
        const wrong: string[] = []
        for (let i = 0; i < count; i++) {
          const name = ((await buttons.nth(i).textContent()) || '').replace(/\(cost.*$/, '').trim()
          await buttons.nth(i).click()
          await settle(page)
          const toast = (await toastText(page)).replace(/\s+/g, ' ')
          if (!toast.includes(`Unable to add spell due to${archetype} limitations.`) && !toast.includes(`Unable to add spell due to ${archetype} limitations.`)) wrong.push(`${name}: "${toast}"`)
        }
        expect(wrong).toEqual([])
        expect(await savedList(page, 1)).toEqual(before)
      })
    })
  }
}
