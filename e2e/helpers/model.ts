// Reference model for caster spell points. It does not copy the app's code.
//
// Rule being modelled: each level grants 5 points (6 at the list's top level
// with Look The Part). Points of a level may buy spells of that level or any
// lower level. A list is legal when every spell can be paid for that way.
//
// The remaining points shown for each level should not depend on the order in
// which spells were added and removed. The model pays for each level's spells
// with that level's own points first and carries any shortfall up to the next
// level. That leaves the higher levels, whose points can buy the most, as full
// as possible.

// Only the version tag of a new list comes from the app, so a seeded list is
// a current one and the start-up migration leaves it alone.
import { CURRENT_AMTGARD_VERSION } from './rules'

export type SavedSpell = { id: number; purchased: number; rolledDown?: Record<string, number>; experienced?: number }
export type SavedLevel = { level: number; points: number; spells: SavedSpell[] }
export type SavedList = {
  id: number
  version?: string
  name: string
  class: string
  maxLevel: number
  lookThePart: boolean
  lookThePartSpells?: any[]
  levels: any[]
}

export function startingPoints(maxLevel: number, lookThePart: boolean): number[] {
  return Array.from({ length: maxLevel }, (_, i) => (lookThePart && i + 1 === maxLevel ? 6 : 5))
}

/** demand[i] is the total cost of the purchased spells of level i + 1. */
export function canonicalRemaining(start: number[], demand: number[]): { remaining: number[]; feasible: boolean; shortfall: number } {
  const remaining: number[] = []
  let carry = 0
  for (let i = 0; i < start.length; i++) {
    const need = (demand[i] || 0) + carry
    const paid = Math.min(start[i], need)
    remaining.push(start[i] - paid)
    carry = need - paid
  }
  return { remaining, feasible: carry === 0, shortfall: carry }
}

export function emptyCasterList(id: number, className: string, maxLevel: number, lookThePart: boolean, name?: string, version: string | null = CURRENT_AMTGARD_VERSION): SavedList {
  const list: SavedList = {
    id,
    version: version ?? undefined,
    name: name ?? `${className} L${maxLevel}${lookThePart ? ' LTP' : ''}`,
    class: className,
    maxLevel,
    lookThePart,
    lookThePartSpells: [],
    levels: startingPoints(maxLevel, lookThePart).map((points, i) => ({ level: i + 1, points, spells: [] })),
  }
  if (version === null) delete list.version // a list saved before versions were tracked
  return list
}

/** Small seeded generator so every random sequence can be replayed from its seed. */
export function rng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(items: T[]): T => items[Math.floor(next() * items.length)],
    chance: (p: number) => next() < p,
  }
}
