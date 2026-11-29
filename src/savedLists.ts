import { CASTER_CLASSES, CURRENT_AMTGARD_VERSION, MARTIAL_CLASSES, MARTIAL_CLASS_SPELL_LISTS } from './appConstants'
import { adjustedSpellsFor } from './casterRules.ts'
import { MIGRATED_VERSIONS, migrateList } from './migrateLists.ts'
import { computePoints } from './points.js'

/**
 * Runs once when the app starts, before anything is drawn.
 *
 * - Lists saved as V8.7 or V8.6.4 are brought up to the current rulebook by
 *   migrateList() (src/migrateLists.ts). That is the only step that removes
 *   spells, and it saves a warning naming each one with the list.
 * - Caster lists: each level's remaining points are worked out again from the
 *   spells the list holds. Versions up to 2.0.2 kept a running balance that
 *   could drift when spells were removed.
 * - Martial lists: a list that lost its Look The Part abilities when it was
 *   brought forward from V8.6.4 gets the class's Look The Part abilities back,
 *   with nothing chosen.
 * Lists saved before versions were tracked are left alone and open read-only.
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
  const repaired = lists.map(saved => {
    let list = saved
    if (list && MIGRATED_VERSIONS.includes(list.version)) {
      list = migrateList(normalizeOldList(list)).list
      changed = true
    }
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

/**
 * The defaults the home screen used to fill in when a V8.6.4 list was opened
 * (Home.tsx, up to phase 1). Start-up does it now, for V8.6.4 and V8.7 alike.
 */
function normalizeOldList(list: any) {
  return {
    ...list,
    id: typeof list.id === 'number' ? list.id : parseInt(list.id || '0'),
    name: list.name || 'My SpellBook',
    class: list.class || 'Bard',
    maxLevel: list.maxLevel || 1,
    lookThePart: list.lookThePart || false,
    levels: Array.isArray(list.levels) ? list.levels : [],
  }
}
