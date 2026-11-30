import { spellById } from './rules'

// What the V8.08 start-up migration (src/migrateLists.ts) does to each list in
// e2e/fixtures/v8.7-migration.json: the warning lines it shows, and how many of
// each spell the list holds afterwards. Used by the desktop tests
// (tests/saved-lists.spec.ts) and the phone upgrade test (device/upgrade.spec.ts).
export const V87_MIGRATION_EXPECTED: Record<string, { warnings: string[]; held: Record<string, number> }> = {
  'Wizard Ward Self and limits': {
    warnings: [
      'Icy Blast (4th level): 2 of 6 removed. V8.08 allows at most 4.',
      'Shatter (4th level): 1 of 5 removed. V8.08 allows at most 4.',
      'Ward Self (5th level): V8.08 removed it from the Wizard list.',
    ],
    held: { 'Icy Blast': 4, Shatter: 4 },
  },
  'Wizard Warlock': {
    warnings: ['Force Bolt (1st level): Warlock no longer allows Magic Balls outside the Death and Flame Schools.'],
    held: { Fireball: 1, 'Lightning Bolt': 1, Warlock: 1 },
  },
  'Healer Necromancer full': {
    warnings: ['Necromancer (6th level): it now costs 2 points, and this list could not pay for it.'],
    held: { Stun: 4 },
  },
  'Healer Necromancer with room': { warnings: [], held: { Necromancer: 1, Stun: 4 } },
  'Healer limits and renames': {
    warnings: [
      'Blessing Against Harm (4th level): 1 of 3 removed. V8.08 allows at most 2.',
      'Blessed Aura (5th level): 1 of 3 removed. V8.08 allows at most 2.',
    ],
    held: { 'Blessed Aura': 2, 'Blessing Against Harm': 2, Imbue: 1 },
  },
  'Druid Avatar of Nature full': {
    warnings: ['Avatar of Nature (6th level): it now costs 2 points, and this list could not pay for it.'],
    held: { 'Harden Armor': 1, 'Toxic Blades': 4 },
  },
}

/** How many of each spell a caster list holds, by name, sorted by name. */
export function heldByName(list: any): Record<string, number> {
  const out: Record<string, number> = {}
  for (const level of list.levels) for (const s of level.spells) if (s.purchased) out[spellById(s.id).name] = (out[spellById(s.id).name] || 0) + s.purchased
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}
