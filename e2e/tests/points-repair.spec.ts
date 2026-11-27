import { test, expect } from '@playwright/test'
import { addSpell, mainText, open, readEdit, removeSpell, savedList, seedAndOpen, toastText, trackErrors } from '../helpers/app'
import { canonicalRemaining, emptyCasterList, SavedList, startingPoints } from '../helpers/model'
import { newMartialList } from '../helpers/martial'
import { casterEntries, EXPERIENCED_ID, spellById, spellName, TableEntry } from '../helpers/rules'

// Behaviour added with the point fix: points are worked out from what a list
// holds, lists saved with wrong totals are put right, a list that holds more
// than it can pay for is flagged instead of changed, and an archetype that
// changes prices reprices what the list already holds.

const isPlain = (e: TableEntry) => e.id !== EXPERIENCED_ID && spellById(e.id).type !== 'Archetype' && !spellName(e.id).startsWith('Equipment:')
const cheap = (className: string, level: number, extra: (e: TableEntry) => boolean = () => true) => {
  const entry = casterEntries(className).find(e => e.level === level && e.cost === 1 && e.max == null && isPlain(e) && extra(e))
  if (!entry) throw new Error(`no cost-1 unlimited spell for ${className} level ${level}`)
  return entry
}
const hold = (list: SavedList, entry: TableEntry, purchased: number) => {
  list.levels[entry.level - 1].spells.push({ id: entry.id, purchased, experienced: 0 })
}
const points = (list: SavedList) => list.levels.map((l: any) => l.points)

test.describe('lists saved with wrong point totals', () => {
  test('an empty list that lost a point gets it back when the app starts', async ({ page }) => {
    const list = emptyCasterList(1, 'Wizard', 2, false)
    list.levels[0].points = 4 // what the old refund bug left behind
    await seedAndOpen(page, [list], '/listDetails/1')
    expect(await mainText(page)).toContain('L1: 5,L2: 5,')
    expect(points(await savedList(page, 1))).toEqual([5, 5])
  })

  test('points left on the wrong level are moved to the right one', async ({ page }) => {
    const a = cheap('Wizard', 1)
    const list = emptyCasterList(1, 'Wizard', 2, false)
    hold(list, a, 5)
    list.levels[0].points = 1 // five points of level-1 spells, shown as 1 and 4
    list.levels[1].points = 4
    await seedAndOpen(page, [list], '/editList/1')
    expect((await readEdit(page)).levels.map(l => l.points)).toEqual([0, 5])
    expect(points(await savedList(page, 1))).toEqual([0, 5])
  })

  test('the repair changes points only, never the spells', async ({ page }) => {
    const a = cheap('Healer', 1)
    const d = cheap('Healer', 2)
    const list = emptyCasterList(1, 'Healer', 3, true)
    hold(list, a, 6)
    hold(list, d, 2)
    list.levels.forEach((level: any) => (level.points = 0))
    await seedAndOpen(page, [list], '/')
    const saved = await savedList(page, 1)
    expect(saved.levels.map((l: any) => l.spells)).toEqual(list.levels.map((l: any) => l.spells))
    expect(points(saved)).toEqual([0, 2, 6])
  })

  test('a martial list that lost its Look The Part abilities gets them back, with nothing chosen', async ({ page }) => {
    const errors = trackErrors(page)
    const list = newMartialList(1, 'Archer', 6, true)
    const expected = JSON.parse(JSON.stringify(list.lookThePartSpells))
    delete list.lookThePartSpells // what opening a V8.6.4 list used to leave behind
    await seedAndOpen(page, [list], '/listDetails/1')
    expect(await mainText(page)).toContain('Look the part:\nPick one in edit mode:')
    expect((await savedList(page, 1)).lookThePartSpells).toEqual(expected)
    expect(errors).toEqual([])
  })
})

test.describe('a list that holds more than it can pay for', () => {
  // Six points of level-2 spells on a level that has five. The old refund bug could produce this.
  const overBudget = () => {
    const list = emptyCasterList(1, 'Bard', 2, false)
    hold(list, cheap('Bard', 2), 6)
    list.levels[1].points = 0
    return list
  }

  test('is flagged in the editor and nothing is removed', async ({ page }) => {
    const list = overBudget()
    await seedAndOpen(page, [list], '/editList/1')
    await expect(page.locator('.alert-warning')).toContainText('This list holds 1 more point of spells than it can pay for.')
    const saved = await savedList(page, 1)
    expect(saved.levels[1].spells).toEqual(list.levels[1].spells)
    expect(points(saved)).toEqual([5, 0])
  })

  test('cannot buy more until it is legal again, and removing a spell clears the warning', async ({ page }) => {
    const d = cheap('Bard', 2)
    await seedAndOpen(page, [overBudget()], '/editList/1')
    await addSpell(page, 'Bard', d.id)
    expect(await toastText(page)).toContain('You cannot afford this spell at this level.')
    expect((await savedList(page, 1)).levels[1].spells[0].purchased).toBe(6)

    await removeSpell(page, 'Bard', 1, d.id)
    await expect(page.locator('.alert-warning')).toHaveCount(0)
    const saved = await savedList(page, 1)
    expect(saved.levels[1].spells[0].purchased).toBe(5)
    expect(points(saved)).toEqual([5, 0])
  })
})

test.describe('archetypes that change prices reprice what the list holds', () => {
  const isEnchantment = (e: TableEntry) => spellById(e.id).type === 'Enchantment' && e.cost > 0
  const ranger = () => casterEntries('Druid').find(e => spellName(e.id) === 'Ranger')!

  test('Equipment bought before Ranger stays on the list and becomes free', async ({ page }) => {
    const equipment = casterEntries('Druid').find(e => spellName(e.id).startsWith('Equipment:') && e.cost > 0)!
    await seedAndOpen(page, [emptyCasterList(1, 'Druid', 6, false)], '/editList/1')
    await addSpell(page, 'Druid', equipment.id)
    await addSpell(page, 'Druid', ranger().id)
    const view = await readEdit(page)
    expect(view.levels[equipment.level - 1].spells[equipment.index]).toMatchObject({ purchased: 1, cost: 0 })
    const expected = startingPoints(6, false)
    expected[ranger().level - 1] -= ranger().cost
    expect(view.levels.map(l => l.points)).toEqual(expected)
  })

  test('an Enchantment bought before Ranger stays and is charged double', async ({ page }) => {
    const enchantment = casterEntries('Druid').find(isEnchantment)!
    await seedAndOpen(page, [emptyCasterList(1, 'Druid', 6, false)], '/editList/1')
    await addSpell(page, 'Druid', enchantment.id)
    await addSpell(page, 'Druid', ranger().id)
    const view = await readEdit(page)
    expect(view.levels[enchantment.level - 1].spells[enchantment.index]).toMatchObject({ purchased: 1, cost: enchantment.cost * 2 })
    const demand = [0, 0, 0, 0, 0, 0]
    demand[enchantment.level - 1] += enchantment.cost * 2
    demand[ranger().level - 1] += ranger().cost
    expect(view.levels.map(l => l.points)).toEqual(canonicalRemaining(startingPoints(6, false), demand).remaining)
  })

  test('Ranger is refused when the list cannot pay the doubled Enchantments, and the message names them', async ({ page }) => {
    // Up to five points of Enchantments on each level: legal as it stands, too dear once doubled.
    const list = emptyCasterList(1, 'Druid', 6, false)
    const names: string[] = []
    let total = 0
    for (let level = 1; level <= 6; level++) {
      let spent = 0
      for (const entry of casterEntries('Druid').filter(e => e.level === level && isEnchantment(e))) {
        const copies = Math.min(entry.max ?? 5, Math.floor((5 - spent) / entry.cost))
        if (copies < 1) continue
        hold(list, entry, copies)
        names.push(spellName(entry.id))
        spent += copies * entry.cost
      }
      list.levels[level - 1].points = 5 - spent
      total += spent
    }
    expect(total * 2 + ranger().cost, 'the test list has to be unaffordable under Ranger').toBeGreaterThan(30)

    await seedAndOpen(page, [list], '/editList/1')
    const before = await savedList(page, 1)
    await addSpell(page, 'Druid', ranger().id)
    const toast = await toastText(page)
    expect(toast).toContain('You cannot afford Ranger with this list. It raises the cost of ')
    for (const name of names) expect(toast).toContain(name)
    expect(toast).toContain('Remove some of them first.')
    expect(await savedList(page, 1)).toEqual(before)
  })

  test('Ranger cannot be dropped while the list relies on its free Equipment, and the message names it', async ({ page }) => {
    // Every point is spent, and one piece of Equipment is held for free under Ranger.
    const equipment = casterEntries('Druid')
      .filter(e => spellName(e.id).startsWith('Equipment:') && e.cost > 0)
      .sort((x, y) => y.cost - x.cost)[0]
    // Level-1 spells may be paid from any level, so one cheap level-1 spell can use up every point.
    const filler = cheap('Druid', 1, e => spellById(e.id).type !== 'Enchantment')
    const list = emptyCasterList(1, 'Druid', 6, false)
    hold(list, ranger(), 1)
    hold(list, equipment, 1)
    hold(list, filler, 30 - ranger().cost)
    const demand = [30 - ranger().cost, 0, 0, 0, 0, 0]
    demand[ranger().level - 1] += ranger().cost
    list.levels.forEach((l: any) => (l.points = 0))
    expect(canonicalRemaining(startingPoints(6, false), demand)).toMatchObject({ feasible: true, remaining: [0, 0, 0, 0, 0, 0] })
    expect(equipment.cost, 'the Equipment has to cost more than Ranger gives back').toBeGreaterThan(ranger().cost)

    await seedAndOpen(page, [list], '/editList/1')
    await expect(page.locator('.alert-warning')).toHaveCount(0)
    const before = await savedList(page, 1)
    await removeSpell(page, 'Druid', 1, ranger().id)
    const toast = await toastText(page)
    expect(toast).toContain('You cannot remove Ranger yet.')
    expect(toast).toContain(spellName(equipment.id))
    expect(await savedList(page, 1)).toEqual(before)
  })

  test('Heal is free under Priest and is charged again when Priest goes', async ({ page }) => {
    const heal = casterEntries('Healer').find(e => spellName(e.id) === 'Heal')!
    const priest = casterEntries('Healer').find(e => spellName(e.id) === 'Priest')!
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 6, false)], '/editList/1')
    await addSpell(page, 'Healer', heal.id)
    await addSpell(page, 'Healer', priest.id)
    const withPriest = startingPoints(6, false)
    withPriest[priest.level - 1] -= priest.cost
    expect(points(await savedList(page, 1))).toEqual(withPriest)
    await removeSpell(page, 'Healer', 1, priest.id)
    const withoutPriest = startingPoints(6, false)
    withoutPriest[heal.level - 1] -= heal.cost
    const saved = await savedList(page, 1)
    expect(points(saved)).toEqual(withoutPriest)
    expect(saved.levels[heal.level - 1].spells.map((s: any) => s.id)).toEqual([heal.id])
  })

  test('the modify screen recalculates points when the level stays and Look The Part changes', async ({ page }) => {
    const a = cheap('Wizard', 1)
    const list = emptyCasterList(1, 'Wizard', 2, false)
    hold(list, a, 7)
    list.levels[0].points = 0
    list.levels[1].points = 3
    await seedAndOpen(page, [list], '/modifyList/1')
    await page.locator('#lookThePartCheckbox').check()
    await page.getByRole('button', { name: 'Update' }).click()
    const saved = await savedList(page, 1)
    expect(points(saved)).toEqual([0, 4])
    expect(saved.levels[0].spells).toEqual(list.levels[0].spells)
    await open(page, '/listDetails/1')
    expect(await mainText(page)).toContain('L2: 4,')
  })
})
