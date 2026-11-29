import { ALL_SPELLS, CURRENT_AMTGARD_VERSION, HEALER_SPELLS, DRUID_SPELLS, MARTIAL_CLASS_SPELL_LISTS } from './appConstants'
import { migrateList } from './migrateLists.ts'
import { repairSavedLists } from './savedLists.ts'
import v87 from '../e2e/fixtures/v8.7.json'
import v864 from '../e2e/fixtures/v8.6.4.json'

// The V8.7 to V8.08 migration. The hand-built lists below each hit one rule;
// the real lists saved by the V8.7 and V8.6.4 builds (e2e/fixtures) check that
// nothing else changes.

const id = name => ALL_SPELLS.find(spell => spell.name === name).id
const casterList = (className, held, { maxLevel = 6, lookThePart = false } = {}) => ({
  id: 1,
  version: 'V8.7',
  name: 'Test',
  class: className,
  maxLevel,
  lookThePart,
  levels: Array.from({ length: maxLevel }, (_, index) => ({
    level: index + 1,
    points: 5,
    spells: held.filter(h => h.level === index + 1).map(h => ({ id: h.id, purchased: h.purchased, experienced: 0 })),
  })),
})
const heldAt = (list, spellId) => list.levels.flatMap(level => level.spells.filter(spell => spell.id === spellId).map(spell => ({ level: level.level, purchased: spell.purchased })))

test('Ward Self is removed, a count above a new limit is cut, and the points are refunded', () => {
  const list = casterList('Wizard', [
    { level: 4, id: id('Icy Blast'), purchased: 6 },
    { level: 5, id: 170, purchased: 2 }, // Ward Self
  ])
  const { list: migrated, warnings } = migrateList(list)
  expect(warnings).toEqual([
    'Icy Blast (4th level): 2 of 6 removed. V8.08 allows at most 4.',
    'Ward Self (5th level): V8.08 removed it from the Wizard list.',
  ])
  expect(migrated.migrationWarnings).toEqual(warnings)
  expect(migrated.version).toBe(CURRENT_AMTGARD_VERSION)
  expect(heldAt(migrated, id('Icy Blast'))).toEqual([{ level: 4, purchased: 4 }])
  expect(heldAt(migrated, 170)).toEqual([])
  expect(migrated.levels.map(level => level.points)).toEqual([5, 5, 5, 1, 5, 5])
})

test('a Warlock loses Verbals and Magic Balls outside Death and Flame and keeps the rest', () => {
  const list = casterList('Wizard', [
    { level: 1, id: id('Force Bolt'), purchased: 3 },
    { level: 3, id: id('Lightning Bolt'), purchased: 1 },
    { level: 6, id: id('Warlock'), purchased: 1 },
  ])
  const { list: migrated, warnings } = migrateList(list)
  expect(warnings).toEqual(['Force Bolt (1st level): Warlock no longer allows Magic Balls outside the Death and Flame Schools.'])
  expect(heldAt(migrated, id('Force Bolt'))).toEqual([])
  expect(heldAt(migrated, id('Lightning Bolt'))).toEqual([{ level: 3, purchased: 1 }])
  expect(heldAt(migrated, id('Warlock'))).toEqual([{ level: 6, purchased: 1 }])
})

/** A 6th-level spell of the class that costs 1 and can be bought four times, outside the Protection School. */
const filler = table => table.levels[5].spells.find(spell => spell.cost === 1 && (spell.max === null || spell.max >= 4) && ALL_SPELLS.find(s => s.id === spell.id).school !== 'Protection' && ALL_SPELLS.find(s => s.id === spell.id).type !== 'Archetype').id

test.each([
  ['Healer', 'Necromancer', HEALER_SPELLS],
  ['Druid', 'Avatar of Nature', DRUID_SPELLS],
])('%s: %s now costs 2, so a full 6th level loses it and a 6th level with room keeps it', (className, archetype, table) => {
  const full = casterList(className, [{ level: 6, id: filler(table), purchased: 4 }, { level: 6, id: id(archetype), purchased: 1 }])
  const one = migrateList(full)
  expect(one.warnings).toEqual([`${archetype} (6th level): it now costs 2 points, and this list could not pay for it.`])
  expect(heldAt(one.list, id(archetype))).toEqual([])
  expect(one.list.levels[5].points).toBe(1)

  const room = casterList(className, [{ level: 6, id: filler(table), purchased: 3 }, { level: 6, id: id(archetype), purchased: 1 }])
  const two = migrateList(room)
  expect(two.warnings).toEqual([])
  expect(two.list.migrationWarnings).toBeUndefined()
  expect(heldAt(two.list, id(archetype))).toEqual([{ level: 6, purchased: 1 }])
  expect(two.list.levels[5].points).toBe(0)
})

test('a list that was already over its points keeps everything that still fits the rules', () => {
  // Six 1-point spells on a 5-point 6th level, with no archetype involved.
  const list = casterList('Healer', [{ level: 6, id: filler(HEALER_SPELLS), purchased: 6 }])
  const { list: migrated, warnings } = migrateList(list)
  expect(warnings).toEqual([])
  expect(heldAt(migrated, filler(HEALER_SPELLS))).toEqual([{ level: 6, purchased: 6 }])
})

const chosenIds = list => {
  const out = []
  const visit = (value, where) => {
    if (Array.isArray(value)) value.forEach(v => visit(v, where))
    else if (value && typeof value === 'object') {
      if (value.chosen === true) out.push(`${where}:${value.id === 111 ? 203 : value.id}`)
      for (const [key, child] of Object.entries(value)) if (key !== 'chosen') visit(child, where)
    }
  }
  for (const level of list.levels || []) visit(level.spells, `L${level.level}`)
  visit(list.lookThePartSpells || [], 'LTP')
  return out.sort()
}

describe.each([['V8.7', v87], ['V8.6.4', v864]])('every list the %s build saved', (label, fixtures) => {
  test.each(fixtures.map(list => [list.name, list]))('%s becomes a V8.08 list with nothing added', (name, list) => {
    const { list: migrated, warnings } = migrateList(list)
    expect(migrated.version).toBe(CURRENT_AMTGARD_VERSION)
    expect({ id: migrated.id, name: migrated.name, class: migrated.class, maxLevel: migrated.maxLevel, lookThePart: migrated.lookThePart })
      .toEqual({ id: list.id, name: list.name, class: list.class, maxLevel: list.maxLevel, lookThePart: list.lookThePart })
    if (migrated.levels[0] && 'points' in migrated.levels[0]) {
      // Caster: every spell held now was held before, never more of it.
      for (const level of migrated.levels) {
        for (const spell of level.spells) {
          const before = heldAt(list, spell.id).find(h => h.level === level.level)
          expect(before).toBeDefined()
          expect(spell.purchased).toBeLessThanOrEqual(before.purchased)
        }
      }
      // Each warning names a spell the old list held.
      for (const warning of warnings) expect(list.levels.some(level => level.spells.some(spell => warning.startsWith(ALL_SPELLS.find(s => s.id === spell.id).name + ' (')))).toBe(true)
    } else {
      // Martial: rebuilt from the V8.08 table with the same choices.
      expect(warnings).toEqual([])
      expect(chosenIds(migrated)).toEqual(chosenIds(list))
      expect(migrated.levels.map(level => level.level)).toEqual(MARTIAL_CLASS_SPELL_LISTS[list.class].levels.map(level => level.level).filter(level => level <= list.maxLevel))
    }
  })
})

test('a Juggernaut keeps the archetype and loses Harden, Ancestral Armor and True Grit', () => {
  const warrior = v87.find(list => list.class === 'Warrior' && list.maxLevel === 6)
  const juggernaut = id('Juggernaut')
  expect(warrior.levels[5].spells[0].optionalPickOne.find(e => e.id === juggernaut).chosen).toBe(true)
  const { list } = migrateList(warrior)
  const base = list.levels.flatMap(level => level.spells.flatMap(group => group.base || []))
  const restricted = base.filter(e => e.restricted).map(e => ALL_SPELLS.find(s => s.id === e.id).name).sort()
  expect(restricted).toEqual(['Ancestral Armor', 'Harden', 'True Grit'])
  expect(list.levels[4].spells[0].base[0].frequency).toEqual({ amount: 1, per: 'Life', charge: 'Charge x3' })
})

test('start-up migrates old lists, leaves unversioned ones alone, and saves the warnings', () => {
  const unversioned = { id: 9, name: 'Old', class: 'Bard', maxLevel: 1, spells: [] }
  const wizard = casterList('Wizard', [{ level: 5, id: 170, purchased: 1 }])
  localStorage.setItem('allSpellLists', JSON.stringify([unversioned, wizard, v864[0]]))
  repairSavedLists()
  const [a, b, c] = JSON.parse(localStorage.getItem('allSpellLists'))
  expect(a).toEqual(unversioned)
  expect(b.version).toBe(CURRENT_AMTGARD_VERSION)
  expect(b.migrationWarnings).toEqual(['Ward Self (5th level): V8.08 removed it from the Wizard list.'])
  expect(c.version).toBe(CURRENT_AMTGARD_VERSION)
  localStorage.clear()
})
