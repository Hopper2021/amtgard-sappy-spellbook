import { CASTER_CLASSES, CURRENT_AMTGARD_VERSION, MARTIAL_CLASSES, MARTIAL_CLASS_SPELL_LISTS } from './appConstants'
import { adjustedSpellsFor } from './casterRules.ts'
import { computePoints } from './points.js'

/**
 * Runs once when the app starts and repairs what older versions saved wrongly.
 * It never adds or removes a spell or a choice.
 *
 * - Caster lists: each level's remaining points are worked out again from the
 *   spells the list holds. Versions up to 2.0.2 kept a running balance that
 *   could drift when spells were removed.
 * - Martial lists: a list that lost its Look The Part abilities when it was
 *   brought forward from V8.6.4 gets the class's Look The Part abilities back,
 *   with nothing chosen.
 */
export function repairSavedLists() {
  let lists
  try {
    lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
  } catch {
    return
  }
  if (!Array.isArray(lists)) return

  let changed = false
  const repaired = lists.map(list => {
    if (!list || list.version !== CURRENT_AMTGARD_VERSION || !Array.isArray(list.levels)) return list
    if (CASTER_CLASSES.includes(list.class)) {
      const fixed = computePoints(list, adjustedSpellsFor(list.class, list) || []).list
      if (JSON.stringify(fixed) === JSON.stringify(list)) return list
      changed = true
      return fixed
    }
    if (MARTIAL_CLASSES.includes(list.class) && !Array.isArray(list.lookThePartSpells)) {
      changed = true
      const fromTable = MARTIAL_CLASS_SPELL_LISTS[list.class]?.lookThePartSpells || []
      return { ...list, lookThePartSpells: JSON.parse(JSON.stringify(fromTable)) }
    }
    return list
  })
  if (changed) localStorage.setItem('allSpellLists', JSON.stringify(repaired))
}
