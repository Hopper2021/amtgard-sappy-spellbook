import { test, expect } from '@playwright/test'
import {
  addButton,
  addExperienced,
  addSpell,
  expandAllLevels,
  longPress,
  mainText,
  open,
  readEdit,
  removeSpell,
  savedList,
  seedAndOpen,
  setMode,
  toastText,
  trackErrors,
} from '../helpers/app'
import { emptyCasterList } from '../helpers/model'
import { knownBug } from '../helpers/known-bugs'
import { casterEntries, casterSpellId, EXPERIENCED_ID, frequencyText, spellById, spellName, TableEntry } from '../helpers/rules'

const isPlain = (e: TableEntry) => !['Archetype'].includes(spellById(e.id).type) && e.id !== EXPERIENCED_ID && !spellName(e.id).startsWith('Equipment:')

/** A cost-1 spell with no purchase limit at the given level. */
const cheap = (className: string, level: number) => {
  const entry = casterEntries(className).find(e => e.level === level && e.cost === 1 && e.max == null && isPlain(e))
  if (!entry) throw new Error(`no cost-1 unlimited spell for ${className} level ${level}`)
  return entry
}

const points = async (page: any) => (await readEdit(page)).levels.map(l => l.points)

test.describe('buying and removing spells', () => {
  test('a purchase costs points at its own level and shows on the list', async ({ page }) => {
    const errors = trackErrors(page)
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 3, false)], '/editList/1')
    const spell = cheap('Wizard', 1)
    await addSpell(page, 'Wizard', spell.id, 2)

    const view = await readEdit(page)
    expect(view.heading).toBe('Add Wizard Spells')
    expect(view.levels.map(l => [l.points, l.available])).toEqual([[3, 13], [5, 10], [5, 5]])
    expect(view.levels[0].spells[spell.index]).toMatchObject({ name: spellName(spell.id), purchased: 2, cost: 1 })
    expect((await savedList(page, 1)).levels[0].spells).toMatchObject([{ id: spell.id, purchased: 2 }])

    await open(page, '/listDetails/1')
    const text = await mainText(page)
    expect(text).toContain(`2x ${spellName(spell.id)}`)
    expect(text).toContain('L1: 3,L2: 5,L3: 5,')
    expect(errors).toEqual([])
  })

  test('when a level runs out, the next purchase is paid from the level above', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 3, false)], '/editList/1')
    await addSpell(page, 'Healer', cheap('Healer', 1).id, 7)
    expect(await points(page)).toEqual([0, 3, 5])
  })

  test('a spell that cannot be paid for is refused with a message', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 1, false)], '/editList/1')
    const spell = cheap('Bard', 1)
    await addSpell(page, 'Bard', spell.id, 6)
    expect(await toastText(page)).toContain('You cannot afford this spell at this level.')
    expect(await points(page)).toEqual([0])
    expect((await savedList(page, 1)).levels[0].spells).toMatchObject([{ id: spell.id, purchased: 5 }])
  })

  test('points of a lower level cannot pay for a higher level spell', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Druid', 2, false)], '/editList/1')
    await addSpell(page, 'Druid', cheap('Druid', 2).id, 6)
    expect(await toastText(page)).toContain('You cannot afford this spell at this level.')
    expect(await points(page)).toEqual([5, 0])
  })

  test('a spell at its purchase limit is refused with a message', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 6, false)], '/editList/1')
    const limited = casterEntries('Wizard').find(e => e.max === 1 && e.cost <= 2 && isPlain(e))!
    await addSpell(page, 'Wizard', limited.id, 2)
    expect(await toastText(page)).toContain('Maximum spell purchase amount reached.')
    expect((await savedList(page, 1)).levels[limited.level - 1].spells).toMatchObject([{ id: limited.id, purchased: 1 }])
  })

  test('the limit message does not repeat an earlier "cannot afford" message', async ({ page }) => {
    knownBug('BUG-005')
    // A level-1 list of a class that has a cost-1 spell limited to one purchase.
    const className = ['Bard', 'Healer', 'Druid', 'Wizard'].find(c => casterEntries(c, 1).some(e => e.max === 1 && e.cost === 1 && isPlain(e)))!
    const limited = casterEntries(className, 1).find(e => e.max === 1 && e.cost === 1 && isPlain(e))!
    await seedAndOpen(page, [emptyCasterList(1, className, 1, false)], '/editList/1')
    await addSpell(page, className, limited.id, 1)
    await addSpell(page, className, cheap(className, 1).id, 5)
    expect(await toastText(page)).toContain('You cannot afford this spell at this level.')
    await expect(page.locator('.toast.show')).toHaveCount(0, { timeout: 8000 })
    await addSpell(page, className, limited.id, 1)
    expect(await toastText(page)).toBe('Maximum spell purchase amount reached.')
  })

  test('removing a spell gives its points back', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 2, false)], '/editList/1')
    const spell = cheap('Bard', 2)
    await addSpell(page, 'Bard', spell.id, 3)
    expect(await points(page)).toEqual([5, 2])
    await removeSpell(page, 'Bard', 1, spell.id)
    const view = await readEdit(page)
    expect(view.heading).toBe('Remove Bard Spells')
    expect(view.levels.map(l => l.points)).toEqual([5, 3])
    expect(view.levels[1].spells).toEqual([{ name: spellName(spell.id), purchased: 2, cost: 1, restricted: false }])
    await removeSpell(page, 'Bard', 1, spell.id, 2)
    expect(await points(page)).toEqual([5, 5])
    expect((await savedList(page, 1)).levels.every((l: any) => l.spells.length === 0)).toBe(true)
  })

  test('Add and Remove buttons each select their own mode', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 1, false)], '/editList/1')
    const heading = page.locator('h6').first()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(heading).toHaveText('Remove Bard Spells')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(heading).toHaveText('Add Bard Spells')
  })

  test('pressing the mode that is already active keeps that mode', async ({ page }) => {
    knownBug('BUG-006')
    await seedAndOpen(page, [emptyCasterList(1, 'Bard', 1, false)], '/editList/1')
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.locator('h6').first()).toHaveText('Add Bard Spells')
  })

  test('edits are saved as they happen and survive a reload', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 2, true)], '/editList/1')
    await addSpell(page, 'Healer', cheap('Healer', 1).id, 2)
    await addSpell(page, 'Healer', cheap('Healer', 2).id, 1)
    const before = await savedList(page, 1)
    await page.reload()
    expect(await points(page)).toEqual([3, 5])
    expect(await savedList(page, 1)).toEqual(before)
  })

  test('Done Editing returns to the list details', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 2, false)], '/listDetails/1')
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/#\/editList\/1$/)
    await addSpell(page, 'Wizard', cheap('Wizard', 1).id)
    await page.getByRole('button', { name: 'Done Editing' }).click()
    await expect(page).toHaveURL(/#\/listDetails\/1$/)
    expect(await mainText(page)).toContain(`1x ${spellName(cheap('Wizard', 1).id)}`)
  })
})

test.describe('spell details pop-up', () => {
  test('a long press shows the spell text and does not buy the spell', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 1, false)], '/editList/1')
    const entry = casterEntries('Wizard', 1).find(e => spellById(e.id).type === 'Verbal' && spellById(e.id).effect)!
    const spell = spellById(entry.id)
    await expandAllLevels(page)
    await longPress(page, addButton(page, 'Wizard', entry.id))
    const modal = page.locator('.modal.show')
    await expect(modal).toContainText(spell.name)
    await expect(modal).toContainText(`${spell.type}, ${spell.school}`)
    await expect(modal).toContainText(`Base Frequency for Wizard: ${frequencyText(entry.frequency)}`)
    await expect(modal).toContainText(`Effect: ${spell.effect.split('\n')[0]}`)
    expect((await savedList(page, 1)).levels[0].spells).toEqual([])
    await modal.getByRole('button', { name: 'Close' }).click()
    await expect(page.locator('.modal.show')).toHaveCount(0)
    expect((await savedList(page, 1)).levels[0].spells).toEqual([])
  })

  test('a short tap still buys the spell', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 1, false)], '/editList/1')
    await addSpell(page, 'Wizard', cheap('Wizard', 1).id)
    await expect(page.locator('.modal.show')).toHaveCount(0)
    expect((await savedList(page, 1)).levels[0].spells).toHaveLength(1)
  })
})

test.describe('archetypes on the edit screen', () => {
  test('a restricted spell is greyed out and tapping it names the archetype', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 6, false)], '/editList/1')
    await addSpell(page, 'Wizard', casterSpellId('Wizard', 'Battlemage'))
    const view = await readEdit(page)
    const restricted = view.levels.flatMap(l => l.spells.filter(s => s.restricted).map(s => s.name))
    expect(restricted.length).toBeGreaterThan(0)
    const ball = casterEntries('Wizard').find(e => spellById(e.id).type === 'Magic Ball')!
    expect(restricted).toContain(spellName(ball.id))
    const before = await savedList(page, 1)
    await addSpell(page, 'Wizard', ball.id)
    expect((await toastText(page)).replace(/\s+/g, '')).toContain('UnabletoaddspellduetoBattlemagelimitations.')
    expect(await savedList(page, 1)).toEqual(before)
  })

  test('taking an archetype removes spells it forbids and refunds them', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 6, false)], '/editList/1')
    const ball = casterEntries('Wizard').find(e => spellById(e.id).type === 'Magic Ball' && e.level === 1)!
    const verbal = casterEntries('Wizard').find(e => spellById(e.id).type === 'Verbal' && e.level === 1 && e.cost === 1)!
    await addSpell(page, 'Wizard', ball.id, 2)
    await addSpell(page, 'Wizard', verbal.id, 1)
    expect(await points(page)).toEqual([5 - 2 * ball.cost - 1, 5, 5, 5, 5, 5])
    await addSpell(page, 'Wizard', casterSpellId('Wizard', 'Battlemage'))
    const saved = await savedList(page, 1)
    expect(saved.levels[0].spells.map((s: any) => s.id)).toEqual([verbal.id])
    expect(saved.levels.map((l: any) => l.points)).toEqual([4, 5, 5, 5, 5, 5 - casterEntries('Wizard').find(e => spellName(e.id) === 'Battlemage')!.cost])
  })

  test('Priest makes Heal free', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 6, false)], '/editList/1')
    const heal = casterEntries('Healer').find(e => spellName(e.id) === 'Heal')!
    const priest = casterEntries('Healer').find(e => spellName(e.id) === 'Priest')!
    await addSpell(page, 'Healer', priest.id)
    await addSpell(page, 'Healer', heal.id)
    const view = await readEdit(page)
    expect(view.levels[heal.level - 1].spells[heal.index]).toMatchObject({ name: 'Heal', purchased: 1, cost: 0 })
    const expected = [5, 5, 5, 5, 5, 5]
    expected[priest.level - 1] -= priest.cost
    expect(view.levels.map(l => l.points)).toEqual(expected)
  })

  test('Heal bought before Priest is refunded when Priest is taken', async ({ page }) => {
    knownBug('BUG-007')
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 6, false)], '/editList/1')
    const heal = casterEntries('Healer').find(e => spellName(e.id) === 'Heal')!
    const priest = casterEntries('Healer').find(e => spellName(e.id) === 'Priest')!
    await addSpell(page, 'Healer', heal.id)
    await addSpell(page, 'Healer', priest.id)
    const expected = [5, 5, 5, 5, 5, 5]
    expected[priest.level - 1] -= priest.cost
    expect(await points(page)).toEqual(expected)
  })

  test('removing Priest charges for a Heal that was taken for free', async ({ page }) => {
    knownBug('BUG-007')
    await seedAndOpen(page, [emptyCasterList(1, 'Healer', 6, false)], '/editList/1')
    const heal = casterEntries('Healer').find(e => spellName(e.id) === 'Heal')!
    const priest = casterEntries('Healer').find(e => spellName(e.id) === 'Priest')!
    await addSpell(page, 'Healer', priest.id)
    await addSpell(page, 'Healer', heal.id)
    await removeSpell(page, 'Healer', 1, priest.id)
    const saved = await savedList(page, 1)
    const healKept = saved.levels[heal.level - 1].spells.some((s: any) => s.id === heal.id)
    // Either Heal is dropped with Priest, or it stays and is paid for. It must not stay for free.
    const expected = [5, 5, 5, 5, 5, 5]
    if (healKept) expected[heal.level - 1] -= heal.cost
    expect(saved.levels.map((l: any) => l.points)).toEqual(expected)
  })
})

test.describe('Experienced', () => {
  test('with nothing eligible, Experienced is refused with a message', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 2, false)], '/editList/1')
    await addSpell(page, 'Wizard', EXPERIENCED_ID)
    expect(await toastText(page)).toContain('No valid spells to apply Experienced to.')
    await expect(page.locator('.modal.show')).toHaveCount(0)
    expect((await savedList(page, 1)).levels[0].spells).toEqual([])
  })

  test('Experienced is applied to a chosen verbal, costs its points and shows on the details page', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 2, false)], '/editList/1')
    const verbal = casterEntries('Wizard', 1).find(e => spellById(e.id).type === 'Verbal' && e.frequency && !e.frequency.charge)!
    const experienced = casterEntries('Wizard').find(e => e.id === EXPERIENCED_ID)!
    await addSpell(page, 'Wizard', verbal.id)
    await addExperienced(page, 'Wizard', spellName(verbal.id))
    const saved = await savedList(page, 1)
    expect(saved.levels[0].spells).toMatchObject([
      { id: verbal.id, purchased: 1, experienced: 1 },
      { id: EXPERIENCED_ID, purchased: 1 },
    ])
    expect(saved.levels[0].points).toBe(5 - verbal.cost - experienced.cost)
    await open(page, '/listDetails/1')
    expect(await mainText(page)).toContain(`1x ${spellName(verbal.id)}(Exp)`)
  })

  test('removing Experienced clears the mark and refunds it', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Wizard', 2, false)], '/editList/1')
    const verbal = casterEntries('Wizard', 1).find(e => spellById(e.id).type === 'Verbal' && e.frequency && !e.frequency.charge)!
    await addSpell(page, 'Wizard', verbal.id)
    await addExperienced(page, 'Wizard', spellName(verbal.id))
    await removeSpell(page, 'Wizard', 1, EXPERIENCED_ID)
    const saved = await savedList(page, 1)
    expect(saved.levels[0].spells).toMatchObject([{ id: verbal.id, purchased: 1, experienced: 0 }])
    expect(saved.levels.map((l: any) => l.points)).toEqual([4, 5])
  })
})

test.describe('list details screen', () => {
  test('the four checkboxes add type and school, incantation, materials and range', async ({ page }) => {
    const entry = casterEntries('Wizard').find(e => {
      const s = spellById(e.id)
      return s.type === 'Magic Ball' && s.materials && s.incantation
    })!
    const ranged = casterEntries('Wizard').find(e => spellById(e.id).type === 'Verbal' && spellById(e.id).range === "20'")!
    const list = emptyCasterList(1, 'Wizard', 6, false)
    list.levels[entry.level - 1].spells.push({ id: entry.id, purchased: 1, rolledDown: { [entry.level]: entry.cost }, experienced: 0 })
    list.levels[ranged.level - 1].spells.push({ id: ranged.id, purchased: 1, rolledDown: { [ranged.level]: ranged.cost }, experienced: 0 })
    await seedAndOpen(page, [list], '/listDetails/1')
    const ball = spellById(entry.id)

    let text = await mainText(page)
    expect(text).toContain(`1x ${ball.name}`)
    expect(text).not.toContain(ball.incantation.split('\n')[0])
    expect(text).not.toContain(`( ${ball.type} )`)

    await page.getByLabel('show type/school').check()
    expect(await mainText(page)).toContain(`( ${ball.type} )( ${ball.school} )`)
    await page.getByLabel('show incantation').check()
    expect(await mainText(page)).toContain(ball.incantation.split('\n')[0].replace(/^>>/, ''))
    await page.getByLabel('show strips/materials').check()
    expect(await mainText(page)).toContain(`( ${ball.materials} )`)
    await page.getByLabel('show range').check()
    expect(await mainText(page)).toContain(`(20')`)
  })

  test('Edit opens the caster editor', async ({ page }) => {
    await seedAndOpen(page, [emptyCasterList(1, 'Druid', 1, false)], '/listDetails/1')
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/#\/editList\/1$/)
    await expect(page.locator('h6').first()).toHaveText('Add Druid Spells')
    await setMode(page, 'Remove')
    await expect(page.locator('h6').first()).toHaveText('Remove Druid Spells')
  })
})
