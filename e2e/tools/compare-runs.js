// Compares two runs test by test.
// Usage: node e2e/tools/compare-runs.js <before outcomes.json> <after outcomes.json>
// Each difference is one of: a logged bug that now passes (expected once its
// fix lands), a test that broke, or a test that was added or removed. Exit
// code 1 when anything broke or changed without a bug to explain it.
const fs = require('fs')
const [beforeFile, afterFile] = process.argv.slice(2)
const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'))
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'))

const fixed = []
const broke = []
const changed = []
for (const [title, b] of Object.entries(before)) {
  const a = after[title]
  if (!a) continue
  if (a.result === b.result && JSON.stringify(a.violations) === JSON.stringify(b.violations)) continue
  if (b.result === 'known bug' && a.result === 'pass') fixed.push(`${title}  [${b.bugs.join(', ')}]`)
  else if (a.result === 'pass' || a.result === 'known bug') changed.push(`${title}: ${b.result} (${b.violations.join(', ') || '-'}) -> ${a.result} (${a.violations.join(', ') || '-'})`)
  else broke.push(`${title}: ${b.result} -> ${a.result}`)
}
const added = Object.keys(after).filter(t => !(t in before))
const removed = Object.keys(before).filter(t => !(t in after))

const section = (name, list) => (list.length ? `${name} (${list.length})\n${list.map(l => `  ${l}`).join('\n')}\n` : `${name} (0)\n`)
console.log(section('Fixed: failed with a logged bug before, passes now', fixed))
console.log(section('Broke', broke))
console.log(section('Changed in another way', changed))
console.log(section('Added tests', added))
console.log(section('Removed tests', removed))
console.log(`Same result in both runs: ${Object.keys(before).length - fixed.length - broke.length - changed.length - removed.length} of ${Object.keys(before).length}`)
process.exit(broke.length || changed.length || removed.length ? 1 : 0)
