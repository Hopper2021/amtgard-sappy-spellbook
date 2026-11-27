# Test report: baseline, commit 46f4789 (V8.7), desktop Chrome

Started 2026-11-26T08:27:08.942Z. Wall time 12.4 min.

The app under test is the production build of `46f4789`, the same bundle that swiftgard.com serves (`main.586434fc.js`). The suite ran twice in a row and every one of the 440 tests gave the same result both times. This is the second run. `outcomes.json` holds the result of every test for `e2e/tools/compare-runs.js`.

| Result | Tests |
| --- | --- |
| Pass | 334 |
| Fails because of a logged bug | 106 |
| Unexpected failure | 0 |
| Passes although a logged bug says it should fail | 0 |
| Flaky | 0 |
| Skipped | 0 |
| Total | 440 |

## By file

| File | Pass | Logged bug | Other |
| --- | --- | --- | --- |
| archetype-consistency.spec.ts | 24 | 0 | 0 |
| bugs-points.spec.ts | 7 | 18 | 0 |
| flows-app.spec.ts | 25 | 3 | 0 |
| flows-caster.spec.ts | 19 | 4 | 0 |
| flows-lists.spec.ts | 25 | 2 | 0 |
| flows-martial.spec.ts | 8 | 0 | 0 |
| invariants-caster.spec.ts | 26 | 62 | 0 |
| invariants-martial.spec.ts | 16 | 0 | 0 |
| saved-lists.spec.ts | 79 | 17 | 0 |
| snapshots-casters.spec.ts | 44 | 0 | 0 |
| snapshots-martial.spec.ts | 48 | 0 | 0 |
| snapshots-rules-data.spec.ts | 13 | 0 | 0 |

## Tests failing because of a logged bug

### BUG-001: Removing a spell can refund its points to the wrong level or drop them

78 tests

- bugs-points.spec.ts: Bard: point refunds > removing a spell leaves each level with the points a freshly built copy of the list would have
- bugs-points.spec.ts: Bard: point refunds > after a removal the list can still buy everything it has points for
- bugs-points.spec.ts: Bard: point refunds > after removals a level cannot hold more of its own spells than it has points
- bugs-points.spec.ts: Bard: point refunds > a list emptied after mixed adds and removes is back to its starting points
- bugs-points.spec.ts: Druid: point refunds > removing a spell leaves each level with the points a freshly built copy of the list would have
- bugs-points.spec.ts: Druid: point refunds > after a removal the list can still buy everything it has points for
- bugs-points.spec.ts: Druid: point refunds > after removals a level cannot hold more of its own spells than it has points
- bugs-points.spec.ts: Druid: point refunds > a list emptied after mixed adds and removes is back to its starting points
- bugs-points.spec.ts: Healer: point refunds > removing a spell leaves each level with the points a freshly built copy of the list would have
- bugs-points.spec.ts: Healer: point refunds > after a removal the list can still buy everything it has points for
- bugs-points.spec.ts: Healer: point refunds > after removals a level cannot hold more of its own spells than it has points
- bugs-points.spec.ts: Healer: point refunds > a list emptied after mixed adds and removes is back to its starting points
- bugs-points.spec.ts: Wizard: point refunds > removing a spell leaves each level with the points a freshly built copy of the list would have
- bugs-points.spec.ts: Wizard: point refunds > after a removal the list can still buy everything it has points for
- bugs-points.spec.ts: Wizard: point refunds > after removals a level cannot hold more of its own spells than it has points
- bugs-points.spec.ts: Wizard: point refunds > a list emptied after mixed adds and removes is back to its starting points
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 2, seed 2
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 2, Look The Part, seed 2
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 4, seed 2
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 4, Look The Part, seed 1
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 4, Look The Part, seed 2
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 6, seed 1
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 6, seed 2
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Bard: random sequences, plain spells only > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 3, seed 1
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 3, seed 2
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 3, Look The Part, seed 1
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 3, Look The Part, seed 2
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 6, seed 1
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 6, seed 2
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Bard: random sequences with archetypes and Experienced > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 2, seed 2
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 2, Look The Part, seed 2
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 4, seed 1
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 4, seed 2
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 4, Look The Part, seed 1
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 4, Look The Part, seed 2
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 6, seed 1
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Druid: random sequences, plain spells only > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 3, seed 1
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 3, seed 2
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 3, Look The Part, seed 1
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 3, Look The Part, seed 2
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, seed 1
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, seed 2
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 2, seed 1
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 2, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 2, Look The Part, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 4, seed 1
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 4, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 4, Look The Part, seed 1
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 4, Look The Part, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 6, seed 1
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 6, seed 2
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Healer: random sequences, plain spells only > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 3, seed 1
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 3, seed 2
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 3, Look The Part, seed 1
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 3, Look The Part, seed 2
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 6, seed 2
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Healer: random sequences with archetypes and Experienced > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Wizard: random sequences, plain spells only > level 2, seed 2
- invariants-caster.spec.ts: Wizard: random sequences, plain spells only > level 2, Look The Part, seed 2
- invariants-caster.spec.ts: Wizard: random sequences, plain spells only > level 4, Look The Part, seed 1
- invariants-caster.spec.ts: Wizard: random sequences, plain spells only > level 6, Look The Part, seed 1
- invariants-caster.spec.ts: Wizard: random sequences, plain spells only > level 6, Look The Part, seed 2
- invariants-caster.spec.ts: Wizard: random sequences with archetypes and Experienced > level 3, seed 1
- invariants-caster.spec.ts: Wizard: random sequences with archetypes and Experienced > level 3, seed 2
- invariants-caster.spec.ts: Wizard: random sequences with archetypes and Experienced > level 3, Look The Part, seed 1
- invariants-caster.spec.ts: Wizard: random sequences with archetypes and Experienced > level 3, Look The Part, seed 2
- invariants-caster.spec.ts: Wizard: random sequences with archetypes and Experienced > level 6, Look The Part, seed 2

### BUG-004: Changing Look The Part on the modify screen does not change a caster list's points

2 tests

- flows-lists.spec.ts: modify and delete a list > turning Look The Part on for a caster adds the extra point at the top level
- flows-lists.spec.ts: modify and delete a list > turning Look The Part off for a caster takes the extra point back

### BUG-005: Toast keeps showing "You cannot afford this spell" after it first appears, alongside later messages

1 tests

- flows-caster.spec.ts: buying and removing spells > the limit message does not repeat an earlier "cannot afford" message

### BUG-006: Pressing the Add or Remove button that is already active switches to the other mode

1 tests

- flows-caster.spec.ts: buying and removing spells > pressing the mode that is already active keeps that mode

### BUG-007: Priest and Heal: Heal bought before Priest keeps its point spent, and Heal taken free stays free after Priest is removed

3 tests

- bugs-points.spec.ts: archetypes that change prices > Healer: Heal and Priest in either order keep points and prices in step
- flows-caster.spec.ts: archetypes on the edit screen > Heal bought before Priest is refunded when Priest is taken
- flows-caster.spec.ts: archetypes on the edit screen > removing Priest charges for a Heal that was taken for free

### BUG-008: A link to a list that no longer exists leaves a blank white screen

3 tests

- flows-app.spec.ts: navigation > a link to a list that does not exist (/listDetails/99) does not blank the app
- flows-app.spec.ts: navigation > a link to a list that does not exist (/modifyList/99) does not blank the app
- flows-app.spec.ts: navigation > a link to a list that does not exist (/legacyListDetails/99) does not blank the app

### BUG-009: Opening a V8.6.4 martial list drops its Look The Part choices

17 tests

- saved-lists.spec.ts: lists saved as V8.6.4 > Anti-Paladin L6 LTP (id 9) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Anti-Paladin L3 (id 10) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Archer L6 LTP (id 11) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Archer L3 (id 12) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Assassin L6 LTP (id 13) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Assassin L3 (id 14) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Barbarian L6 LTP (id 15) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Barbarian L3 (id 16) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Monk L6 LTP (id 17) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Monk L3 (id 18) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Paladin L6 LTP (id 19) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Paladin L3 (id 20) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Scout L6 LTP (id 21) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Scout L3 (id 22) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Warrior L6 LTP (id 23) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Warrior L3 (id 24) keeps its Look The Part abilities
- saved-lists.spec.ts: lists saved as V8.6.4 > Untouched Monk (id 26) keeps its Look The Part abilities

### BUG-010: Ranger: an Enchantment bought before Ranger stays at the old price while the list shows it at double

3 tests

- bugs-points.spec.ts: archetypes that change prices > Druid: an Enchantment bought before Ranger is charged at the Ranger price or handed back
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, seed 1
- invariants-caster.spec.ts: Druid: random sequences with archetypes and Experienced > level 6, seed 2

