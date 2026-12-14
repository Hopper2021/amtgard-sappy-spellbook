import { practiceDeck, shuffled } from './practice.ts'
import { repairSavedLists } from './savedLists.ts'
import v87 from '../e2e/fixtures/v8.7.json'

function repaired(lists) {
  localStorage.setItem('allSpellLists', JSON.stringify(JSON.parse(JSON.stringify(lists))))
  repairSavedLists()
  return JSON.parse(localStorage.getItem('allSpellLists'))
}

describe('incantation practice', () => {
  const lists = repaired(v87)
  const list = name => lists.find(l => l.name === name)

  test('a caster list gives a card per incantation, and the Charge card', () => {
    const deck = practiceDeck(list('Wizard L6 LTP'))
    const names = deck.map(card => card.name)
    expect(names).toContain('Banish')
    expect(names).toContain('Dispel Magic')
    expect(names[names.length - 1]).toBe('Charge')
    expect(new Set(names).size).toBe(names.length)
    const banish = deck.find(card => card.name === 'Banish')
    expect(banish.lines).toEqual(['"The spirits banish thee from this place" x3'])
    expect(banish.detail).toBe("Verbal, 20'")
    for (const card of deck) expect(card.lines.length).toBeGreaterThan(0)
  })

  test('every list gives cards, none for traits or abilities said by name only', () => {
    for (const l of lists) {
      const deck = practiceDeck(l)
      for (const card of deck) {
        expect(card.lines.join(' ').replace(/"/g, '').trim().toLowerCase()).not.toBe(card.name.toLowerCase())
        expect(card.name).not.toMatch(/^Equipment/)
      }
    }
    expect(practiceDeck(list('Empty Wizard'))).toEqual([])
  })

  test('shuffling keeps every card', () => {
    const items = [1, 2, 3, 4, 5, 6, 7]
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const out = shuffled(items, random)
    expect(out.slice().sort()).toEqual(items)
    expect(out).not.toEqual(items)
  })
})
