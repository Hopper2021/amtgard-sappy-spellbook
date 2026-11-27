import { test, expect } from '@playwright/test'
import { ALL_SPELLS, CASTER_TABLES, frequencyText, RAW, spellName } from '../helpers/rules'

// The rules tables as data, with no browser involved. After a rulebook update
// every difference in these files has to trace back to a change in the rulebook.

test.describe('rules tables', () => {
  test('master ability list', () => {
    const lines = ALL_SPELLS.map(s => JSON.stringify(s, null, 1)).join('\n')
    expect(lines + '\n').toMatchSnapshot('all-spells.txt')
  })

  test('ability index (id, name, type, school, range)', () => {
    const lines = ALL_SPELLS.map(s => [s.id, s.name, s.type ?? '-', s.school ?? '-', s.range ?? '-'].join(' | '))
    expect(lines.join('\n') + '\n').toMatchSnapshot('ability-index.txt')
  })

  for (const [className, table] of Object.entries(CASTER_TABLES)) {
    test(`${className} spell list`, () => {
      const lines = table.levels.flatMap(level => [
        `Level ${level.level}`,
        ...level.spells.map(s => `  ${spellName(s.id)} (#${s.id}) | cost ${s.cost} | max ${s.max ?? '-'} | ${frequencyText(s.frequency)}${s.restricted ? ' | restricted' : ''}`),
      ])
      expect(lines.join('\n') + '\n').toMatchSnapshot(`caster-${className.toLowerCase()}.txt`)
    })
  }

  test('martial class tables, equipment and archetype tables', () => {
    const skip = new Set(['ALL_SPELLS', 'PATCH_NOTES', 'BARD_SPELLS', 'DRUID_SPELLS', 'HEALER_SPELLS', 'WIZARD_SPELLS', 'MARTIAL_CLASS_SPELL_LISTS', 'IS_APK'])
    const named = (value: any): any => {
      if (Array.isArray(value)) return value.map(named)
      if (value && typeof value === 'object') {
        const out: any = {}
        if (typeof value.id === 'number') out.name = spellName(value.id)
        for (const [k, v] of Object.entries(value)) out[k] = named(v)
        return out
      }
      return value
    }
    const keys = Object.keys(RAW).filter(k => !skip.has(k)).sort()
    for (const key of keys) {
      expect(JSON.stringify(named(RAW[key]), null, 1) + '\n').toMatchSnapshot(`table-${key.toLowerCase().replace(/_/g, '-')}.txt`)
    }
  })
})

test.describe('rules data integrity', () => {
  test('ability ids are unique', () => {
    const ids = ALL_SPELLS.map(s => s.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  })

  test('every id used by a class table exists in the master list', () => {
    const known = new Set(ALL_SPELLS.map(s => s.id))
    const missing: string[] = []
    const visit = (value: any, where: string) => {
      if (Array.isArray(value)) value.forEach((v, i) => visit(v, `${where}[${i}]`))
      else if (value && typeof value === 'object') {
        if (typeof value.id === 'number' && !known.has(value.id)) missing.push(`${where}: ${value.id}`)
        for (const [k, v] of Object.entries(value)) visit(v, `${where}.${k}`)
      }
    }
    for (const [key, value] of Object.entries(RAW)) if (!['ALL_SPELLS', 'PATCH_NOTES'].includes(key)) visit(value, key)
    expect(missing).toEqual([])
  })

  for (const [className, table] of Object.entries(CASTER_TABLES)) {
    test(`${className}: six levels, sane costs and limits, no ability listed twice`, () => {
      expect(table.levels.map(l => l.level)).toEqual([1, 2, 3, 4, 5, 6])
      const problems: string[] = []
      const seen = new Map<number, number>()
      for (const level of table.levels) {
        for (const s of level.spells) {
          const label = `L${level.level} ${spellName(s.id)}`
          if (!Number.isInteger(s.cost) || s.cost < 0 || s.cost > 6) problems.push(`${label}: cost ${s.cost}`)
          if (s.max !== null && (!Number.isInteger(s.max) || s.max < 1)) problems.push(`${label}: max ${s.max}`)
          if (seen.has(s.id)) problems.push(`${label}: also listed at level ${seen.get(s.id)}`)
          seen.set(s.id, level.level)
        }
      }
      expect(problems).toEqual([])
    })
  }
})
