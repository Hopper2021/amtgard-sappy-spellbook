import {
  ANTIPALADIN_EQUIPMENT,
  ARCHER_EQUIPMENT,
  ASSASSIN_EQUIPMENT,
  BARBARIAN_EQUIPMENT,
  MONK_EQUIPMENT,
  PALADIN_EQUIPMENT,
  SCOUT_EQUIPMENT,
  WARRIOR_EQUIPMENT,
} from './appConstants'
import { SavedSpellList, isArchetypeChosen } from './spellUses.ts'

// A martial class's armor, shields and weapons, with its archetype's changes.
// A colour marks a changed line: red for a limit, the chosen colour for a gain.

interface EquipmentByClass {
  armor: string
  shields: string
  weapons: string
}

export type Equipment = EquipmentByClass & { armorColor: string; shieldsColor: string; weaponsColor: string }

export function equipmentFor(spellList: SavedSpellList): Equipment {
  const isInfernal = isArchetypeChosen(spellList, 85)
  const isCorruptor = isArchetypeChosen(spellList, 36)
  const isArtificer = isArchetypeChosen(spellList, 10)
  const isRogue = isArchetypeChosen(spellList, 181)
  const isSpy = isArchetypeChosen(spellList, 150)
  const isBerserker = isArchetypeChosen(spellList, 22)
  const isMedium = isArchetypeChosen(spellList, 97)
  const isMystic = isArchetypeChosen(spellList, 102)
  const isHunter = isArchetypeChosen(spellList, 80)
  const isMarauder = isArchetypeChosen(spellList, 178)
  let equipmentByClass: EquipmentByClass =
    (spellList?.class === 'Anti-Paladin' && ANTIPALADIN_EQUIPMENT) ||
    (spellList?.class === 'Archer' && ARCHER_EQUIPMENT) ||
    (spellList?.class === 'Assassin' && ASSASSIN_EQUIPMENT) ||
    (spellList?.class === 'Barbarian' && BARBARIAN_EQUIPMENT) ||
    (spellList?.class === 'Monk' && MONK_EQUIPMENT) ||
    (spellList?.class === 'Paladin' && PALADIN_EQUIPMENT) || 
    (spellList?.class === 'Scout' && SCOUT_EQUIPMENT) || 
    (spellList?.class === 'Warrior' && WARRIOR_EQUIPMENT) || {
      armor: '',
      shields: '',
      weapons: '',
    }

  let weaponsColor = ''
  let shieldsColor = ''
  let armorColor = ''

  // Anti-Paladin
  if (spellList.class === 'Anti-Paladin') {
    if (isInfernal) {
      equipmentByClass = {
        ...equipmentByClass,
        shields: 'May not wield shields due to Infernal',
      }
      shieldsColor = 'red'
    } else if (isCorruptor) {
      equipmentByClass = {
        ...equipmentByClass,
        weapons: 'No Javelins or Great Weapons due to Corruptor',
      }
      weaponsColor = 'red'
    }
  }
  // Archer
  if (spellList.class === 'Archer') {
    if (isArtificer) {
      equipmentByClass = {
        ...equipmentByClass,
        shields: 'Small shield due to Artificer',
      }
      shieldsColor = 'var(--sg-chosen)'
    }
  }
  // Assassin
  if (spellList.class === 'Assassin') {
    if (isRogue) {
      equipmentByClass = {
        ...equipmentByClass,
        weapons: 'No long weapons or bows due to Rogue',
      }
      weaponsColor = 'red'
    }
    if (isSpy) {
      equipmentByClass = {
        ...equipmentByClass,
        armor: 'No armor due to Spy',
      }
      armorColor = 'red'
    }
  }
  // Barbarian
  if (spellList.class === 'Barbarian') {
    if (isBerserker) {
      equipmentByClass = {
        ...equipmentByClass,
        armor: 'None due to Berserker',
      }
      armorColor = 'red'
    }
  }
  // Monk
  if (spellList.class === 'Monk') {
    if (isMedium) {
      equipmentByClass = {
        ...equipmentByClass,
        armor: 'None due to Medium',
        weapons: 'No Great Weapons due to Medium',
      }
      armorColor = 'red'
      weaponsColor = 'red'
    }
    if (isMystic) {
      equipmentByClass = {
        ...equipmentByClass,
        weapons: 'No Heavy Thrown due to Mystic',
      }
      weaponsColor = 'red'
    }
  }
  // Scout
  if (spellList.class === 'Scout') {
    if (isHunter) {
      equipmentByClass = {
        ...equipmentByClass,
        shields: 'None due to Hunter',
        weapons: 'May wield Great Weapons and Javelins due to Hunter',
      }
      shieldsColor = 'red'
      weaponsColor = 'var(--sg-chosen)'
    }
  }
  // Warrior
  if (spellList.class === 'Warrior') {
    if (isMarauder) {
      equipmentByClass = {
        ...equipmentByClass,
        armor: '4pts',
        shields: 'Not Large Shields due to Marauder',
      }
      armorColor = 'red'
      shieldsColor = 'red'  
    }
  }

  return {
    ...equipmentByClass,
    armorColor,
    shieldsColor,
    weaponsColor,
  }
}
