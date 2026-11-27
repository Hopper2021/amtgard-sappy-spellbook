// Spell points for Magic Users.
//
// Rulebook: "Magic Users may purchase five magic points from each level.
// Unused points from higher levels can be rolled down to lower levels."
// Look The Part adds one point at the list's highest level.
//
// Nothing here keeps a running balance. The remaining points of every level
// are worked out from what the list holds, so the order in which spells were
// added and removed cannot change the result.

/** Points each level starts with. */
export function startingPoints(maxLevel, lookThePart) {
  return Array.from({ length: maxLevel }, (_, index) => (lookThePart && index + 1 === maxLevel ? 6 : 5))
}

/**
 * Remaining points per level for the given cost of spells held at each level.
 * Each level pays for its own spells first. What it cannot pay is carried up to
 * the next level, because higher levels may pay for lower ones and never the
 * other way round. `shortfall` is what even the top level could not pay.
 */
export function remainingPoints(start, demand) {
  const remaining = []
  let carry = 0
  for (let index = 0; index < start.length; index++) {
    const need = (demand[index] || 0) + carry
    const paid = Math.min(start[index], need)
    remaining.push(start[index] - paid)
    carry = need - paid
  }
  return { remaining, shortfall: carry }
}

/**
 * Works out a caster list's points from the spells it holds.
 * `priceTable` is the class table with archetype prices applied:
 * [{ level, spells: [{ id, cost }] }].
 * Returns the list with every level's `points` set, how many points the list
 * is over (0 for a legal list), and the cost held at each level.
 */
export function computePoints(list, priceTable) {
  const levels = Array.isArray(list.levels) ? list.levels : []
  const costOf = new Map()
  const levelOf = new Map()
  for (const tableLevel of priceTable || []) {
    for (const spell of tableLevel.spells) {
      costOf.set(spell.id, typeof spell.cost === 'number' ? spell.cost : 0)
      levelOf.set(spell.id, tableLevel.level)
    }
  }

  const start = levels.map(level => (list.lookThePart && level.level === list.maxLevel ? 6 : 5))
  const demand = levels.map(() => 0)
  levels.forEach((level, index) => {
    for (const spell of level.spells || []) {
      const spellLevel = levelOf.has(spell.id) ? levelOf.get(spell.id) : level.level
      const at = levels.findIndex(candidate => candidate.level === spellLevel)
      demand[at >= 0 ? at : index] += (spell.purchased || 0) * (costOf.get(spell.id) || 0)
    }
  })

  const { remaining, shortfall } = remainingPoints(start, demand)
  return {
    list: { ...list, levels: levels.map((level, index) => (level.points === remaining[index] ? level : { ...level, points: remaining[index] })) },
    shortfall,
    demand,
  }
}
