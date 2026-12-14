import {
  ALL_SPELLS,
  BARD_SPELLS,
  HEALER_SPELLS,
  DRUID_SPELLS,
  WIZARD_SPELLS,
  ANTIPALADIN_LIST,
  ARCHER_LIST,
  ASSASSIN_LIST,
  BARBARIAN_LIST,
  MONK_LIST,
  PALADIN_LIST,
  SCOUT_LIST,
  WARRIOR_LIST,
} from './appConstants'
import { isWarlockDoubled } from './casterRules.ts'

// How often a spell or ability on a saved list can be used, and from where.
// The list screen shows the text (frequency, "2/Life Charge x3"); use mode
// counts with the numbers parsed from that same text, so the two never differ.

export type SavedSpellList = {
  id: number
  name: string
  class: string
  maxLevel: number
  lookThePart: boolean
  lookThePartSpells?: any[]
  levels: { level: number; points: number; spells: any[] }[]
  [key: string]: any
}

export const isSpellTaken = (spellList: SavedSpellList, spellId: number): boolean =>
  spellList.levels.some(level => level.spells.some(spell => spell.id === spellId))

export const isArchetypeChosen = (spellList: SavedSpellList, archetypeId: number): boolean =>
  spellList.levels.some(level =>
    level.spells.some(
      baseObj => baseObj.optionalPickOne && baseObj.optionalPickOne.some(spell => spell.id === archetypeId && spell.chosen === true),
    ),
  )

export function classSpells(className: string | undefined): any {
  return (
    (className === 'Bard' && BARD_SPELLS) ||
    (className === 'Healer' && HEALER_SPELLS) ||
    (className === 'Wizard' && WIZARD_SPELLS) ||
    (className === 'Druid' && DRUID_SPELLS) ||
    (className === 'Anti-Paladin' && ANTIPALADIN_LIST) ||
    (className === 'Archer' && ARCHER_LIST) ||
    (className === 'Assassin' && ASSASSIN_LIST) ||
    (className === 'Barbarian' && BARBARIAN_LIST) ||
    (className === 'Monk' && MONK_LIST) ||
    (className === 'Paladin' && PALADIN_LIST) ||
    (className === 'Scout' && SCOUT_LIST) ||
    (className === 'Warrior' && WARRIOR_LIST) ||
    []
  )
}

/** What a list's frequencies depend on, worked out once per list. */
export type UsesContext = ReturnType<typeof usesContext>

export function usesContext(spellList: SavedSpellList) {
  return {
    spellList,
    spellsByClass: classSpells(spellList?.class),
    // Caster archetypes are spells bought on the list.
    isWarder: isSpellTaken(spellList, 171),
    isNecromancer: isSpellTaken(spellList, 104),
    isWarlock: isSpellTaken(spellList, 172),
    isSummoner: isSpellTaken(spellList, 155),
    isDervish: isSpellTaken(spellList, 40),
    isLegend: isSpellTaken(spellList, 91),
    hasExtension: isSpellTaken(spellList, 58),
    isPriest: isSpellTaken(spellList, 114),
    isBattleMage: isSpellTaken(spellList, 18),
    isEvoker: isSpellTaken(spellList, 54),
    isAvatarOfNature: isSpellTaken(spellList, 19),
    // Martial archetypes are chosen from an optional pick-one.
    isInfernal: isArchetypeChosen(spellList, 85),
    isCorruptor: isArchetypeChosen(spellList, 36),
    isArtificer: isArchetypeChosen(spellList, 10),
    isSpy: isArchetypeChosen(spellList, 150),
    isMedium: isArchetypeChosen(spellList, 97),
    isMarauder: isArchetypeChosen(spellList, 178),
    isSniper: isArchetypeChosen(spellList, 139),
  }
}

export type SpellFrequency = { frequency: string; range: string; per: string }

/**
 * The frequency text and range the list screen shows for one spell, with the
 * list's archetypes applied. Moved here unchanged from SpellListDetails.
 */
export function spellFrequency(context: UsesContext, spellId: number, subclassSpells?: any[]): SpellFrequency {
  const {
    spellList,
    spellsByClass,
    isWarder,
    isNecromancer,
    isWarlock,
    isSummoner,
    isDervish,
    isLegend,
    hasExtension,
    isPriest,
    isBattleMage,
    isEvoker,
    isAvatarOfNature,
    isInfernal,
    isCorruptor,
    isArtificer,
    isSpy,
    isMedium,
    isMarauder,
    isSniper,
  } = context
  let spellDetails

  // 1. Check subclassSpells first, if provided
  if (Array.isArray(subclassSpells)) {
    spellDetails = subclassSpells.find(s => s.id === spellId)
  }

  if (spellsByClass && 'lookThePartSpells' in spellsByClass && Array.isArray(spellsByClass.lookThePartSpells)) {
    const lookThePartSpell = spellsByClass.lookThePartSpells.find(s => s.id === spellId)
    if (lookThePartSpell) {
      spellDetails = lookThePartSpell
    }
  }

  if (spellsByClass && !Array.isArray(spellsByClass) && Array.isArray((spellsByClass as any).levels)) {
    for (const level of spellsByClass.levels) {
      // Martial class: level.spells is an array of objects with base/pickOne/etc
      if (
        Array.isArray(level.spells) &&
        level.spells.length > 0 &&
        typeof level.spells[0] === 'object' &&
        (level.spells[0].base ||
          level.spells[0].optionalPickOne ||
          level.spells[0].pickOneOfTwo ||
          level.spells[0].pickTwoOfThree ||
          level.spells[0].pickOne)
      ) {
        for (const spellsByLevel of level.spells) {
          const allArrays = [
            ...(spellsByLevel.base ?? []),
            ...(spellsByLevel.optionalPickOne ?? []),
            ...(spellsByLevel.pickOneOfTwo ?? []),
            ...(spellsByLevel.pickTwoOfThree ?? []),
            ...(spellsByLevel.pickOne ?? []),
          ]
          const found = allArrays.find(s => s.id === spellId)
          if (found) {
            spellDetails = found
            break
          }
        }
      } else if (Array.isArray(level.spells)) {
        // Caster class: level.spells is an array of spells
        const found = level.spells.find((spell: any) => spell.id === spellId)
        if (found) {
          spellDetails = found
          break
        }
      }
      if (spellDetails) break
    }
  }

  const allSpell = ALL_SPELLS.find(s => Number(s.id) === Number(spellId))
  let range = allSpell?.range || ''
  const isMetaMagic = ALL_SPELLS.some(spell => spell.id === spellId && spell.type === 'Meta-Magic')

  let frequency = ''
  const freq = spellDetails?.frequency
  let baseAmount = freq?.amount ?? 1
  let per = freq?.per || ''
  let charge = freq?.charge ?? freq?.extra

  // Archetype multipliers
  let archetypeMultiplier = 1
  if (isInfernal && allSpell && freq && (freq.charge === null || freq.charge === undefined) && allSpell.name && allSpell.name === 'Flame Blade') {
    charge = 'Charge x5'
  }
  if (isCorruptor && allSpell && freq && (freq.charge === null || freq.charge === undefined) && allSpell.name && allSpell.name === 'Terror') {
    charge = 'Charge x10'
  }
  if (isCorruptor && allSpell && freq && (freq.charge === null || freq.charge === undefined) && allSpell.name && allSpell.name === 'Void Touched') {
    range = 'Self'
  }
  if (isWarder && allSpell && allSpell.school && allSpell.school.trim().toLowerCase() === 'protection') {
    archetypeMultiplier *= 2
  }
  // Warlock (V8.08): Verbals and Magic Balls in the Death and Flame Schools give double the uses.
  if (isWarlock && allSpell && isWarlockDoubled(allSpell)) {
    archetypeMultiplier *= 2
  }
  if (isSummoner && allSpell && allSpell.type === 'Enchantment') {
    archetypeMultiplier *= 2
  }
  if (isDervish && allSpell && allSpell.type && allSpell.type.trim().toLowerCase() === 'verbal') {
    archetypeMultiplier *= 2
  }
  if (isArtificer && allSpell && allSpell.name === 'Pinning Arrow') {
    archetypeMultiplier *= 1
  }

  if (isLegend && hasExtension && allSpell && allSpell.name === 'Extension') {
    archetypeMultiplier *= 2
  }

  // Get how many times this spell is purchased
  let purchased = 1
  for (const level of spellList.levels) {
    const found = level.spells.find(s => s.id === spellId)
    if (found && typeof found.purchased === 'number') {
      purchased = found.purchased
      break
    }
  }

  // Calculate total amount
  let amount: number | null = baseAmount * archetypeMultiplier * purchased || null

  // Experienced logic
  let experienced = false
  for (const level of spellList.levels) {
    const found = level.spells.find(s => s.id === spellId)
    if (found && found.experienced) {
      experienced = true
      break
    }
  }

  if (isPriest && isMetaMagic) {
    per = 'Life'
  }

  if (isMedium && allSpell && allSpell.school && allSpell.school === 'Spirit') {
    charge = 'Charge x3'
  }

  if (isMarauder && allSpell && allSpell.name && allSpell.name === 'Insult') {
    charge = 'Charge x5'
  }

  if (isMarauder && allSpell && allSpell.name && allSpell.name === 'Ancestral Armor') {
    charge = null
  }

  if (freq && typeof freq === 'object') {
    if (experienced) {
      if (per === 'Life') {
        charge = 'Charge x5'
      }
      if (per === 'Refresh') {
        charge = 'Charge x10'
      }
    }

    if (isSniper) {
      if (per === 'Arrow') {
        charge = 'Charge x3'
      }
    }

    if (isArtificer && allSpell && allSpell.name && allSpell.name === 'Mend') {
      amount = 2
      charge = 'Charge x3'
    }

    if (isSniper && allSpell && per && per === 'Arrow') {
      amount = null
      per = '1 Arrow/Life'
      frequency += (frequency ? ' ' : '') + 'Charge x3'
    }

    if (amount != null && per) {
      frequency = `${amount}/${per}`
    } else if (per) {
      frequency = per
    }
    if (charge) {
      frequency += ` ${charge}`
    }
  } else if (typeof freq === 'string') {
    frequency = freq
  }

  // Priest + Meta-Magic
  if (isPriest && isMetaMagic) {
    frequency += (frequency ? ' ' : '') + 'Charge x3'
  }

  // Necromancer changes
  if (isNecromancer && allSpell && allSpell.school && allSpell.school.trim().toLowerCase() === 'death') {
    frequency += (frequency ? ' ' : '') + 'Charge x3'
  }

  // Assasin Spy changes
  if (isSpy && allSpell && allSpell.name && (allSpell.name === 'Shadow Step' || allSpell.name === 'Blink')) {
    frequency += (frequency ? ' ' : '') + 'Charge x3'
  }

  // Battlemage changes
  const ambulantId = ALL_SPELLS.find(spell => spell.name === 'Ambulant')?.id
  if (isBattleMage && spellId === ambulantId) {
    frequency = 'Unlimited'
  }
  // Evoker Changes
  const elementalBarageId = ALL_SPELLS.find(spell => spell.name === 'Elemental Barrage')?.id
  if (isEvoker && spellId === elementalBarageId) {
    frequency += (frequency ? ' ' : '') + 'Charge x10'
  }

  // Avatar of Nature changes
  let isLevelFourOrBelow = false
  for (const levelObj of DRUID_SPELLS.levels) {
    if (levelObj.level <= 4) {
      if (levelObj.spells.some(spell => spell.id === spellId)) {
        isLevelFourOrBelow = true
        break
      }
    }
  }
  const golemId = ALL_SPELLS.find(spell => spell.name === 'Golem')?.id
  const isGolemSpell = spellId === golemId
  if (
    isAvatarOfNature &&
    isLevelFourOrBelow &&
    !isGolemSpell &&
    allSpell &&
    allSpell.type &&
    allSpell.type.trim().toLowerCase() === 'enchantment'
  ) {
    range = 'Self'
  }

  return { frequency, range, per }
}

/** The counting parts of a frequency text. */
export type UseCount = {
  /** Uses before the next Life or Refresh, or null if the text gives none. */
  uses: number | null
  /** What brings the uses back. */
  resetsOn: 'Life' | 'Refresh' | null
  /** Charge xN: how many counts the spell needs before it can be cast. */
  charge: number | null
  /** No limit on uses (Unlimited, or a per-ball or per-arrow use). */
  unlimited: boolean
  /** What the uses are counted in when it is not a cast, such as Ball or Arrow. */
  unit: string | null
  /** How many balls or arrows may be carried ("2/Balls Unlimited" is 2). */
  carry: number | null
}

/**
 * Reads the numbers out of a frequency text as the list shows it:
 * "2/Life", "1/Refresh Charge x10", "Charge x3", "1/Ball Unlimited",
 * "1 Arrow/Life Charge x3", "Unlimited".
 */
export function parseFrequency(text: string | null | undefined): UseCount {
  const value = (text || '').trim()
  const result: UseCount = { uses: null, resetsOn: null, charge: null, unlimited: false, unit: null, carry: null }
  if (!value) return result
  const charge = value.match(/Charge x(\d+)/i)
  if (charge) result.charge = Number(charge[1])
  if (/\bUnlimited\b/i.test(value)) result.unlimited = true
  const counted = value.match(/^(\d+)\s*\/\s*(Life|Refresh)\b/i)
  if (counted) {
    result.uses = Number(counted[1])
    result.resetsOn = counted[2].toLowerCase() === 'life' ? 'Life' : 'Refresh'
    return result
  }
  // "1 Arrow/Life": one use counted in arrows, back each life.
  const unitPer = value.match(/^(\d+)\s+([A-Za-z]+)\s*\/\s*(Life|Refresh)\b/i)
  if (unitPer) {
    result.uses = Number(unitPer[1])
    result.unit = unitPer[2]
    result.resetsOn = unitPer[3].toLowerCase() === 'life' ? 'Life' : 'Refresh'
    return result
  }
  // "1/Ball Unlimited", "1/Arrow Unlimited": per ball or arrow, no limit.
  // "1/ Unlimited" (Momentum) has no unit at all.
  const perUnit = value.match(/^(\d+)\s*\/\s*([A-Za-z]+)/)
  if (perUnit && perUnit[2]) {
    if (perUnit[2].toLowerCase() !== 'unlimited') {
      result.unit = perUnit[2]
      result.carry = Number(perUnit[1])
    }
    result.unlimited = true
  }
  return result
}
