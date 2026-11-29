import { ALL_SPELLS, BARD_SPELLS, HEALER_SPELLS, WIZARD_SPELLS, DRUID_SPELLS } from './appConstants'

// The caster class tables with archetype effects applied: which spells an
// archetype forbids (`restricted`) and what each spell costs with the
// archetypes the list holds. Moved here unchanged from EditSpells.tsx so the
// editor, the modify screen and the start-up check all price a list the same way.

// Healer Archetype list adjustments
export const getAdjustedHealerSpells = (baseHealerSpells, spellList) => {
  const priestArchetype = ALL_SPELLS.find(spell => spell.name === 'Priest')
  const warderArchetype = ALL_SPELLS.find(spell => spell.name === 'Warder')
  const necromancerArchetype = ALL_SPELLS.find(spell => spell.name === 'Necromancer')
  const healSpell = ALL_SPELLS.find(spell => spell.name === 'Heal')
  const priestPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === priestArchetype?.id)
  )
  const warderPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === warderArchetype?.id)
  )
  const necromancerPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === necromancerArchetype?.id)
  )

  // Collect all restricted schools based on present archetypes
  let restrictedSchools: string[] = []
  if (warderPresent) restrictedSchools.push('Death', 'Command', 'Subdual')
  if (necromancerPresent) restrictedSchools.push('Protection')

  // Always apply restrictions if any archetype is present
  return baseHealerSpells.map(level => ({
    ...level,
    spells: level.spells.map(spell => {
      const allSpell = ALL_SPELLS.find(s => s.id === spell.id)
      let restricted = false
      if (
        allSpell &&
        allSpell.school &&
        restrictedSchools.includes(allSpell.school)
      ) {
        restricted = true
      }
      if (spell.id === healSpell?.id && priestPresent) {
        return { ...spell, cost: 0, restricted }
      }
      return { ...spell, restricted }
    }),
  }))
}

/** A Verbal or Magic Ball outside the Death and Flame Schools, which a Warlock may not buy. */
export const isWarlockForbidden = (spell: { type?: string | null, school?: string | null }) =>
  (spell.type === 'Verbal' || spell.type === 'Magic Ball') && !['Death', 'Flame'].includes(spell.school || '')

/** A Verbal or Magic Ball in the Death or Flame School, whose uses a Warlock doubles. */
export const isWarlockDoubled = (spell: { type?: string | null, school?: string | null }) =>
  (spell.type === 'Verbal' || spell.type === 'Magic Ball') && ['Death', 'Flame'].includes(spell.school || '')

// Wizard Archetype list adjustments
export const getAdjustedWizardSpells = (baseWizardSpells, spellList) => {
  const evokerArchetype = ALL_SPELLS.find(spell => spell.name === 'Evoker')
  const evokerPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === evokerArchetype?.id)
  )
  const warlockArchetype = ALL_SPELLS.find(spell => spell.name === 'Warlock')
  const warlockPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === warlockArchetype?.id)
  )
  const battleMadeArchetype = ALL_SPELLS.find(spell => spell.name === 'Battlemage')
  const battleMagePresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === battleMadeArchetype?.id)
  )

  // Collect all restricted schools based on present archetypes
  let restrictedTypes: string[] = []
  let restrictedRanges: string[] = []
  let restrictedSchools: string[] = []
  if (evokerPresent) restrictedTypes.push('Verbal')
  if (evokerPresent) restrictedRanges.push("20'", "50'")
  if (warlockPresent) restrictedSchools.push('Spirit', 'Sorcery', 'Command')
  if (battleMagePresent) restrictedTypes.push('Enchantment', 'Magic Ball')

  // Always apply restrictions if any archetype is present
  return baseWizardSpells.map(level => ({
    ...level,
    spells: level.spells.map(spell => {
      const allSpell = ALL_SPELLS.find(s => s.id === spell.id)
      let restricted = false

      // Battle Mage: restrict Enchantments and Magic Balls
      if (
        battleMagePresent &&
        allSpell &&
        allSpell.type !== null &&
        ['Enchantment', 'Magic Ball'].includes(allSpell.type)
      ) {
        restricted = true
      }

      // Evoker: restrict Verbals with range 20' or 50'
      if (
        evokerPresent &&
        allSpell &&
        allSpell.type === 'Verbal' &&
        (allSpell.range === "20'" || allSpell.range === "50'")
      ) {
        restricted = true
      }

      // Warlock (V8.08): "Player may not purchase Verbals or Magic Balls from any School other
      // than the Death and Flame Schools." V8.7 covered Verbals only, and the app listed three
      // Schools (Spirit, Sorcery, Command) where the rule says every School but Death and Flame.
      if (
        warlockPresent &&
        allSpell &&
        isWarlockForbidden(allSpell)
      ) {
        restricted = true
      }

      return { ...spell, restricted }
    }),
  }))
}

// Druid Archetype list adjustments
export const getAdjustedDruidSpells = (baseDruidSpells, spellList) => {
  const summonerArchetype = ALL_SPELLS.find(spell => spell.name === 'Summoner')
  const summonerPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === summonerArchetype?.id)
  )
  const rangerArchetype = ALL_SPELLS.find(spell => spell.name === 'Ranger')
  const rangerPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === rangerArchetype?.id)
  )

  // Collect all restricted schools based on present archetypes
  let restrictedTypes: string[] = []
  let restrictedRanges: string[] = []
  if (summonerArchetype) restrictedTypes.push('Verbal')
  if (summonerArchetype) restrictedRanges.push("20'", "50'")

  // Always apply restrictions if any archetype is present
  return baseDruidSpells.map(level => ({
    ...level,
    spells: level.spells.map(spell => {
      const allSpell = ALL_SPELLS.find(s => s.id === spell.id)
      const spellInDruidList = baseDruidSpells.find(level => level.spells.some(s => s.id === spell.id))
      let restricted = false
      let cost = allSpell && typeof allSpell.cost === 'number' ? allSpell.cost : 0

      // Summoner: restrict Verbals that are not Touch or Self
      if (
        summonerPresent &&
        allSpell &&
        allSpell.type === 'Verbal' &&
        (allSpell.range === "20'" || allSpell.range === "50'")
      ) {
        restricted = true
      }

      // Summoner: Restricts Equipment beyond level 2
      if (
        summonerPresent &&
        allSpell &&
        allSpell.name.includes('Equipment:') &&
        spellInDruidList.level > 2
      ) {
        restricted = true
      }

      // Ranger: May use bows. Cost of equipment is 0. Enchantment costs are doubled.
      if (
        rangerPresent &&
        allSpell &&
        allSpell.name.includes('Equipment:')
      ) {
        return { ...spell, cost: 0, restricted }
      }

      if (
        rangerPresent &&
        allSpell &&
        allSpell.school &&
        allSpell.type === 'Enchantment'
      ) {
        cost = spell?.cost * 2
        return { ...spell, cost, restricted }
      }

      return { ...spell, restricted }
    }),
  }))
}

// Bard Archetype list adjustments
export const getAdjustedBardSpells = (baseBardSpells, spellList) => {
  const dervishArcheType = ALL_SPELLS.find(spell => spell.name === 'Dervish')
  const dervishPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === dervishArcheType?.id)
  )
  const legendArcheType = ALL_SPELLS.find(spell => spell.name === 'Legend')
  const legendPresent = spellList?.levels.some(level =>
    level.spells.some(spell => spell.id === legendArcheType?.id)
  )

  return baseBardSpells.map(level => ({
    ...level,
    spells: level.spells.map(spell => {
      const allSpell = ALL_SPELLS.find(s => s.id === spell.id)
      let restricted = false
      let cost = allSpell && typeof allSpell.cost === 'number' ? allSpell.cost : 0

      // Dervish: doubles equipment costs
      if (
        dervishPresent &&
        allSpell &&
        allSpell.name.includes('Equipment:')
      ) {
        cost = spell?.cost * 2
        return { ...spell, cost, restricted }
      }

      // Legend: restricts swift
      if (
        legendPresent &&
        allSpell &&
        allSpell.name === 'Swift'
      ) {
        restricted = true
      }

      return { ...spell, restricted }
    }),
  }))
}

/** The class table for a list, priced and restricted by the archetypes it holds. False for a non-caster class. */
export const adjustedSpellsFor = (className, spellList) =>
  (className === 'Bard' && getAdjustedBardSpells(BARD_SPELLS.levels, spellList)) ||
  (className === 'Healer' && getAdjustedHealerSpells(HEALER_SPELLS.levels, spellList)) ||
  (className === 'Wizard' && getAdjustedWizardSpells(WIZARD_SPELLS.levels, spellList)) ||
  (className === 'Druid' && getAdjustedDruidSpells(DRUID_SPELLS.levels, spellList))
