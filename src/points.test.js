import { computePoints, remainingPoints, startingPoints } from './points'

const table = [
  { level: 1, spells: [{ id: 1, cost: 1 }, { id: 2, cost: 2 }] },
  { level: 2, spells: [{ id: 3, cost: 1 }, { id: 4, cost: 3 }] },
  { level: 3, spells: [{ id: 5, cost: 1 }] },
]
const list = (maxLevel, lookThePart, held) => ({
  class: 'Wizard',
  maxLevel,
  lookThePart,
  levels: Array.from({ length: maxLevel }, (_, i) => ({ level: i + 1, points: 99, spells: held[i + 1] || [] })),
})
const points = result => result.list.levels.map(level => level.points)

describe('startingPoints', () => {
  test('five per level', () => expect(startingPoints(3, false)).toEqual([5, 5, 5]))
  test('Look The Part adds one at the top level only', () => expect(startingPoints(3, true)).toEqual([5, 5, 6]))
})

describe('remainingPoints', () => {
  test('each level pays for its own spells', () => {
    expect(remainingPoints([5, 5], [2, 3])).toEqual({ remaining: [3, 2], shortfall: 0 })
  })
  test('what a level cannot pay is carried up', () => {
    expect(remainingPoints([5, 5, 5], [7, 0, 0])).toEqual({ remaining: [0, 3, 5], shortfall: 0 })
    expect(remainingPoints([5, 5, 5], [7, 5, 0])).toEqual({ remaining: [0, 0, 3], shortfall: 0 })
  })
  test('lower levels never pay for higher ones', () => {
    expect(remainingPoints([5, 5], [0, 6])).toEqual({ remaining: [5, 0], shortfall: 1 })
  })
  test('a list that costs too much reports by how much', () => {
    expect(remainingPoints([5, 5], [8, 4])).toEqual({ remaining: [0, 0], shortfall: 2 })
  })
})

describe('computePoints', () => {
  test('an empty list has its starting points whatever was stored', () => {
    expect(points(computePoints(list(3, true, {}), table))).toEqual([5, 5, 6])
  })

  test('cost is purchases times price, counted at the level of the spell', () => {
    const result = computePoints(list(2, false, { 1: [{ id: 1, purchased: 2 }, { id: 2, purchased: 1 }], 2: [{ id: 4, purchased: 1 }] }), table)
    expect(result.demand).toEqual([4, 3])
    expect(points(result)).toEqual([1, 2])
    expect(result.shortfall).toBe(0)
  })

  test('the result does not depend on stored points or on how the list was reached', () => {
    const held = { 1: [{ id: 1, purchased: 6 }], 2: [{ id: 3, purchased: 1 }] }
    const a = list(2, false, held)
    const b = list(2, false, held)
    b.levels[0].points = 4
    b.levels[1].points = 5
    expect(points(computePoints(a, table))).toEqual([0, 3])
    expect(points(computePoints(b, table))).toEqual([0, 3])
  })

  test('removing a level-1 spell frees the higher-level point it had pushed a purchase onto', () => {
    const before = computePoints(list(2, false, { 1: [{ id: 1, purchased: 5 }, { id: 2, purchased: 0 }, { id: 9, purchased: 0 }] }), table)
    expect(points(before)).toEqual([0, 5])
    const sixth = computePoints(list(2, false, { 1: [{ id: 1, purchased: 6 }] }), table)
    expect(points(sixth)).toEqual([0, 4])
    const oneRemoved = computePoints(list(2, false, { 1: [{ id: 1, purchased: 5 }] }), table)
    expect(points(oneRemoved)).toEqual([0, 5])
  })

  test('a price table with different prices reprices what is held', () => {
    const held = { 2: [{ id: 3, purchased: 2 }] }
    const doubled = table.map(level => ({ ...level, spells: level.spells.map(spell => (spell.id === 3 ? { ...spell, cost: 2 } : spell)) }))
    const free = table.map(level => ({ ...level, spells: level.spells.map(spell => (spell.id === 3 ? { ...spell, cost: 0 } : spell)) }))
    expect(points(computePoints(list(2, false, held), table))).toEqual([5, 3])
    expect(points(computePoints(list(2, false, held), doubled))).toEqual([5, 1])
    expect(points(computePoints(list(2, false, held), free))).toEqual([5, 5])
  })

  test('a list holding more than it can pay for is reported, not changed', () => {
    const over = list(2, false, { 2: [{ id: 3, purchased: 6 }] })
    const result = computePoints(over, table)
    expect(result.shortfall).toBe(1)
    expect(points(result)).toEqual([5, 0])
    expect(result.list.levels[1].spells).toEqual([{ id: 3, purchased: 6 }])
  })

  test('the input list is not modified', () => {
    const input = list(2, false, { 1: [{ id: 1, purchased: 1 }] })
    const copy = JSON.parse(JSON.stringify(input))
    computePoints(input, table)
    expect(input).toEqual(copy)
  })

  test('a level whose points are already right keeps its object', () => {
    const input = list(1, false, {})
    input.levels[0].points = 5
    expect(computePoints(input, table).list.levels[0]).toBe(input.levels[0])
  })
})
