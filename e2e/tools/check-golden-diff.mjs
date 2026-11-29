// Ties every changed line in e2e/golden to a change in the rules data.
//
// Usage: node e2e/tools/check-golden-diff.mjs [--before <git ref>] [--out <report.txt>]
//
// It loads src/appConstants.js as it is now and as it was at --before
// (default fix/phase-1-points), lists every ability entry, class table entry,
// archetype list and equipment entry that differs, and then reads
// `git diff <ref> -- e2e/golden`. A changed line counts as explained when it
// names an ability whose data changed, quotes an old or new value of such an
// ability, shows the rulebook version, or is a line of the V8.08 migration
// warning, or an equipment line that changed. Lines that are none of these are listed for a person to review,
// with the nearest line above them that names an ability, since a caster
// page's level totals sit under the spells that changed them.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..', '..')
const args = process.argv.slice(2)
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
const before = opt('--before', 'fix/phase-1-points')
const outPath = opt('--out')
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8')

async function load(source) {
  // The data file imports Capacitor for IS_APK. Replace that so the old copy loads from a temp folder.
  const text = source.replace(/^import \{ Capacitor \} from '@capacitor\/core'.*$/m, 'const Capacitor = { isNativePlatform: () => false }')
  const file = path.join(os.tmpdir(), `appConstants-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`)
  fs.writeFileSync(file, text)
  try { return await import(pathToFileURL(file).href) } finally { fs.unlinkSync(file) }
}
const now = await load(fs.readFileSync(path.join(repo, 'src', 'appConstants.js'), 'utf8'))
const then = await load(git('show', `${before}:src/appConstants.js`))

// ---------------------------------------------------------------- what changed in the data

const changedIds = new Set()
const byId = data => new Map(data.ALL_SPELLS.map(s => [s.id, s]))
const nowById = byId(now)
const thenById = byId(then)
for (const id of new Set([...nowById.keys(), ...thenById.keys()])) {
  if (JSON.stringify(nowById.get(id)) !== JSON.stringify(thenById.get(id))) changedIds.add(id)
}
// Entries in any table: an id whose entry differs anywhere it appears.
const entriesOf = data => {
  const out = new Map()
  const visit = (value, where) => {
    if (Array.isArray(value)) value.forEach((v, i) => visit(v, `${where}[${i}]`))
    else if (value && typeof value === 'object') {
      if (typeof value.id === 'number') {
        const key = `${where.replace(/\[\d+\]$/, '')}#${value.id}`
        out.set(key, [...(out.get(key) || []), JSON.stringify({ ...value, pickOne: undefined })])
      }
      for (const [k, v] of Object.entries(value)) visit(v, `${where}.${k}`)
    }
  }
  for (const [key, value] of Object.entries(data)) if (key !== 'ALL_SPELLS' && key !== 'PATCH_NOTES') visit(value, key)
  return out
}
const nowEntries = entriesOf(now)
const thenEntries = entriesOf(then)
for (const key of new Set([...nowEntries.keys(), ...thenEntries.keys()])) {
  if (JSON.stringify(nowEntries.get(key)) !== JSON.stringify(thenEntries.get(key))) changedIds.add(Number(key.split('#').pop()))
}
const changedClasses = new Set()
const equipmentValues = new Set()
for (const key of Object.keys(now).filter(k => k.endsWith('_EQUIPMENT'))) {
  if (JSON.stringify(now[key]) === JSON.stringify(then[key])) continue
  changedClasses.add(key)
  for (const data of [now[key], then[key]].filter(Boolean)) {
    for (const field of ['armor', 'shields', 'weapons']) if (data[field] !== (data === now[key] ? then[key] : now[key])?.[field]) equipmentValues.add(`${field}|${data[field]}`)
  }
}

const names = new Set()
const values = new Set()
for (const id of changedIds) {
  for (const spell of [nowById.get(id), thenById.get(id)].filter(Boolean)) {
    names.add(spell.name)
    for (const field of ['incantation', 'materials', 'effect', 'limitation', 'note']) {
      for (const piece of String(spell[field] ?? '').split('\n')) {
        const v = piece.replace(/^\s*>>/, '').replace(/\s+/g, '')
        if (v.length >= 12) values.add(v)
      }
    }
  }
}
const nameList = [...names].sort((a, b) => b.length - a.length)
const namesIn = line => nameList.filter(n => new RegExp(`(^|[^A-Za-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z]|$)`).test(line))

// ---------------------------------------------------------------- the snapshot diff

const MIGRATION = [/^This list was updated to the V8\.08 rulebook/, /^Got it$/, /^[A-Z][A-Za-z ,:]+ \((\d)(st|nd|rd|th) level\): /]
const VERSION = /V8\.7|V8\.08|Soupy|Spongy/
function reason(line) {
  const text = line.trim()
  if (!text) return 'blank line'
  if (VERSION.test(text)) return 'rulebook version'
  if (MIGRATION.some(re => re.test(text))) return 'V8.08 migration warning'
  const equipment = text.match(/^(Armor|Shields|Weapons): (.*)$/)
  if (equipment && equipmentValues.has(`${equipment[1].toLowerCase()}|${equipment[2]}`)) return 'equipment that changed'
  const found = namesIn(text)
  if (found.length) return `names ${found.slice(0, 3).join(', ')}`
  const squashed = text.replace(/\s+/g, '').replace(/^"[a-z]+":/, '').replace(/[",]+$/g, '').replace(/^"/, '')
  if (squashed.length >= 12 && [...values].some(v => v.includes(squashed) || squashed.includes(v))) return 'quotes changed ability text'
  return null
}

const files = git('diff', '--name-only', before, '--', 'e2e/golden').split('\n').filter(Boolean)
const untracked = git('ls-files', '--others', '--exclude-standard', '--', 'e2e/golden').split('\n').filter(Boolean)
const out = []
let changed = 0
let unexplained = 0
const readAt = (ref, file) => { try { return ref ? git('show', `${ref}:${file}`) : fs.readFileSync(path.join(repo, file), 'utf8') } catch { return '' } }
for (const file of [...files, ...untracked]) {
  const isNew = untracked.includes(file)
  if (isNew) {
    // A new test's first snapshot: there is nothing to compare with, so it is read whole by a person.
    out.push(`${file} (new): ${readAt(null, file).split(/\r?\n/).filter(Boolean).length} lines, a new snapshot to read whole`)
    continue
  }
  const diff = git('diff', '-U0', before, '--', file).split('\n')
  const newLines = readAt(null, file).split(/\r?\n/)
  const oldLines = readAt(before, file).split(/\r?\n/)
  let oldAt = 0
  let newAt = 0
  const open = []
  let count = 0
  for (const line of diff) {
    const h = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (h) { oldAt = Number(h[1]); newAt = Number(h[2]); continue }
    if (/^(diff|index|---|\+\+\+)/.test(line)) continue
    if (!/^[+-]/.test(line)) continue
    const sign = line[0]
    const text = line.slice(1)
    count++
    let why = reason(text)
    if (!why) {
      // Look up for the ability this line belongs to.
      const lines = sign === '+' ? newLines : oldLines
      let at = (sign === '+' ? newAt : oldAt) - 2
      for (let k = 0; k < 40 && at >= 0 && !why; k++, at--) {
        const found = namesIn(lines[at] || '')
        if (found.length) why = `under a line naming ${found[0]}`
      }
    }
    if (!why) { open.push(`${sign} ${text}`); unexplained++ }
    if (sign === '+') newAt++
    else oldAt++
  }
  changed += count
  if (count) out.push(`${file}${isNew ? ' (new)' : ''}: ${count} changed lines${open.length ? `, ${open.length} not tied to a data change` : ''}`)
  for (const l of open) out.push(`    ${l}`)
}

const header = [
  `Snapshot changes against ${before}: ${files.length + untracked.length} files, ${changed} changed lines, ${unexplained} not tied to a data change.`,
  `Data changes found: ${changedIds.size} ability or table entries (${[...names].length} names), equipment of ${changedClasses.size} classes.`,
  '',
]
const report = [...header, ...out].join('\n') + '\n'
if (outPath) { fs.writeFileSync(outPath, report); console.log(header.join('\n')) } else process.stdout.write(report)
