import { test, expect } from '@playwright/test'
import { Action, CasterRun, formatViolations } from '../helpers/caster-run'
import { knownBug } from '../helpers/known-bugs'
import { casterEntries, casterSpellId, EXPERIENCED_ID, spellById, spellName, TableEntry } from '../helpers/rules'

// Shortest known sequences for the point bugs, written against whatever the
// class tables hold: "a" and "c" are two different cost-1 level-1 spells with
// no purchase limit, "d" is a cost-1 level-2 spell with no purchase limit.
// The random sequences in invariants-caster.spec.ts found these; the
// minimizer in e2e/tools cut them down.

const plain = (className: string, level: number): TableEntry[] =>
  casterEntries(className).filter(e => e.level === level && e.cost === 1 && e.max == null && e.id !== EXPERIENCED_ID && spellById(e.id).type !== 'Archetype' && !spellName(e.id).startsWith('Equipment:'))

const add = (entry: TableEntry, times = 1): Action[] => Array.from({ length: times }, () => ({ do: 'add', id: entry.id }))
const remove = (entry: TableEntry, times = 1): Action[] => Array.from({ length: times }, () => ({ do: 'remove', id: entry.id }))

async function play(page: any, className: string, maxLevel: number, actions: Action[], thenEmpty = false) {
  const run = new CasterRun(page, { className, maxLevel, lookThePart: false })
  await run.open()
  for (const action of actions) await run.apply(action)
  if (thenEmpty) await run.removeEverything()
  const result = await run.result()
  await test.info().attach('sequence', { body: result.trace.join('\n'), contentType: 'text/plain' })
  return result
}

for (const className of ['Bard', 'Druid', 'Healer', 'Wizard']) {
  test.describe(`${className}: point refunds`, () => {
    const [a, c] = plain(className, 1)
    const [d] = plain(className, 2)

    test('removing a spell leaves each level with the points a freshly built copy of the list would have', async ({ page }) => {
      knownBug('BUG-001')
      // Level 1 is spent on "a". "c" has to be paid from level 2. Removing one "a" frees a level-1
      // point, which should now pay for "c" and hand the level-2 point back.
      const result = await play(page, className, 2, [...add(a, 5), ...add(c), ...remove(a)])
      expect(result.final.levels.map((l: any) => l.points)).toEqual([0, 5])
    })

    test('after a removal the list can still buy everything it has points for', async ({ page }) => {
      knownBug('BUG-001')
      const result = await play(page, className, 2, [...add(a, 5), ...add(c), ...remove(a), ...add(d, 5)])
      expect(formatViolations(result.violations.filter(v => v.rule === 'refused-affordable-spell'))).toEqual([])
      expect(result.final.levels[1].spells.find((s: any) => s.id === d.id)?.purchased).toBe(5)
    })

    test('after removals a level cannot hold more of its own spells than it has points', async ({ page }) => {
      knownBug('BUG-001')
      // One "d", then six "a" (the sixth is paid from level 2), then two "a" removed.
      // Level 2 should have 4 points left. Buying five more "d" must stop at four.
      const result = await play(page, className, 2, [...add(d), ...add(a, 6), ...remove(a, 2), ...add(d, 5)])
      expect(formatViolations(result.violations.filter(v => ['overspent', 'accepted-unaffordable-spell'].includes(v.rule)))).toEqual([])
      expect(result.final.levels[1].spells.find((s: any) => s.id === d.id)?.purchased).toBe(5)
    })

    test('a list emptied after mixed adds and removes is back to its starting points', async ({ page }) => {
      knownBug('BUG-001')
      const result = await play(page, className, 2, [...add(a, 6), ...add(d), ...remove(a, 2), ...remove(d), ...remove(a, 4)])
      expect(result.final.levels.map((l: any) => ({ points: l.points, spells: l.spells.length }))).toEqual([
        { points: 5, spells: 0 },
        { points: 5, spells: 0 },
      ])
    })

    test('buying and then removing in the same order keeps every level right (no mixing of levels)', async ({ page }) => {
      const result = await play(page, className, 2, [...add(a, 3), ...add(d, 2), ...remove(d, 2), ...remove(a, 3)])
      expect(formatViolations(result.violations)).toEqual([])
      expect(result.final.levels.map((l: any) => l.points)).toEqual([5, 5])
    })
  })
}

test.describe('archetypes that change prices', () => {
  const first = (className: string, pick: (e: TableEntry) => boolean) => {
    const entry = casterEntries(className).find(pick)
    if (!entry) throw new Error(`no matching spell on the ${className} list`)
    return entry
  }
  const isEnchantment = (e: TableEntry) => spellById(e.id).type === 'Enchantment' && e.cost > 0
  const isEquipment = (e: TableEntry) => spellName(e.id).startsWith('Equipment:') && e.cost > 0

  test('Druid: an Enchantment bought before Ranger is charged at the Ranger price or handed back', async ({ page }) => {
    knownBug('BUG-010')
    const enchantment = first('Druid', isEnchantment)
    const result = await play(page, 'Druid', 6, [...add(enchantment), { do: 'add', id: casterSpellId('Druid', 'Ranger') }])
    expect(formatViolations(result.violations)).toEqual([])
  })

  test('Druid: an Enchantment bought under Ranger costs double and is refunded in full when Ranger goes', async ({ page }) => {
    const enchantment = first('Druid', isEnchantment)
    const ranger = casterSpellId('Druid', 'Ranger')
    const result = await play(page, 'Druid', 6, [{ do: 'add', id: ranger }, ...add(enchantment), { do: 'remove', id: ranger }], true)
    expect(formatViolations(result.violations)).toEqual([])
  })

  test('Druid: Equipment bought before Ranger is handed back, and is free under Ranger', async ({ page }) => {
    const equipment = first('Druid', isEquipment)
    const ranger = casterSpellId('Druid', 'Ranger')
    const result = await play(page, 'Druid', 6, [...add(equipment), { do: 'add', id: ranger }, ...add(equipment), { do: 'remove', id: ranger }], true)
    expect(formatViolations(result.violations)).toEqual([])
  })

  test('Bard: Equipment bought before Dervish is handed back, and costs double under Dervish', async ({ page }) => {
    const equipment = first('Bard', isEquipment)
    const dervish = casterSpellId('Bard', 'Dervish')
    const result = await play(page, 'Bard', 6, [...add(equipment), { do: 'add', id: dervish }, ...add(equipment), { do: 'remove', id: dervish }], true)
    expect(formatViolations(result.violations)).toEqual([])
  })

  test('Healer: Heal and Priest in either order keep points and prices in step', async ({ page }) => {
    knownBug('BUG-007')
    const heal = casterEntries('Healer').find(e => spellName(e.id) === 'Heal')!
    const priest = casterSpellId('Healer', 'Priest')
    const one = await play(page, 'Healer', 6, [...add(heal), { do: 'add', id: priest }])
    const two = await play(page, 'Healer', 6, [{ do: 'add', id: priest }, ...add(heal), { do: 'remove', id: priest }])
    expect(formatViolations([...one.violations, ...two.violations])).toEqual([])
  })
})
