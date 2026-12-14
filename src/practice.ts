import { SavedSpellList } from './spellUses.ts'
import { CHARGE_INCANTATION, buildUseModel, incantationLines, saysOnlyItsName } from './useModel.ts'
import { spellData } from './components/SpellRules.tsx'

// Incantation practice: flash cards from a list's incantations, for learning
// a class. A card shows the ability's name; a tap shows the incantation.

export type PracticeCard = { key: string; name: string; detail: string; lines: string[] }

/**
 * One card for each ability on the list that has an incantation to learn, in
 * the list's order, plus the Charge incantation when anything has a Charge.
 * Abilities whose incantation is only their name are left out.
 */
export function practiceDeck(list: SavedSpellList): PracticeCard[] {
  const model = buildUseModel(list)
  const abilities: { id: number; name: string }[] = [
    ...model.life,
    ...model.refresh,
    ...model.chips.filter(chip => chip.kind !== 'always'),
  ].map(({ id, name }) => ({ id, name }))
  const cards: PracticeCard[] = []
  const seen = new Set<string>()
  for (const { id, name } of abilities) {
    const spell = spellData(id)
    const lines = incantationLines(spell?.incantation)
    if (!spell || lines.length === 0 || saysOnlyItsName(spell.incantation, name) || seen.has(name)) continue
    seen.add(name)
    cards.push({ key: `id:${id}`, name, detail: [spell.type, spell.range].filter(Boolean).join(', '), lines })
  }
  const charged = [...model.life, ...model.refresh].some(row => row.charge) || model.chips.some(chip => chip.count.charge)
  if (charged) cards.push({ key: 'charge', name: 'Charge', detail: 'Said the number of times shown to get one use back', lines: CHARGE_INCANTATION })
  return cards
}

/** The cards in a random order. */
export function shuffled<T>(items: T[], random = Math.random): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
