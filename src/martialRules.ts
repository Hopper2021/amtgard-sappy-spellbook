import { ALL_SPELLS } from './appConstants'

// Which martial abilities an archetype takes away (`restricted`). Moved here
// unchanged from EditMartialList.tsx, so the editor and the start-up migration
// mark a martial list the same way.

const infernalArchetype = ALL_SPELLS.find(spell => spell.name === 'Infernal')
const corruptorArchetype = ALL_SPELLS.find(spell => spell.name === 'Corruptor')
const raiderArchetype = ALL_SPELLS.find(spell => spell.name === 'Raider')
const berserkerArchetype = ALL_SPELLS.find(spell => spell.name === 'Berserker')
const guardianArchetype = ALL_SPELLS.find(spell => spell.name === 'Guardian')
const inquisitorArchetype = ALL_SPELLS.find(spell => spell.name === 'Inquisitor')
const hunterArchetype = ALL_SPELLS.find(spell => spell.name === 'Hunter')
const apexArchetype = ALL_SPELLS.find(spell => spell.name === 'Apex')
const juggernautArchetype = ALL_SPELLS.find(spell => spell.name === 'Juggernaut')
const mysticArchetype = ALL_SPELLS.find(spell => spell.name === 'Mystic')
const artificerArchetype = ALL_SPELLS.find(spell => spell.name === 'Artificer')

export const isSpellChosen = (modifiedSpellList: any, spellId: number): boolean => {
  for (const level of modifiedSpellList.levels) {
    for (const spellsByLevel of level.spells) {
      const allArrays = [
        ...(spellsByLevel.base ?? []),
        ...(spellsByLevel.optionalPickOne ?? []),
        ...(spellsByLevel.pickOneOfTwo ?? []),
        ...(spellsByLevel.pickTwoOfThree ?? []),
      ]
      if (allArrays.some(spell => spell.id === spellId && spell.chosen === true)) {
        return true
      }
    }
  }
  return false
}

export const updateRestrictedSpells = (spellList: any): any => {
  // Archetypes
  const infernalChosen = infernalArchetype ? isSpellChosen(spellList, infernalArchetype.id) : false
  const corruptorChosen = corruptorArchetype ? isSpellChosen(spellList, corruptorArchetype.id) : false
  const raiderChosen = raiderArchetype ? isSpellChosen(spellList, raiderArchetype.id) : false
  const berserkerChosen = berserkerArchetype ? isSpellChosen(spellList, berserkerArchetype.id) : false
  const guardianChosen = guardianArchetype ? isSpellChosen(spellList, guardianArchetype.id) : false
  const inquisitorChosen = inquisitorArchetype ? isSpellChosen(spellList, inquisitorArchetype.id) : false
  const hunterChosen = hunterArchetype ? isSpellChosen(spellList, hunterArchetype.id) : false
  const apexChosen = apexArchetype ? isSpellChosen(spellList, apexArchetype.id) : false
  const juggernautChosen = juggernautArchetype ? isSpellChosen(spellList, juggernautArchetype.id) : false
  const mysticChosen = mysticArchetype ? isSpellChosen(spellList, mysticArchetype.id) : false
  const artificerChosen = artificerArchetype ? isSpellChosen(spellList, artificerArchetype.id) : false

  // Possible restricted spells
  const stealLifeEssenceId = ALL_SPELLS.find(spell => spell.name === 'Steal Life Essence')?.id || 0
  const flameBladeId = ALL_SPELLS.find(spell => spell.id === 189)?.id || ALL_SPELLS.find(spell => spell.id === 65)?.id || 0
  const rageId = ALL_SPELLS.find(spell => spell.name === 'Rage')?.id || 0
  const bloodAndThunderId = ALL_SPELLS.find(spell => spell.name === 'Blood and Thunder')?.id || 0
  const protectionFromMagicId = ALL_SPELLS.find(spell => spell.id === 195)?.id || ALL_SPELLS.find(spell => spell.id === 118)?.id || 0
  const protectionFromEvilId = ALL_SPELLS.find(spell => spell.name === 'Protection from Evil')?.id || 0
  const greaterResurrectId = ALL_SPELLS.find(spell => spell.name === 'Greater Resurrect')?.id || 0
  const releaseId = ALL_SPELLS.find(spell => spell.name === 'Release')?.id || 0
  const evolutionId = ALL_SPELLS.find(spell => spell.id === 196)?.id || ALL_SPELLS.find(spell => spell.id === 55)?.id || 0
  const holdPersonId = ALL_SPELLS.find(spell => spell.name === 'Hold Person')?.id || 0
  const pinningArrowId = ALL_SPELLS.find(spell => spell.name === 'Pinning Arrow')?.id || 0
  const ancestralArmorId = ALL_SPELLS.find(spell => spell.id === 188)?.id || ALL_SPELLS.find(spell => spell.id === 7)?.id || 0
  const trueGritId = ALL_SPELLS.find(spell => spell.name === 'True Grit')?.id || 0
  // The Warrior's own Harden entry (#198). By name alone this found the caster entry (#74) and missed it (BUG-012).
  const hardenId = ALL_SPELLS.find(spell => spell.id === 198)?.id || ALL_SPELLS.find(spell => spell.name === 'Harden')?.id || 0
  const resurrectId = ALL_SPELLS.find(spell => spell.name === 'Resurrect')?.id || 0
  const destructionArrowId = ALL_SPELLS.find(spell => spell.name === 'Destruction Arrow')?.id || 0
  const poisonArrowId = ALL_SPELLS.find(spell => spell.name === 'Poison Arrow')?.id || 0
  const supressionArrowId = ALL_SPELLS.find(spell => spell.name === 'Suppression Arrow')?.id || 0
  const phaseArrowId = ALL_SPELLS.find(spell => spell.name === 'Phase Arrow')?.id || 0

  // Only one restriction at a time, based on which archetype is chosen
  let restrictedSpellIds: number[] = []
  if (infernalChosen) {
    restrictedSpellIds = [stealLifeEssenceId]
  } else if (corruptorChosen) {
    restrictedSpellIds = [flameBladeId]
  } else if (raiderChosen) {
    restrictedSpellIds = [rageId]
  }else if (berserkerChosen) {
    restrictedSpellIds = [bloodAndThunderId]
  } else if (guardianChosen) {
    restrictedSpellIds = [protectionFromMagicId, protectionFromEvilId]
  } else if (inquisitorChosen) {
    restrictedSpellIds = [greaterResurrectId]
  } else if (hunterChosen) {
    restrictedSpellIds = [releaseId, evolutionId]
  } else if (apexChosen) {
    restrictedSpellIds = [evolutionId, holdPersonId, pinningArrowId]
  } else if (juggernautChosen) {
    restrictedSpellIds = [hardenId, ancestralArmorId, trueGritId]
  } else if (mysticChosen) {
    restrictedSpellIds = [resurrectId]
  } else if (artificerChosen) {
    restrictedSpellIds = [pinningArrowId, destructionArrowId, poisonArrowId, supressionArrowId, phaseArrowId]
  }

  // Deep copy and update restricted property for all spell arrays
  const newList = JSON.parse(JSON.stringify(spellList))
  for (const level of newList.levels) {
    for (const spellsByLevel of level.spells) {
      if (Array.isArray(spellsByLevel.base)) {
        spellsByLevel.base = spellsByLevel.base.map(spell =>
          restrictedSpellIds.includes(spell.id)
            ? { ...spell, restricted: true }
            : { ...spell, restricted: false }
        )
      }
      if (Array.isArray(spellsByLevel.optionalPickOne)) {
        spellsByLevel.optionalPickOne = spellsByLevel.optionalPickOne.map(spell =>
          restrictedSpellIds.includes(spell.id)
            ? { ...spell, restricted: true }
            : { ...spell, restricted: false }
        )
      }
      if (Array.isArray(spellsByLevel.pickOneOfTwo)) {
        spellsByLevel.pickOneOfTwo = spellsByLevel.pickOneOfTwo.map(spell =>
          restrictedSpellIds.includes(spell.id)
            ? { ...spell, restricted: true }
            : { ...spell, restricted: false }
        )
      }
      if (Array.isArray(spellsByLevel.pickOne)) {
        spellsByLevel.pickOne = spellsByLevel.pickOne.map(spell =>
          restrictedSpellIds.includes(spell.id)
            ? { ...spell, restricted: true }
            : { ...spell, restricted: false }
        )
      }
      if (Array.isArray(spellsByLevel.pickTwoOfThree)) {
        spellsByLevel.pickTwoOfThree = spellsByLevel.pickTwoOfThree.map(spell =>
          restrictedSpellIds.includes(spell.id)
            ? { ...spell, restricted: true }
            : { ...spell, restricted: false }
        )
      }
    }
  }
  return newList
}
