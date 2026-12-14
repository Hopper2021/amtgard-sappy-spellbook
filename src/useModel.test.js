import { buildUseModel, incantationCue, strips } from './useModel.ts'
import { repairSavedLists } from './savedLists.ts'
import { countsFor, forgetListCounts, looksLikeAnOldGame, openUseList, saveCounts, setOpenUseList, USE_KEY } from './useCounts.ts'
import { clearListUseOptions, listHasOwnUseOptions, listUseOptions, readOptions, setDefaultUseOption, setListUseOption } from './options.ts'
import v87 from '../e2e/fixtures/v8.7.json'
import migration from '../e2e/fixtures/v8.7-migration.json'

function repaired(lists) {
  localStorage.setItem('allSpellLists', JSON.stringify(JSON.parse(JSON.stringify(lists))))
  repairSavedLists()
  return JSON.parse(localStorage.getItem('allSpellLists'))
}

const byName = (rows, name) => rows.find(row => row.name === name)

describe('use mode model', () => {
  const lists = repaired(v87)
  const list = name => lists.find(l => l.name === name)

  test('every list gives rows with at least one use, and no ability twice', () => {
    for (const l of [...lists, ...repaired(migration)]) {
      const model = buildUseModel(l)
      const rows = [...model.life, ...model.refresh]
      for (const row of rows) expect(row.full).toBeGreaterThan(0)
      const names = [...rows.map(r => r.name), ...model.chips.map(c => c.name)]
      expect(new Set(names).size).toBe(names.length)
    }
  })

  test('a caster list splits per Life and per Refresh, with Charge', () => {
    const model = buildUseModel(list('Wizard L6 LTP'))
    expect(model.martial).toBe(false)
    expect(byName(model.life, 'Banish')).toMatchObject({ full: 1, resetsOn: 'Life' })
    expect(byName(model.refresh, 'Dispel Magic')).toMatchObject({ full: 1, charge: 3, resetsOn: 'Refresh' })
    expect(model.chips.map(c => c.name)).toContain('Battlemage')
  })

  test('the same martial ability from several places is one row with the uses added', () => {
    // Scout L6 LTP has Heal from Look The Part and from two levels.
    const heal = byName(buildUseModel(list('Scout L6 LTP')).life, 'Heal')
    expect(heal).toMatchObject({ full: 3, charge: 5 })
    expect(heal.levels.length).toBe(3)
  })

  test('balls and arrows are chips with how many may be carried', () => {
    const druid = buildUseModel(list('Druid L3'))
    expect(druid.chips.find(c => c.name === 'Entangle')).toMatchObject({ kind: 'ball', carry: 4, colour: expect.any(String) })
    // Assassin L6 LTP takes Poison Arrow twice under two ids: one chip, 3 carried.
    const assassin = buildUseModel(list('Assassin L6 LTP'))
    expect(assassin.chips.filter(c => c.name === 'Poison Arrow')).toHaveLength(1)
    expect(assassin.chips.find(c => c.name === 'Poison Arrow')).toMatchObject({ kind: 'arrow', carry: 3 })
  })

  test('Sniper arrows are counted rows', () => {
    const archer = buildUseModel(list('Archer L6 LTP'))
    expect(byName(archer.life, 'Pinning Arrow')).toMatchObject({ full: 3, charge: 3 })
    expect(archer.chips.find(c => c.name === 'Momentum')).toMatchObject({ kind: 'unlimited' })
  })

  test('incantation cues and strips', () => {
    expect(incantationCue('"I enchant thee with this blessing" x3')).toEqual({ words: '"I enchant thee with this blessing"', repeat: 'x3', lines: 1 })
    expect(incantationCue('"The wicked flee when I pursue" immediately after dying')).toEqual({ words: '"The wicked flee when I pursue" immediately after dying', repeat: '', lines: 1 })
    expect(incantationCue('\n  "Sword Cut,\n  Let the white light\n  thee."')).toMatchObject({ words: 'Sword Cut,', repeat: '3 lines' })
    expect(incantationCue(null)).toBeNull()
    expect(strips('Three red strips')).toEqual([{ n: 3, colour: 'red' }])
    expect(strips('White strip and Red strip')).toEqual([{ n: 1, colour: 'white' }, { n: 1, colour: 'red' }])
    expect(strips('Red Magic Ball')).toBeNull()
  })
})

describe('use mode counts', () => {
  beforeEach(() => localStorage.clear())

  test('are kept per list and read back safely', () => {
    expect(countsFor(3)).toEqual({ used: {}, life: 1, changedAt: 0 })
    saveCounts(3, { used: { 31: 2 }, life: 2, changedAt: 5 })
    expect(countsFor(3)).toEqual({ used: { 31: 2 }, life: 2, changedAt: 5 })
    expect(countsFor(4)).toEqual({ used: {}, life: 1, changedAt: 0 })
    localStorage.setItem(USE_KEY, '{"lists":{"3":{"used":{"31":"x","32":-1,"33":1.7},"life":0}}}')
    expect(countsFor(3)).toEqual({ used: { 33: 1 }, life: 1, changedAt: 0 })
    localStorage.setItem(USE_KEY, 'not json')
    expect(countsFor(3)).toEqual({ used: {}, life: 1, changedAt: 0 })
  })

  test('remember the open list and forget a deleted one', () => {
    setOpenUseList(3)
    saveCounts(3, { used: { 31: 1 }, life: 1, changedAt: 1 })
    expect(openUseList()).toBe(3)
    forgetListCounts(3)
    expect(openUseList()).toBeNull()
    expect(countsFor(3)).toEqual({ used: {}, life: 1, changedAt: 0 })
  })

  test('ask about a new game only when something was used over 6 hours ago', () => {
    const now = 10 * 3600 * 1000
    expect(looksLikeAnOldGame({ used: { 1: 1 }, life: 1, changedAt: now - 7 * 3600 * 1000 }, now)).toBe(true)
    expect(looksLikeAnOldGame({ used: { 1: 1 }, life: 1, changedAt: now - 5 * 3600 * 1000 }, now)).toBe(false)
    expect(looksLikeAnOldGame({ used: {}, life: 1, changedAt: now - 7 * 3600 * 1000 }, now)).toBe(false)
    expect(looksLikeAnOldGame({ used: {}, life: 2, changedAt: now - 7 * 3600 * 1000 }, now)).toBe(true)
  })
})

describe('use mode options', () => {
  beforeEach(() => localStorage.clear())

  test('a list overrides single options and can go back to the defaults', () => {
    expect(listUseOptions(readOptions(), 7)).toEqual({ incantation: 'cue', facts: true, order: 'level', rules: true })
    setListUseOption(7, 'incantation', 'off')
    setDefaultUseOption('order', 'az')
    setDefaultUseOption('incantation', 'full')
    expect(listUseOptions(readOptions(), 7)).toEqual({ incantation: 'off', facts: true, order: 'az', rules: true })
    expect(listUseOptions(readOptions(), 8)).toEqual({ incantation: 'full', facts: true, order: 'az', rules: true })
    expect(listHasOwnUseOptions(readOptions(), 7)).toBe(true)
    clearListUseOptions(7)
    expect(listHasOwnUseOptions(readOptions(), 7)).toBe(false)
    expect(listUseOptions(readOptions(), 7).incantation).toBe('full')
  })

  test('bad saved values fall back to the defaults', () => {
    localStorage.setItem('swiftgardOptions', JSON.stringify({ general: { use: { incantation: 'loud', facts: 'yes', order: 'az' } }, lists: { 7: { use: { rules: 0 } } } }))
    expect(listUseOptions(readOptions(), 7)).toEqual({ incantation: 'cue', facts: true, order: 'az', rules: true })
  })
})
