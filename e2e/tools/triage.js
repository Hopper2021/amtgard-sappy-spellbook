// Writes e2e/expected-failures.json from a strict run (E2E_STRICT=1) of the
// random-sequence tests: every failing sequence, with the bugs that explain it.
// Usage: node e2e/tools/triage.js <results.json>
// Review the printed table before committing the file. A rule that is not in
// RULE_BUGS means a failure nobody has explained yet, and the script stops.
const fs = require('fs')
const path = require('path')
const { readRows } = require('./lib')

// Which logged bug explains which broken rule (rules are listed in e2e/helpers/caster-run.ts).
const RULE_BUGS = {
  'points-on-wrong-level': 'BUG-001',
  'refused-affordable-spell': 'BUG-001',
  'accepted-unaffordable-spell': 'BUG-001',
  'overspent': 'BUG-001',
  'points-not-conserved': 'BUG-001',
  'empty-list-not-restored': 'BUG-001',
}
// Bugs that can also be in play when a sequence touches these abilities.
const ACTION_BUGS = [
  { bug: 'BUG-007', className: 'Healer', needs: [75, 114] }, // Heal and Priest
  { bug: 'BUG-010', className: 'Druid', needs: [121] }, // Ranger
]

const { rows } = readRows(process.argv[2])
const generated = rows.filter(r => r.file.startsWith('invariants-') && r.status !== 'passed' && r.status !== 'skipped')
const expected = {}
const unexplained = []
for (const row of generated) {
  const bugs = new Set()
  for (const v of row.violations) RULE_BUGS[v.rule] ? bugs.add(RULE_BUGS[v.rule]) : unexplained.push(`${row.title}: ${v.rule} (${v.detail})`)
  if (!row.violations.length) unexplained.push(`${row.title}: ${row.error}`)
  const actions = row.attachment('actions')
  if (actions) {
    const { config, actions: list } = JSON.parse(actions)
    for (const extra of ACTION_BUGS) if (config.className === extra.className && extra.needs.every(id => list.some(a => a.do === 'add' && a.id === id))) bugs.add(extra.bug)
  }
  expected[row.title] = [...bugs].sort()
  console.log(`${row.title}\n    ${[...bugs].sort().join(', ')}  <-  ${[...new Set(row.violations.map(v => v.rule))].join(', ')}`)
}
if (unexplained.length) {
  console.error(`\nUnexplained failures (${unexplained.length}):\n  ${unexplained.join('\n  ')}`)
  process.exit(1)
}
const out = path.resolve(__dirname, '..', 'expected-failures.json')
fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(expected).sort()), null, 1) + '\n')
console.log(`\n${Object.keys(expected).length} of ${rows.filter(r => r.file.startsWith('invariants-')).length} generated tests fail. Wrote ${out}`)
