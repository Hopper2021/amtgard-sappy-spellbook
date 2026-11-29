// Shared reading of Playwright's JSON report.
const fs = require('fs')

/** Flattens a results.json into one row per test. Titles match testInfo.titlePath.slice(1).join(' > '). */
function readRows(file) {
  const report = JSON.parse(fs.readFileSync(file, 'utf8'))
  const rows = []
  const walk = (suite, path, fileName) => {
    for (const spec of suite.specs || []) {
      for (const t of spec.tests) {
        const result = t.results[t.results.length - 1] || {}
        const message = (result.errors || []).map(e => e.message || '').join('\n').replace(/\u001b\[[0-9;]*m/g, '')
        const attachment = name => {
          const a = (result.attachments || []).find(x => x.name === name)
          if (!a) return null
          if (a.body) return Buffer.from(a.body, 'base64').toString('utf8')
          return a.path && fs.existsSync(a.path) ? fs.readFileSync(a.path, 'utf8') : null
        }
        rows.push({
          file: fileName,
          title: [...path, spec.title].join(' > '),
          project: t.projectName,
          // outcome: expected | unexpected | flaky | skipped. status: what the last attempt did.
          outcome: t.status,
          status: result.status,
          expectedStatus: t.expectedStatus,
          bugs: (t.annotations || []).filter(a => a.type === 'bug').map(a => a.description),
          violations: [...message.matchAll(/\+\s+"([a-z-]+) at step (\d+):\s?([^\n]*?)",?\n/g)].map(m => ({ rule: m[1], step: Number(m[2]), detail: m[3] })),
          error: message.split('\n').find(line => line.trim()) || '',
          durationMs: result.duration || 0,
          attachment,
        })
      }
    }
    for (const child of suite.suites || []) walk(child, [...path, child.title], fileName)
  }
  // File names in a subfolder carry the OS's separator. Written with / so that
  // runs from Windows and from other systems compare.
  for (const suite of report.suites) walk(suite, [], suite.title.replace(/\\/g, '/'))
  return { rows, stats: report.stats, config: report.config }
}

module.exports = { readRows }
