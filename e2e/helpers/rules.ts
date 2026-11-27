// Rules tables straight from the app source. Tests iterate these tables, so a
// rulebook update changes what is exercised without edits here, and the golden
// snapshots record what changed.
import * as constants from '../../src/appConstants.js'

const c = constants as any

export const ALL_SPELLS: any[] = c.ALL_SPELLS
export const ALL_CLASSES: string[] = c.ALL_CLASSES
export const CASTER_CLASSES: string[] = c.CASTER_CLASSES
export const MARTIAL_CLASSES: string[] = c.MARTIAL_CLASSES
export const MARTIAL_CLASS_SPELL_LISTS: Record<string, any> = c.MARTIAL_CLASS_SPELL_LISTS
export const CURRENT_AMTGARD_VERSION: string = c.CURRENT_AMTGARD_VERSION
export const CURRENT_AMTGARD_VERSION_NAME: string = c.CURRENT_AMTGARD_VERSION_NAME
export const PATCH_NOTES: any[] = c.PATCH_NOTES
export const RAW: Record<string, any> = c

export const CASTER_TABLES: Record<string, { levels: { level: number; spells: any[] }[] }> = {
  Bard: c.BARD_SPELLS,
  Druid: c.DRUID_SPELLS,
  Healer: c.HEALER_SPELLS,
  Wizard: c.WIZARD_SPELLS,
}

const byId = new Map<number, any>(ALL_SPELLS.map(s => [s.id, s]))

export const spellById = (id: number) => byId.get(id)
export const spellName = (id: number): string => byId.get(id)?.name ?? `#${id}`
export const EXPERIENCED_ID: number = ALL_SPELLS.find(s => s.name === 'Experienced')?.id

/** Archetypes of each caster class, read from the class tables. */
export const CASTER_ARCHETYPES: Record<string, string[]> = Object.fromEntries(
  Object.entries(CASTER_TABLES).map(([className, table]) => [
    className,
    table.levels.flatMap(l => l.spells.filter(s => byId.get(s.id)?.type === 'Archetype').map(s => byId.get(s.id).name as string)).sort(),
  ]),
)

export type TableEntry = { id: number; level: number; index: number; cost: number; max: number | null; frequency: any }

/** Every purchasable entry of a caster class up to maxLevel, with its position on the edit page. */
export function casterEntries(className: string, maxLevel = 6): TableEntry[] {
  return CASTER_TABLES[className].levels
    .filter(l => l.level <= maxLevel)
    .flatMap(l => l.spells.map((s, index) => ({ id: s.id, level: l.level, index, cost: s.cost, max: s.max, frequency: s.frequency })))
}

export function casterEntry(className: string, spellId: number): TableEntry {
  const entry = casterEntries(className).find(e => e.id === spellId)
  if (!entry) throw new Error(`${spellName(spellId)} (${spellId}) is not on the ${className} list`)
  return entry
}

/** Id of a spell on a class list, looked up by name. Names repeat across classes, so the class matters. */
export function casterSpellId(className: string, name: string): number {
  const entry = casterEntries(className).find(e => spellName(e.id) === name)
  if (!entry) throw new Error(`${name} is not on the ${className} list`)
  return entry.id
}

export function frequencyText(f: any): string {
  if (!f) return '-'
  if (typeof f === 'string') return f
  const amount = f.amount == null ? '' : String(f.amount)
  const per = f.per == null ? '' : String(f.per)
  const charge = f.charge == null ? '' : String(f.charge)
  return `${amount}/${per}${charge ? ' ' + charge : ''}`
}
