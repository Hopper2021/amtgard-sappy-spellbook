// Turns a Playwright results.json into a short report and a compact outcome list.
// Usage: node e2e/tools/summarize.js <results.json> <outDir> [label]
const fs = require('fs')
const path = require('path')
const { readRows } = require('./lib')

const [resultsFile, outDir, label = 'run'] = process.argv.slice(2)
const { rows, stats } = readRows(resultsFile)
fs.mkdirSync(outDir, { recursive: true })

const kind = r =>
  r.status === 'skipped' ? 'skipped' : r.outcome === 'flaky' ? 'flaky' : r.outcome === 'unexpected' ? (r.expectedStatus === 'failed' ? 'unexpected pass' : 'unexpected failure') : r.expectedStatus === 'failed' ? 'known bug' : 'pass'
const count = k => rows.filter(r => kind(r) === k).length

const byBug = {}
for (const r of rows.filter(r => kind(r) === 'known bug')) for (const bug of r.bugs.length ? r.bugs : ['(no bug recorded)']) (byBug[bug] ??= []).push(r)
const byFile = {}
for (const r of rows) {
  const f = (byFile[r.file] ??= { pass: 0, 'known bug': 0, other: 0 })
  const k = kind(r)
  f[k === 'pass' || k === 'known bug' ? k : 'other']++
}

const lines = [
  `# Test report: ${label}`,
  '',
  `Started ${stats.startTime}. Wall time ${(stats.duration / 60000).toFixed(1)} min.`,
  '',
  '| Result | Tests |',
  '| --- | --- |',
  `| Pass | ${count('pass')} |`,
  `| Fails because of a logged bug | ${count('known bug')} |`,
  `| Unexpected failure | ${count('unexpected failure')} |`,
  `| Passes although a logged bug says it should fail | ${count('unexpected pass')} |`,
  `| Flaky | ${count('flaky')} |`,
  `| Skipped | ${count('skipped')} |`,
  `| Total | ${rows.length} |`,
  '',
  '## By file',
  '',
  '| File | Pass | Logged bug | Other |',
  '| --- | --- | --- | --- |',
  ...Object.entries(byFile).map(([file, f]) => `| ${file} | ${f.pass} | ${f['known bug']} | ${f.other} |`),
  '',
  '## Tests failing because of a logged bug',
  '',
  ...Object.entries(byBug)
    .sort()
    .flatMap(([bug, list]) => [`### ${bug}`, '', `${list.length} tests`, '', ...list.map(r => `- ${r.file}: ${r.title}`), '']),
]
const problems = rows.filter(r => ['unexpected failure', 'unexpected pass', 'flaky'].includes(kind(r)))
if (problems.length) lines.push('## Needs attention', '', ...problems.map(r => `- ${kind(r)}: ${r.file}: ${r.title}\n  ${r.error}`), '')

fs.writeFileSync(path.join(outDir, 'summary.md'), lines.join('\n') + '\n')
fs.writeFileSync(
  path.join(outDir, 'outcomes.json'),
  JSON.stringify(Object.fromEntries(rows.map(r => [`${r.file} > ${r.title}`, { result: kind(r), bugs: r.bugs.map(b => b.split(':')[0]), violations: [...new Set(r.violations.map(v => v.rule))] }]).sort()), null, 1) + '\n',
)
console.log(lines.slice(0, 14).join('\n'))
process.exit(problems.length ? 1 : 0)
