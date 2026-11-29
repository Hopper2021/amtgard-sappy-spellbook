# Phase 2: what changed from V8.7 to V8.08, and why each snapshot changed

Every difference in `e2e/golden` between `fix/phase-1-points` and this branch comes from one of the changes below. `check-golden-diff.txt` in this folder is the line-by-line check (`node e2e/tools/check-golden-diff.mjs`), and the review of the lines it could not tie to a data change is at the end of this file.

Sources: the official rulebook PDF (version line "July 25, 2026 - V8.08 "Spongy""), which wins wherever the sources differ, and the markdown conversion at https://github.com/baltinerdist/amtgard-rop (`c01a769` for V8.08, `55842d4` for V8.7). The audit reports in this folder are `rules-audit-v8.7.txt` (the phase 1 app against V8.7, 136 differences), `rules-audit-v8.08-before.txt` (the phase 1 app against V8.08, 438) and `rules-audit-v8.08.txt` (this branch against V8.08: nothing open, 21 intended differences, each with its reason in `e2e/tools/rules-audit-exceptions.json`).

## Rulebook changes in V8.08

Version: V8.7 "Soupy" became V8.08 "Spongy". The version shows on every list page and in the create and modify screens.

Renamed, with the same id, so saved lists follow: Imbue Armor is Harden Armor (#84, Druid 1st, and #199, Warrior Juggernaut), Imbue Shield is Imbue (#81, Healer 4th and Paladin Guardian), Imbue Weapon is Toxic Blades (#180, Druid 6th), Extend Immunities is Protection from Evil (#57, Paladin 3rd). The renamed abilities also took the V8.08 text.

Caster tables:

| Class | Level | Change |
| --- | --- | --- |
| Wizard | 5th | Ward Self removed. Blessing Against Harm added (cost 1, max 2, 1/Refresh, range Self, new entry #202) |
| Wizard | 4th | Icy Blast and Shatter max 4 (no limit before) |
| Healer | 4th | Blessing Against Harm 1/Life, max 2 (was 1/Refresh, no limit) |
| Healer | 5th | Blessed Aura 1/Life, max 2 (was 1/Refresh, no limit) |
| Healer | 6th | Necromancer costs 2 (was 1) |
| Druid | 6th | Avatar of Nature costs 2 (was 1) |
| All four | all | Equipment and Experienced are type Trait, school Neutral (the V8.7 tables printed Neutral as the type) |

Martial tables and archetypes:

| Class | Change |
| --- | --- |
| Archer | Suppression Arrow (4th) and Phase Arrow (6th) are 2 Arrows / Unlimited (were 1). Artificer's Phase and Suppression Arrows likewise |
| Monk | Banish (2nd) is (m) (was (ex)). Innate (6th) is 2/Life (was 1/Life). Mystic gives Force Bolt 3 Balls (was 4) and gains Phase Bolt 1 Ball / Unlimited (m) |
| Paladin | Extend Immunities (3rd) is Protection from Evil |
| Scout | Evolution moved from 5th to 1st. Heal is 1/Life Charge x5 at 2nd and as Look The Part (was 1/Life). 5th is now Heal 1/Life Charge x5 (ex) and Release 1/Life Charge x3 (ex) |
| Warrior | Shake It Off (5th) is 1/Life Charge x3 (was 1/Refresh Charge x3). Juggernaut gives Harden Armor (Self) 1/Life (ex) (was Imbue Armor as a Trait) |

Archetype rules: Warlock now limits Verbals and Magic Balls to the Death and Flame Schools and doubles the uses of both there (V8.7 said Verbals only). `src/casterRules.ts` has one check for it (`isWarlockForbidden`, `isWarlockDoubled`), used by the edit screen's greyed-out entries, its tap message, the removal pass and the list page. Summoner's and Evoker's limitations were reworded without changing what they forbid.

Ability text: V8.08 reworded about a hundred abilities (for example "Player" became "Caster" or "Bearer", Forced Movement wording, Ancestral Armor's incantation is now the short form x3). Every ability the app shows now matches the PDF word for word; the audit checks this field by field.

## App corrections (the app was already wrong against V8.7)

Garnet chose on 2026-11-29 to fix these too. They are listed one by one in `rules-audit-v8.7.txt`. The kinds:

- Missing or wrong text: missing materials (Battlefield Triage, Gift of Fire and others), missing incantations (Adrenaline), missing words (True Grit's incantation lacked "immediately after dying"), missing final periods, and wording that differed from the book.
- Ranges: Druid Poison is Other in the book (the app showed Self, which is the Anti-Paladin and Assassin range, so those two now use their own entry, #203), Attuned is Other, Raise Dead is Other, and several archetype grants had no range (Sniper and Berserker Momentum are Self, Artificer Greater Mend is Touch).
- Equipment and Look The Part text: Archer weapons "Dagger, Short, Bow" (was "Daggers"), and the Look The Part lines of Anti-Paladin, Archer, Assassin, Barbarian and Scout as the book prints them. (The app does not show these strings; the audit compares them anyway.)
- Caster tables: the school of Equipment and Experienced is Neutral, as the tables print it (the app had none).

## App behaviour

- Saved lists: lists saved as V8.7 or V8.6.4 are brought up to V8.08 at start-up (`src/migrateLists.ts`). Spells that no longer fit are removed and their points refunded, and the list's page shows a warning naming each one until the player taps Got it. The `saved-lists.spec.ts` snapshots show the V8.08 version, the new names, the new prices and point totals, and the warning where a fixture held something that no longer fits. `e2e/fixtures/v8.7-migration.json` holds six lists saved by the V8.7 build that hit each case.
- BUG-012: Juggernaut now takes away the Warrior's Harden, so a Warrior list with Juggernaut shows Harden as lost.

## Review of the lines the check could not tie to a data change

`check-golden-diff.txt`: 175 snapshot files changed, 2,345 changed lines, and the check ties all but 10 to a changed ability, table or equipment entry, the version, or the migration warning. The 10, read by hand:

- `saved-lists.spec.ts/v8-6-4-druid-l6-ltp.txt` and `v8-7-druid-l6-ltp.txt`: "L6: 2" became "L6: 1" in Points Remaining. Both fixtures hold Avatar of Nature at 6th level, which now costs 2.
- `snapshots-casters.spec.ts/edit-druid-avatar-of-nature.txt` and `edit-healer-necromancer.txt`: "Level 1 (5) available: 29" became 28. The list holds the archetype, which now costs one point more. The same drop at the other levels is tied by the check.
- `snapshots-martial.spec.ts/warrior-juggernaut.txt`: "Harden" became "Harden [restricted]". That is the BUG-012 fix.

The six new snapshots of `fixtures/v8.7-migration.json` (`saved-lists.spec.ts/v8-7-migration-*.txt`) were read whole. Each shows the approved warning lines and the right points after the refund. For example, the Wizard list's 4th level holds 8 points of Icy Blast and Shatter after the cut, so 3 roll down from 5th, which leaves 2 there. The Warlock list shows Lightning Bolt and Fireball with doubled uses.
