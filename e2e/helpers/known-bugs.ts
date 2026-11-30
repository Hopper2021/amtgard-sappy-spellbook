import fs from 'fs'
import path from 'path'
import { test, TestInfo } from '@playwright/test'

// Bugs found in the app, each with the tests that show it. A test that calls
// knownBug() is expected to fail until the bug's `fixedIn` is filled in. Once
// it is, the same test has to pass. Full write-ups are in e2e/BUGS.md.
//
// Set E2E_STRICT=1 to run these tests as ordinary tests and see the failures.
export const KNOWN_BUGS: Record<string, { title: string; fixedIn?: string }> = {
  'BUG-001': { title: 'Removing a spell can refund its points to the wrong level or drop them', fixedIn: 'phase 1' },
  'BUG-003': { title: 'Android back gesture leaves the app instead of going back one screen', fixedIn: 'phase 4' },
  'BUG-004': { title: 'Changing Look The Part on the modify screen does not change a caster list\'s points', fixedIn: 'phase 1' },
  'BUG-005': { title: 'Toast keeps showing "You cannot afford this spell" after it first appears, alongside later messages', fixedIn: 'phase 1' },
  'BUG-007': { title: 'Priest and Heal: Heal bought before Priest keeps its point spent, and Heal taken free stays free after Priest is removed', fixedIn: 'phase 1' },
  'BUG-008': { title: 'A link to a list that no longer exists leaves a blank white screen', fixedIn: 'phase 1' },
  'BUG-010': { title: 'Ranger: an Enchantment bought before Ranger stays at the old price while the list shows it at double', fixedIn: 'phase 1' },
  'BUG-009': { title: 'Opening a V8.6.4 martial list drops its Look The Part choices', fixedIn: 'phase 1' },
  'BUG-006': { title: 'Pressing the Add or Remove button that is already active switches to the other mode', fixedIn: 'phase 1' },
  'BUG-011': { title: 'Android 15 and newer: the top of the header buttons sits under the status bar and ignores taps', fixedIn: 'phase 4' },
  'BUG-012': { title: 'Juggernaut does not take away the Warrior\'s Harden', fixedIn: 'phase 2' },
}

/** Archetype checks in archetype-consistency.spec.ts that fail today, by `${archetype}:${check}`. */
export const ARCHETYPE_BUGS: Record<string, string> = {}

export function knownBug(id: string, note?: string) {
  const bug = KNOWN_BUGS[id]
  if (!bug) throw new Error(`Unknown bug id ${id}. Add it to e2e/helpers/known-bugs.ts and e2e/BUGS.md.`)
  test.info().annotations.push({ type: 'bug', description: `${id}: ${bug.title}${note ? ` (${note})` : ''}` })
  if (!bug.fixedIn && !process.env.E2E_STRICT) test.fail(true, `${id}: ${bug.title}`)
}

// Tests with generated inputs (random sequences) that fail today, by full test
// title, each with the bugs behind its failure. The file is written from a
// strict run by e2e/tools/triage.js and reviewed by hand.
const expectedFile = path.resolve(__dirname, '..', 'expected-failures.json')
const EXPECTED: Record<string, string[]> = fs.existsSync(expectedFile) ? JSON.parse(fs.readFileSync(expectedFile, 'utf8')) : {}

export function expectedFailure(testInfo: TestInfo) {
  const title = testInfo.titlePath.slice(1).join(' > ')
  const bugs = (EXPECTED[title] || []).filter(id => !KNOWN_BUGS[id]?.fixedIn)
  for (const id of bugs) testInfo.annotations.push({ type: 'bug', description: `${id}: ${KNOWN_BUGS[id]?.title ?? ''}` })
  if (bugs.length && !process.env.E2E_STRICT) test.fail(true, bugs.join(', '))
}
