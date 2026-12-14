import {
  ALL_SPELLS,
  SILVER_TONGUE_SWIFT,
  INFERNAL_SPELLS,
  CORRUPTOR_SPELLS,
  SNIPER_SPELLS,
  ARTIFICER_SPELLS,
  SPY_SPELLS,
  RAIDER_SPELLS,
  BERSERKER_SPELLS,
  MEDIUM_SPELLS,
  MYSTIC_SPELLS,
  GUARDIAN_SPELLS,
  INQUISITOR_SPELLS,
  HUNTER_SPELLS,
  APEX_SPELLS,
  MARAUDER_SPELLS,
  JUGGERNAUT_SPELLS,
  SNIPER_LOOKTHEPART_SPELL,
  ROGUE_SPELLS,
  RAIDER_LOOKTHEPART_SPELL,
  ARTIFICER_LOOKTHEPART_SPELL,
} from './appConstants'
import { SavedSpellList, UseCount, isArchetypeChosen, parseFrequency, spellFrequency, usesContext } from './spellUses.ts'

// What use mode shows for a saved list: the abilities that are counted (per
// Life or per Refresh), and the chips for everything else (magic balls,
// unlimited abilities, traits, archetypes). It takes the same abilities, with
// the same frequency text, as the list screen (src/components/SpellListDetails.tsx).

export const MARTIAL_CLASSES = ['Anti-Paladin', 'Archer', 'Assassin', 'Barbarian', 'Monk', 'Paladin', 'Scout', 'Warrior']

export const SUBCLASS_SPELLS: Record<string, any> = {
  Infernal: INFERNAL_SPELLS,
  Corruptor: CORRUPTOR_SPELLS,
  Sniper: SNIPER_SPELLS,
  Artificer: ARTIFICER_SPELLS,
  Rogue: ROGUE_SPELLS,
  Spy: SPY_SPELLS,
  Raider: RAIDER_SPELLS,
  Berserker: BERSERKER_SPELLS,
  Medium: MEDIUM_SPELLS,
  Mystic: MYSTIC_SPELLS,
  Guardian: GUARDIAN_SPELLS,
  Inquisitor: INQUISITOR_SPELLS,
  Hunter: HUNTER_SPELLS,
  Apex: APEX_SPELLS,
  Marauder: MARAUDER_SPELLS,
  Juggernaut: JUGGERNAUT_SPELLS,
  'Silver Tongue': SILVER_TONGUE_SWIFT,
}

/** The frequency text the list screen shows for an archetype's own abilities. */
export function subclassFrequency(spell: any): string {
  return `${spell?.frequency?.amount || 1}/${spell?.frequency?.per || ''}${spell?.frequency?.charge ? ` ${spell.frequency.charge}` : ''}`
}

const spellInfo = (id: number): any => ALL_SPELLS.find((spell: any) => spell.id === id)

/** One ability as it appears on the list, before duplicates are merged. */
type Taken = {
  id: number
  frequency: string
  range: string
  level: number | 'Look The Part'
  tags: string[]
  experienced: boolean
}

export type UseRow = {
  id: number
  name: string
  type: string
  school: string | null
  range: string
  materials: string | null
  incantation: string | null
  /** The frequency text, as the list shows it (the first one, when merged). */
  frequency: string
  count: UseCount
  /** Uses in all, with martial duplicates added together. */
  full: number
  resetsOn: 'Life' | 'Refresh'
  charge: number | null
  tags: string[]
  levels: (number | 'Look The Part')[]
  experienced: boolean
}

export type UseChip = {
  id: number
  name: string
  /** ball and arrow are carried (carry says how many), unlimited has no limit, always is a trait or a choice. */
  kind: 'ball' | 'arrow' | 'unlimited' | 'always' | 'charge'
  frequency: string
  count: UseCount
  /** How many balls or arrows may be carried. */
  carry: number | null
  /** The colour of a magic ball, from its materials ("Red Magic Ball"). */
  colour: string | null
  /** A choice that goes with the chip, such as the spell Experienced was put on. */
  detail: string | null
  tags: string[]
  levels: (number | 'Look The Part')[]
}

export type UseModel = {
  list: SavedSpellList
  martial: boolean
  life: UseRow[]
  refresh: UseRow[]
  chips: UseChip[]
}

/** The martial flags the list screen shows after an ability: (ex), (m), ( T ), Ambulant, Swift. */
function martialTags(spell: any): string[] {
  if (!spell) return []
  const tags: string[] = []
  if (spell.extraordinary) tags.push('ex')
  if (spell.swift) tags.push('Swift')
  if (spell.magical) tags.push('m')
  if (spell.trait) tags.push('T')
  if (spell.ambulant) tags.push('Ambulant')
  return tags
}

/** Every ability the list screen shows as taken, in the order it shows them. */
export function takenAbilities(list: SavedSpellList): Taken[] {
  const context = usesContext(list)
  const martial = MARTIAL_CLASSES.includes(list.class)
  const taken: Taken[] = []
  const tableEntry = (id: number) => findInClassTable(context.spellsByClass, id)

  const add = (id: number, level: Taken['level'], frequency?: string, range?: string, tags?: string[], experienced = false) => {
    const uses = spellFrequency(context, id)
    taken.push({
      id,
      level,
      frequency: frequency ?? uses.frequency,
      range: range ?? uses.range,
      tags: tags ?? (martial ? martialTags(tableEntry(id)) : []),
      experienced,
    })
  }
  const addSubclass = (sub: any, chosenName: string, level: Taken['level']) => {
    if (!sub || typeof sub !== 'object') return
    if (Array.isArray(sub)) return sub.forEach(item => addSubclass(item, chosenName, level))
    if (Array.isArray(sub.levels)) {
      return sub.levels.flatMap((l: any) => (Array.isArray(l.spells) ? l.spells : [])).forEach((s: any) => addSubclass(s, chosenName, level))
    }
    if (!('id' in sub)) return
    const entry = (SUBCLASS_SPELLS[chosenName] || []).find((s: any) => s.id === sub.id)
    taken.push({
      id: sub.id,
      level,
      frequency: subclassFrequency(entry),
      range: entry?.range ?? spellInfo(sub.id)?.range ?? '',
      tags: martialTags(entry),
      experienced: false,
    })
  }

  const levelSpells = (index: number) => list.levels[index]?.spells
  const holdPersonAt4 = levelSpells(3)?.[0]?.pickOne?.some((s: any) => s.id === 79 && s.chosen === true)
  const pinningArrowAt4 = levelSpells(3)?.[0]?.pickOne?.some((s: any) => s.id === 109 && s.chosen === true)
  const nestedHoldPersonAt6 = levelSpells(5)?.[0]?.optionalPickOne?.some(
    (opt: any) => Array.isArray(opt.pickOne) && opt.pickOne.some((s: any) => s.id === 79 && s.chosen === true),
  )
  const nestedPinningArrowAt6 = levelSpells(5)?.[0]?.optionalPickOne?.some(
    (opt: any) => Array.isArray(opt.pickOne) && opt.pickOne.some((s: any) => s.id === 109 && s.chosen === true),
  )
  const isHunter = isArchetypeChosen(list, 80)
  const isArtificer = isArchetypeChosen(list, 10)

  // The same choices as renderSpellArray in SpellListDetails.
  const fromArray = (spells: any[] | undefined, level: number, indicator?: string) => {
    if (!Array.isArray(spells) || spells.length === 0) return
    const isOptional = indicator === 'optionalPickOne'
    const isPickOne = indicator === 'pickOne' || indicator === 'pickOneOfTwo'
    const isPickTwoOfThree = indicator === 'pickTwoOfThree'

    if (isOptional || isPickOne) {
      const chosen = spells.find(spell => spell.chosen)
      if (!chosen || chosen.restricted) return
      const chosenName = spellInfo(chosen.id)?.name || ''
      if (isPickOne && chosenName === 'Hold Person' && holdPersonAt4 && nestedHoldPersonAt6) return
      if (isPickOne && chosenName === 'Pinning Arrow' && pinningArrowAt4 && nestedPinningArrowAt6) return
      const shownRange = spellInfo(chosen.id)?.range || ''
      const entry = tableEntry(chosen.id)
      const subEntry = (SUBCLASS_SPELLS[chosenName] || []).find?.((s: any) => s.id === chosen.id)
      const tags = martial ? martialTags(entry).filter(t => t === 'm' || t === 'ex') : []
      if (!tags.includes('ex') && subEntry?.extraordinary) tags.push('ex')
      add(chosen.id, level, undefined, shownRange, tags)

      const subclassSpells = SUBCLASS_SPELLS[chosenName] || []
      if (subclassSpells && subclassSpells.length > 0) {
        if (Array.isArray(chosen.pickOne)) {
          const nestedChosen = chosen.pickOne.find((s: any) => s.chosen)
          if (isHunter && nestedChosen && nestedChosen.id === 79 && nestedHoldPersonAt6 && !holdPersonAt4) return
          if (isHunter && nestedChosen && nestedChosen.id === 109 && nestedPinningArrowAt6 && !pinningArrowAt4) return
          if (nestedChosen) addSubclass(nestedChosen, chosenName, level)
        } else {
          addSubclass(subclassSpells, chosenName, level)
        }
      }
      return
    }

    let shown = spells
    if (isPickTwoOfThree) {
      const chosen = spells.filter(spell => spell.chosen)
      if (chosen.length === 0) return
      shown = chosen
    }
    for (const spell of shown) {
      if (spell.restricted) continue
      if (isArtificer && isPickTwoOfThree && !spell.chosen) continue
      add(spell.id, level, undefined, undefined, undefined, spell.experienced === 1 || spell.experienced === 2)
      if (spellInfo(spell.id)?.name === 'Silver Tongue') addSubclass(SUBCLASS_SPELLS['Silver Tongue'], 'Silver Tongue', level)
    }
  }

  // Look the part, as renderLookThePart shows it.
  if (martial && list.lookThePart) {
    const lookThePart =
      (isArchetypeChosen(list, 139) && SNIPER_LOOKTHEPART_SPELL) ||
      (isArchetypeChosen(list, 117) && RAIDER_LOOKTHEPART_SPELL) ||
      (isArtificer && ARTIFICER_LOOKTHEPART_SPELL) ||
      list.lookThePartSpells ||
      []
    if (Array.isArray(lookThePart) && lookThePart.length > 0) {
      const chosen = lookThePart.find((spell: any) => spell.chosen) || (lookThePart.length === 1 ? lookThePart[0] : null)
      if (chosen) add(chosen.id, 'Look The Part')
    }
  }

  list.levels.forEach(level => {
    if (!martial) return fromArray(level.spells, level.level)
    for (const group of level.spells) {
      fromArray(group.base, level.level, 'base')
      fromArray(group.pickOne, level.level, 'pickOne')
      fromArray(group.pickTwoOfThree, level.level, 'pickTwoOfThree')
      fromArray(group.optionalPickOne, level.level, 'optionalPickOne')
    }
  })
  return taken
}

function findInClassTable(spellsByClass: any, id: number): any {
  if (!spellsByClass || !Array.isArray(spellsByClass.levels)) return undefined
  for (const level of spellsByClass.levels) {
    if (!Array.isArray(level.spells)) continue
    for (const group of level.spells) {
      const all = [...(group.base ?? []), ...(group.optionalPickOne ?? []), ...(group.pickOneOfTwo ?? []), ...(group.pickOne ?? []), ...(group.pickTwoOfThree ?? [])]
      const found = all.find((s: any) => s.id === id)
      if (found) return found
    }
  }
  return undefined
}

const ballColour = (materials: string | null | undefined) => {
  const match = /^(\w+) Magic Ball/i.exec(materials || '')
  return match ? match[1].toLowerCase() : null
}

/** The rows and chips use mode shows for a list. */
export function buildUseModel(list: SavedSpellList): UseModel {
  const martial = MARTIAL_CLASSES.includes(list.class)
  // Keyed by spell id, or by name on a martial list, where the same ability can
  // come from several places under more than one id.
  const rows = new Map<string, UseRow>()
  const chips = new Map<string, UseChip>()
  const order: string[] = []

  for (const item of takenAbilities(list)) {
    const info = spellInfo(item.id) || {}
    const key = martial && info.name ? `name:${info.name}` : `id:${item.id}`
    const count = parseFrequency(item.frequency)
    const counted = count.uses !== null && count.resetsOn !== null
    const existing = rows.get(key)
    if (counted && existing && existing.resetsOn === count.resetsOn) {
      // The same martial ability from several levels is one row with the uses added.
      // A caster spell is listed once, with its purchases already in the count.
      if (martial) {
        existing.full += count.uses!
        existing.levels.push(item.level)
      }
      continue
    }
    if (counted && !existing) {
      rows.set(key, {
        id: item.id,
        name: info.name || `#${item.id}`,
        type: info.type || '',
        school: info.school || null,
        range: item.range || '',
        materials: info.materials || null,
        incantation: info.incantation || null,
        frequency: item.frequency,
        count,
        full: count.uses!,
        resetsOn: count.resetsOn!,
        charge: count.charge,
        tags: item.tags,
        levels: [item.level],
        experienced: item.experienced,
      })
      order.push(key)
      continue
    }
    if (counted || rows.has(key)) continue
    const chip = chips.get(key)
    if (chip) {
      if (martial && count.carry) chip.carry = (chip.carry || 0) + count.carry
      chip.levels.push(item.level)
      continue
    }
    const kind: UseChip['kind'] = count.carry
      ? /ball/i.test(count.unit || '') ? 'ball' : 'arrow'
      : count.unlimited ? 'unlimited' : count.charge ? 'charge' : 'always'
    chips.set(key, {
      id: item.id,
      name: info.name || `#${item.id}`,
      kind,
      frequency: item.frequency,
      count,
      carry: count.carry,
      colour: ballColour(info.materials),
      detail: null,
      tags: item.tags,
      levels: [item.level],
    })
  }

  // Experienced names the spell it was put on.
  const experienced = [...chips.values()].find(chip => chip.id === 56)
  if (experienced) {
    const names = [...rows.values()].filter(row => row.experienced).map(row => row.name)
    if (names.length) experienced.detail = names.join(', ')
  }

  const ordered = order.map(key => rows.get(key)!)
  const chipOrder: UseChip['kind'][] = ['ball', 'arrow', 'unlimited', 'charge', 'always']
  return {
    list,
    martial,
    life: ordered.filter(row => row.resetsOn === 'Life'),
    refresh: ordered.filter(row => row.resetsOn === 'Refresh'),
    chips: [...chips.values()].sort((a, b) => chipOrder.indexOf(a.kind) - chipOrder.indexOf(b.kind)),
  }
}

/** The Charge incantation, said the number of times the Charge count gives. */
export const CHARGE_INCANTATION = [
  'Out of battle I pause to rest,',
  'I take some time to catch my breath.',
  'Return to me my fleeting power',
  'To aid me in my darkest hour.',
]

/** An incantation as lines, without the list screen's ">>" indent marks or stray spaces. */
export function incantationLines(text: string | null | undefined): string[] {
  return (text || '')
    .split('\n')
    .map(line => line.trim().replace(/^>>\s*/, ''))
    .filter(Boolean)
}

/** The first words of an incantation and its repeat count, for the third line of a row. */
export function incantationCue(text: string | null | undefined): { words: string; repeat: string; lines: number } | null {
  const lines = incantationLines(text)
  if (lines.length === 0) return null
  if (lines.length > 1) return { words: lines[0].replace(/^"/, ''), repeat: `${lines.length} lines`, lines: lines.length }
  const match = /^"(.*?)"\s*(?:x(\d+))?\s*(.*)$/.exec(lines[0])
  if (!match) return { words: lines[0], repeat: '', lines: 1 }
  const after = match[3] ? ` ${match[3]}` : ''
  return { words: `"${match[1]}"${after}`, repeat: match[2] ? `x${match[2]}` : '', lines: 1 }
}

/** True when the incantation is only the ability's name, such as "Adrenaline". */
export function saysOnlyItsName(text: string | null | undefined, name: string): boolean {
  const lines = incantationLines(text)
  return lines.length === 1 && lines[0].replace(/"/g, '').trim().toLowerCase() === name.toLowerCase()
}

export type Strip = { n: number; colour: string }

/** "Three red strips" or "Red strip and white strip" as counted colours, or null. */
export function strips(materials: string | null | undefined): Strip[] | null {
  if (!materials || !/strip/i.test(materials)) return null
  const count: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 }
  const out: Strip[] = []
  for (const part of materials.toLowerCase().split(' and ')) {
    const match = /^(?:(two|three|four|five) )?(\w+) strips?$/.exec(part.trim())
    if (!match) return null
    out.push({ n: match[1] ? count[match[1]] : 1, colour: match[2] })
  }
  return out
}

/** Colours for strip and ball swatches. Every swatch has a dark outline, so white shows. */
export const SWATCH: Record<string, string> = {
  blue: '#1c7ed6',
  brown: '#8d5524',
  purple: '#7b2cbf',
  white: '#ffffff',
  yellow: '#f5c400',
  red: '#d62828',
  gray: '#868e96',
  green: '#2b8a3e',
  black: '#000000',
}
