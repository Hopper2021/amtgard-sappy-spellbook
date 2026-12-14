import { parseFrequency, spellFrequency, usesContext } from './spellUses.ts'
import { repairSavedLists } from './savedLists.ts'
import v87 from '../e2e/fixtures/v8.7.json'
import v864 from '../e2e/fixtures/v8.6.4.json'
import migration from '../e2e/fixtures/v8.7-migration.json'

describe('parseFrequency', () => {
  const cases = [
    ['2/Life', { uses: 2, resetsOn: 'Life', charge: null, unlimited: false, unit: null, carry: null }],
    ['1/Refresh', { uses: 1, resetsOn: 'Refresh', charge: null, unlimited: false, unit: null, carry: null }],
    ['4/Refresh Charge x10', { uses: 4, resetsOn: 'Refresh', charge: 10, unlimited: false, unit: null, carry: null }],
    ['1/Life Charge x3', { uses: 1, resetsOn: 'Life', charge: 3, unlimited: false, unit: null, carry: null }],
    ['Charge x3', { uses: null, resetsOn: null, charge: 3, unlimited: false, unit: null, carry: null }],
    ['Unlimited', { uses: null, resetsOn: null, charge: null, unlimited: true, unit: null, carry: null }],
    ['1/Ball Unlimited', { uses: null, resetsOn: null, charge: null, unlimited: true, unit: 'Ball', carry: 1 }],
    ['2/Balls Unlimited', { uses: null, resetsOn: null, charge: null, unlimited: true, unit: 'Balls', carry: 2 }],
    ['1/Arrow Unlimited', { uses: null, resetsOn: null, charge: null, unlimited: true, unit: 'Arrow', carry: 1 }],
    ['1/ Unlimited', { uses: null, resetsOn: null, charge: null, unlimited: true, unit: null, carry: null }],
    ['1 Arrow/Life Charge x3', { uses: 1, resetsOn: 'Life', charge: 3, unlimited: false, unit: 'Arrow', carry: null }],
    ['', { uses: null, resetsOn: null, charge: null, unlimited: false, unit: null, carry: null }],
  ]
  for (const [text, expected] of cases) {
    test(`"${text}"`, () => {
      expect(parseFrequency(text)).toEqual(expected)
    })
  }
})

// Every spell id anywhere on a saved list, including martial pick-ones and archetypes.
function idsOn(list) {
  const ids = new Set()
  const walk = value => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (value && typeof value === 'object') {
      if (typeof value.id === 'number') ids.add(value.id)
      Object.values(value).forEach(walk)
    }
  }
  walk(list.levels)
  walk(list.lookThePartSpells)
  return [...ids]
}

describe('every frequency on the test lists can be counted', () => {
  const lists = [...v87, ...v864, ...migration].map(list => JSON.parse(JSON.stringify(list)))
  // The app repairs and moves saved lists to the current rules when it starts.
  localStorage.setItem('allSpellLists', JSON.stringify(lists))
  repairSavedLists()
  const repaired = JSON.parse(localStorage.getItem('allSpellLists'))

  test('the fixtures load', () => {
    expect(repaired.length).toBeGreaterThan(30)
  })

  test('each non-empty frequency gives uses, a charge or no limit', () => {
    const unreadable = []
    const seen = new Set()
    for (const list of repaired) {
      if (!list.version) continue
      const context = usesContext(list)
      for (const id of idsOn(list)) {
        const { frequency } = spellFrequency(context, id)
        if (!frequency || seen.has(frequency)) continue
        seen.add(frequency)
        const count = parseFrequency(frequency)
        if (count.uses === null && count.charge === null && !count.unlimited) unreadable.push(frequency)
      }
    }
    expect(seen.size).toBeGreaterThan(10)
    expect(unreadable).toEqual([])
  })
})
