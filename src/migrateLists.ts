import { ALL_SPELLS, CASTER_CLASSES, CURRENT_AMTGARD_VERSION, MARTIAL_CLASSES, MARTIAL_CLASS_SPELL_LISTS } from './appConstants'
import { adjustedSpellsFor, isWarlockForbidden } from './casterRules.ts'
import { updateRestrictedSpells } from './martialRules.ts'
import { computePoints } from './points.js'

/**
 * Brings a list saved as V8.7 (or V8.6.4, which has the same shape) up to the
 * V8.08 rulebook. Garnet's rule: spells that no longer fit are removed and
 * refunded, with a warning that names each one. The warnings are saved with
 * the list as `migrationWarnings` and shown on its page until dismissed.
 *
 * Caster lists:
 *   - a spell V8.08 removed from the class list (Ward Self) is removed
 *   - a count above a new limit (Icy Blast and Shatter 4, Healer Blessing
 *     Against Harm and Blessed Aura 2) is cut down to the limit
 *   - with Warlock, Verbals and Magic Balls outside Death and Flame are removed
 *   - an archetype whose price went up (Necromancer, Avatar of Nature) is
 *     removed when the higher price leaves the list unable to pay for it
 *   - points are then worked out again, which is the refund
 * Martial lists are rebuilt from the V8.08 class table, keeping every choice
 * the player made, and the archetype restrictions are applied again.
 * A list that was already over its points before V8.08 stays over; the editor's
 * banner covers that case, as in phase 1.
 */

export const MIGRATED_VERSIONS = ['V8.7', 'V8.6.4']

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th']
const spellById = new Map(ALL_SPELLS.map(spell => [spell.id, spell]))
const nameOf = (id: number) => spellById.get(id)?.name ?? `#${id}`
const at = (level: number) => ORDINAL[level] ? `${ORDINAL[level]} level` : `level ${level}`

/** V8.08 raised these archetypes from 1 point to 2. */
const PRICE_RISES: { className: string, id: number, oldCost: number }[] = [
  { className: 'Healer', id: 104, oldCost: 1 }, // Necromancer
  { className: 'Druid', id: 19, oldCost: 1 }, // Avatar of Nature
]

/** Martial entries that got an id of their own in V8.08: Poison (Self) for Anti-Paladin and Assassin. */
const MARTIAL_ID_MAP: Record<number, number> = { 111: 203 }

const WARLOCK_ID = ALL_SPELLS.find(spell => spell.name === 'Warlock')?.id

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value))

export function migrateList(list: any): { list: any, warnings: string[] } {
  if (CASTER_CLASSES.includes(list.class)) return migrateCaster(list)
  if (MARTIAL_CLASSES.includes(list.class)) return migrateMartial(list)
  return { list: { ...list, version: CURRENT_AMTGARD_VERSION }, warnings: [] }
}

const holds = (list: any, id: number) => list.levels.some(level => (level.spells || []).some(spell => spell.id === id && (spell.purchased || 0) > 0))

function migrateCaster(saved: any) {
  const warnings: string[] = []
  const list = { ...copy(saved), version: CURRENT_AMTGARD_VERSION }
  list.levels = Array.isArray(list.levels) ? list.levels : []
  const tableEntry = (table: any[], id: number) => {
    for (const level of table) {
      const entry = level.spells.find(spell => spell.id === id)
      if (entry) return entry
    }
    return null
  }

  // Removed from the class list, or held above the new limit.
  let table = adjustedSpellsFor(list.class, list) || []
  for (const level of list.levels) {
    const kept: any[] = []
    for (const spell of level.spells || []) {
      const entry = tableEntry(table, spell.id)
      const held = spell.purchased || 0
      if (!entry) {
        warnings.push(`${nameOf(spell.id)} (${at(level.level)}): V8.08 removed it from the ${list.class} list.`)
        continue
      }
      if (entry.max !== null && entry.max !== undefined && held > entry.max) {
        warnings.push(`${nameOf(spell.id)} (${at(level.level)}): ${held - entry.max} of ${held} removed. V8.08 allows at most ${entry.max}.`)
        kept.push({ ...spell, purchased: entry.max })
        continue
      }
      kept.push(spell)
    }
    level.spells = kept
  }

  // Warlock now covers Magic Balls, and every School but Death and Flame.
  if (list.class === 'Wizard' && WARLOCK_ID !== undefined && holds(list, WARLOCK_ID)) {
    for (const level of list.levels) {
      level.spells = level.spells.filter(spell => {
        const ability = spellById.get(spell.id)
        if (!ability || !isWarlockForbidden(ability)) return true
        const kind = ability.type === 'Magic Ball' ? 'Magic Balls' : 'Verbals'
        warnings.push(`${ability.name} (${at(level.level)}): Warlock no longer allows ${kind} outside the Death and Flame Schools.`)
        return false
      })
    }
  }

  // An archetype that now costs more than the list can pay.
  for (const rise of PRICE_RISES.filter(r => r.className === list.class)) {
    if (!holds(list, rise.id)) continue
    table = adjustedSpellsFor(list.class, list) || []
    const now = computePoints(list, table).shortfall
    const before = computePoints(list, table.map(level => ({
      ...level,
      spells: level.spells.map(spell => (spell.id === rise.id ? { ...spell, cost: rise.oldCost } : spell)),
    }))).shortfall
    if (now <= before) continue
    const entry = tableEntry(table, rise.id)
    for (const level of list.levels) {
      if (!level.spells.some(spell => spell.id === rise.id)) continue
      level.spells = level.spells.filter(spell => spell.id !== rise.id)
      warnings.push(`${nameOf(rise.id)} (${at(level.level)}): it now costs ${entry?.cost} points, and this list could not pay for it.`)
    }
  }

  // The refund: every level's points worked out again.
  const result = computePoints(list, adjustedSpellsFor(list.class, list) || []).list
  return { list: withWarnings(result, warnings), warnings }
}

const CHOICE_GROUPS = ['optionalPickOne', 'pickOne', 'pickOneOfTwo', 'pickTwoOfThree']

function migrateMartial(saved: any) {
  const warnings: string[] = []
  const table = MARTIAL_CLASS_SPELL_LISTS[saved.class]
  const mapId = (id: number) => MARTIAL_ID_MAP[id] ?? id
  const fresh = copy(table)
  const maxLevel = Number(saved.maxLevel) || 1
  const levels = fresh.levels.filter(level => level.level <= maxLevel)

  // Every choice the player made, found again in the V8.08 table.
  for (const level of Array.isArray(saved.levels) ? saved.levels : []) {
    const target = levels.find(l => l.level === level.level)
    for (const group of level.spells || []) {
      for (const key of CHOICE_GROUPS) {
        for (const entry of group[key] || []) {
          const parent = target?.spells.map(g => (g[key] || []).find(e => e.id === mapId(entry.id))).find(Boolean)
          if (entry.chosen === true) {
            if (parent) parent.chosen = true
            else warnings.push(`${nameOf(mapId(entry.id))} (${at(level.level)}): V8.08 removed it from the ${saved.class} list.`)
          }
          for (const sub of entry.pickOne || []) {
            if (sub.chosen !== true) continue
            const child = parent?.pickOne?.find(s => s.id === mapId(sub.id))
            if (child) child.chosen = true
            else warnings.push(`${nameOf(mapId(sub.id))} (${at(level.level)}): V8.08 removed it from the ${saved.class} list.`)
          }
        }
      }
    }
  }

  const lookThePartSpells = copy(table.lookThePartSpells || [])
  for (const entry of Array.isArray(saved.lookThePartSpells) ? saved.lookThePartSpells : []) {
    if (entry.chosen !== true) continue
    const match = lookThePartSpells.find(e => e.id === mapId(entry.id))
    if (match) match.chosen = true
    else warnings.push(`${nameOf(mapId(entry.id))} (Look The Part): V8.08 removed it from the ${saved.class} list.`)
  }

  const rebuilt = updateRestrictedSpells({
    id: saved.id,
    version: CURRENT_AMTGARD_VERSION,
    name: saved.name,
    class: saved.class,
    maxLevel: saved.maxLevel,
    lookThePart: saved.lookThePart,
    levels,
    lookThePartSpells,
  })
  return { list: withWarnings(rebuilt, warnings), warnings }
}

function withWarnings(list: any, warnings: string[]) {
  if (!warnings.length) {
    const { migrationWarnings, ...rest } = list
    return rest
  }
  return { ...list, migrationWarnings: warnings }
}
