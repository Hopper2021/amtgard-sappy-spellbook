import * as constants from './appConstants'

// Checks on the rules tables that need no browser. The screen-level tests
// are in /e2e and run with Playwright.

const { ALL_SPELLS, ALL_CLASSES, CASTER_CLASSES, MARTIAL_CLASSES, MARTIAL_CLASS_SPELL_LISTS, CURRENT_AMTGARD_VERSION, CURRENT_AMTGARD_VERSION_NAME, PATCH_NOTES } = constants
const casterTables = { Bard: constants.BARD_SPELLS, Druid: constants.DRUID_SPELLS, Healer: constants.HEALER_SPELLS, Wizard: constants.WIZARD_SPELLS }

test('ability ids are unique', () => {
  const ids = ALL_SPELLS.map(spell => spell.id)
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
})

test('every ability has a name and a type', () => {
  expect(ALL_SPELLS.filter(spell => !spell.name || !spell.type).map(spell => spell.id)).toEqual([])
})

test('every id used by a class table exists in the master list', () => {
  const known = new Set(ALL_SPELLS.map(spell => spell.id))
  const missing = []
  const visit = (value, where) => {
    if (Array.isArray(value)) value.forEach((item, index) => visit(item, `${where}[${index}]`))
    else if (value && typeof value === 'object') {
      if (typeof value.id === 'number' && !known.has(value.id)) missing.push(`${where}: ${value.id}`)
      Object.entries(value).forEach(([key, item]) => visit(item, `${where}.${key}`))
    }
  }
  Object.entries(constants).forEach(([key, value]) => {
    if (key !== 'ALL_SPELLS' && key !== 'PATCH_NOTES') visit(value, key)
  })
  expect(missing).toEqual([])
})

test('the class lists agree with each other', () => {
  expect([...CASTER_CLASSES, ...MARTIAL_CLASSES]).toEqual(ALL_CLASSES)
  expect(Object.keys(casterTables)).toEqual([...CASTER_CLASSES].sort())
  expect(Object.keys(MARTIAL_CLASS_SPELL_LISTS)).toEqual(MARTIAL_CLASSES)
})

test.each(Object.entries(casterTables))('%s has six levels with sane costs and limits', (className, table) => {
  expect(table.levels.map(level => level.level)).toEqual([1, 2, 3, 4, 5, 6])
  const problems = []
  table.levels.forEach(level =>
    level.spells.forEach(spell => {
      if (!Number.isInteger(spell.cost) || spell.cost < 0) problems.push(`level ${level.level} id ${spell.id}: cost ${spell.cost}`)
      if (spell.max !== null && (!Number.isInteger(spell.max) || spell.max < 1)) problems.push(`level ${level.level} id ${spell.id}: max ${spell.max}`)
    }),
  )
  expect(problems).toEqual([])
})

test.each(MARTIAL_CLASSES)('%s has six levels', className => {
  expect(MARTIAL_CLASS_SPELL_LISTS[className].levels.map(level => level.level)).toEqual([1, 2, 3, 4, 5, 6])
})

test('the version name starts with the version', () => {
  expect(CURRENT_AMTGARD_VERSION_NAME.startsWith(CURRENT_AMTGARD_VERSION)).toBe(true)
})

test('patch notes have a version, a title and details, with no version listed twice', () => {
  const versions = PATCH_NOTES.map(note => note.version)
  expect(versions.filter((version, index) => versions.indexOf(version) !== index)).toEqual([])
  expect(PATCH_NOTES.filter(note => !note.version || !note.title || !Array.isArray(note.details)).map(note => note.version)).toEqual([])
})
