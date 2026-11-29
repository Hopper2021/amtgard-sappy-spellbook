// Rules audit: compares the app's rules data (src/appConstants.js) with the
// Amtgard rulebook and lists every difference.
//
// Usage:
//   node e2e/tools/rules-audit.mjs --pdf <rulebook.pdf> [--rop <amtgard-rop checkout>] [--out <report.txt>]
//   node e2e/tools/rules-audit.mjs --rop <amtgard-rop checkout> [--out <report.txt>]
//   --app <file> --app-label <text> checks another copy of the data, --exceptions <file> another exceptions list.
//
// Sources:
//   --pdf  The official rulebook PDF. Read with `pdftotext -raw` (it ships with
//          Git for Windows; set PDFTOTEXT to use another copy). When given, the
//          PDF is the authority and every app text field also has to be found
//          in the PDF text word for word.
//   --rop  A checkout of https://github.com/baltinerdist/amtgard-rop, the
//          markdown conversion of the rulebook. With --pdf it is a cross-check
//          and the report lists where it differs from the PDF. Without --pdf it
//          is the source, which is how the app is checked against V8.7 (the
//          V8.7 PDF is not on hand; the markdown at commit 55842d4 is V8.7).
//
// What is compared, for every class:
//   - every ability the class uses: name, type, school, range (the class's
//     own range where the book gives one per class), incantation, materials,
//     effect, limitations and note
//   - caster tables: each level's spells with cost, max and frequency
//   - martial tables: each level's abilities with frequency and tags, the
//     Pick one / Pick two of three / Optional choices, Look The Part, equipment
//   - archetypes: every ability an app archetype grants has to appear, with
//     its frequency and tags, in that archetype's text
//
// Differences that are intended are listed in rules-audit-exceptions.json with
// a reason. The exit code is 1 when anything is left that is neither fixed nor
// listed there.
//
// Comparison ignores whitespace, curly versus straight quotes and en dashes
// versus hyphens. Everything else, punctuation included, has to match.

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..', '..')

// ---------------------------------------------------------------- arguments

const args = process.argv.slice(2)
const opt = name => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const pdfPath = opt('--pdf')
const ropDir = opt('--rop')
const outPath = opt('--out')
const jsonPath = opt('--json')
const appPath = opt('--app') || path.join(repo, 'src', 'appConstants.js')
const appLabel = opt('--app-label') || 'src/appConstants.js'
const exceptionsPath = opt('--exceptions') || path.join(here, 'rules-audit-exceptions.json')
if (!pdfPath && !ropDir) {
  console.error('Give --pdf <rulebook.pdf>, --rop <amtgard-rop checkout>, or both.')
  process.exit(2)
}

// ---------------------------------------------------------------- shared helpers

const CLASS_CODES = {
  Ap: 'Anti-Paladin', Ar: 'Archer', As: 'Assassin', Bn: 'Barbarian', Bd: 'Bard', Dr: 'Druid',
  He: 'Healer', Mk: 'Monk', Pa: 'Paladin', Sc: 'Scout', Wa: 'Warrior', Wi: 'Wizard',
}
const CODE_OF = Object.fromEntries(Object.entries(CLASS_CODES).map(([code, cls]) => [cls, code]))
const CODE_RE = Object.keys(CLASS_CODES).join('|')
const ORDINALS = { '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5, '6th': 6 }
const TEXT_FIELDS = ['incantation', 'materials', 'effect', 'limitation', 'note']

/** Whitespace collapsed, quotes and dashes unified. Null for empty. */
function clean(value) {
  if (value === null || value === undefined) return null
  const s = String(value)
    .replace(/[\u2018\u2019\u02bc\u2032]/g, "'")
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s === '' ? null : s
}
/** App text as the player reads it: a line that starts with ">>" is drawn indented. */
const appText = value => (typeof value === 'string' ? clean(value.replace(/^\s*>>/gm, '')) : clean(value))
/** For "is this text somewhere in the book": no whitespace at all. */
const squash = s => (clean(s) || '').replace(/\s+/g, '')
const lower = s => (clean(s) || '').toLowerCase()
/** Ability names as map keys. Some PDF headers drop spaces: "Equipment:Weapon,Short". */
const keyOfName = s => squash(s).toLowerCase()

/** Frequency as { amount, per, charge }, or null when there is none. */
function parseFrequency(text) {
  const s = clean(text)
  if (!s || s === '-') return null
  let m = s.match(/^(\d+) (Balls?|Arrows?) ?\/ ?(Unlimited|Charge x\d+)$/)
  if (m) return { amount: Number(m[1]), per: m[2].replace(/s$/, ''), charge: m[3] }
  m = s.match(/^(\d+)\/(Life|Refresh)(?: (Charge x\d+))?$/)
  if (m) return { amount: Number(m[1]), per: m[2], charge: m[3] || null }
  m = s.match(/^(Unlimited|Charge x\d+)$/)
  if (m) return { amount: null, per: null, charge: m[1] }
  return { unparsed: s }
}
function appFrequency(f) {
  if (!f || (f.amount == null && f.per == null && f.charge == null)) return null
  return { amount: f.amount ?? null, per: f.per ? String(f.per).replace(/s$/, '') : null, charge: f.charge ?? null }
}
function frequencyText(f) {
  if (!f) return '-'
  if (f.unparsed) return f.unparsed
  if (f.per === 'Ball' || f.per === 'Arrow') return `${f.amount} ${f.per}${f.amount === 1 ? '' : 's'} / ${f.charge}`
  const parts = []
  if (f.amount != null) parts.push(`${f.amount}/${f.per}`)
  if (f.charge) parts.push(f.charge)
  return parts.join(' ')
}
const sameFrequency = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Range per class from text such as "Self (Wa) Other (He)" or "Self (Wa), Other (Dr)". */
function rangeFor(range, cls) {
  const r = clean(range)
  if (!r || r === '-') return null
  const tagged = [...r.matchAll(new RegExp(`([^(),]+?) \\((${CODE_RE})\\)`, 'g'))]
  if (!tagged.length) return r
  const mine = tagged.find(m => m[2] === CODE_OF[cls])
  return mine ? clean(mine[1]) : r
}

// ---------------------------------------------------------------- the PDF

function findPdftotext() {
  if (process.env.PDFTOTEXT) return process.env.PDFTOTEXT
  for (const p of ['C:\\Program Files\\Git\\mingw64\\bin\\pdftotext.exe', 'C:\\Program Files\\Git\\usr\\bin\\pdftotext.exe']) {
    if (fs.existsSync(p)) return p
  }
  return 'pdftotext'
}

const FURNITURE = [/^(Magic and Abilities|martial Classes|Magic Users)$/, /^\d{2}-\d{2}-\d{4}$/, /^\d{1,3}$/, /^Amtgard 8 - /]
const isFurniture = line => FURNITURE.some(re => re.test(line))

/** Joins wrapped lines. A line ending in a hyphen joins the next without a space. */
function joinLines(lines) {
  let out = ''
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (!out) out = line
    else if (/[A-Za-z]-$/.test(out) && /^[A-Za-z]/.test(line)) out += line
    else if (/\d\/$/.test(out)) out += line // "2/" + "Life"
    else out += ' ' + line
  }
  return out
}

function readPdf(file) {
  const text = execFileSync(findPdftotext(), ['-raw', '-enc', 'UTF-8', '-q', file, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8')
  // The book puts narrow no-break spaces after some field codes ("L:\u202fCaster").
  const lines = text.replace(/\r/g, '').replace(/\f/g, '\n').replace(/[\u00a0\u2009\u202f]/g, ' ').split('\n').map(l => l.trim())
  const version = lines.find(l => /V\d+\.\d+ "/.test(l)) || lines.find(l => /V\d+\.\d+/.test(l)) || ''

  const classStart = {}
  for (let i = 0; i < lines.length - 1; i++) {
    for (const cls of Object.values(CLASS_CODES)) {
      if (lines[i] === cls && lines[i + 1].startsWith(`The ${cls} class`)) classStart[cls] = i
    }
  }
  const formatKey = lines.findIndex(l => l.startsWith('Abilities Format Key'))
  const magicItems = lines.findIndex((l, i) => i > formatKey && l === 'Amtgard 8 - Magic Items')
  const starts = Object.entries(classStart).sort((a, b) => a[1] - b[1])
  const classEnd = {}
  starts.forEach(([cls, start], i) => { classEnd[cls] = i + 1 < starts.length ? starts[i + 1][1] : formatKey })

  const isBlockStart = i => i + 1 < lines.length && lines[i + 1].startsWith('T: ') && !isFurniture(lines[i]) && lines[i] !== ''
  // Sidebars ("Did you Know?") are printed in the middle of some ability entries.
  const STOP = [/^(Did you Know\?|Discovering Answers)$/,/Abilities By Level$/, /^Class Abilities$/, /^Optional . Pick one:$/]

  function parseBlocks(from, to) {
    const blocks = []
    for (let i = from; i < to; i++) {
      if (!isBlockStart(i)) continue
      const header = lines[i]
      // "T: Verbal S: Sorcery R: Self". One V8.08 line has no space after "R:".
      const t = lines[i + 1].match(/^T:\s*(.+?)(?:\s+S:\s*(.+?))?(?:\s+R:\s*(.+))?$/)
      if (!t || t[1] === 'Type') continue
      // "Fireball Wi 4, Ap 6". One header in V8.08 ends in a stray comma ("Momentum Ar 6, Bn 6, Wa 6,").
      const codes = header.match(new RegExp(`\\s((?:(?:${CODE_RE}) \\d,? ?)+)$`))
      const block = {
        name: clean(codes ? header.slice(0, codes.index) : header),
        classes: codes ? [...codes[1].matchAll(new RegExp(`(${CODE_RE}) (\\d)`, 'g'))].map(m => ({ cls: CLASS_CODES[m[1]], level: Number(m[2]) })) : [],
        type: clean(t[1]), school: clean(t[2]), range: clean(t[3]),
        incantation: null, materials: null, effect: null, limitation: null, note: null,
        line: i,
      }
      const keyOf = { I: 'incantation', M: 'materials', E: 'effect', L: 'limitation', N: 'note' }
      const parts = {}
      let current = null
      for (let j = i + 2; j < to && !isBlockStart(j); j++) {
        const line = lines[j]
        if (isFurniture(line)) continue
        if (STOP.some(re => re.test(line))) break
        if (Object.values(classStart).includes(j)) break
        const f = line.match(/^([IMELN]):\s*(.*)$/)
        if (f) { current = keyOf[f[1]]; parts[current] = [f[2]]; continue }
        if (current) parts[current].push(line)
      }
      for (const [k, v] of Object.entries(parts)) block[k] = clean(joinLines(v))
      blocks.push(block)
      i += 1
    }
    return blocks
  }

  const master = new Map()
  for (const b of parseBlocks(formatKey + 1, magicItems > 0 ? magicItems : lines.length)) master.set(keyOfName(b.name), b)

  const classBlocks = {}
  const martial = {}
  const casterTables = {}
  for (const [cls, start] of Object.entries(classStart)) {
    const end = classEnd[cls]
    classBlocks[cls] = new Map(parseBlocks(start, end).map(b => [keyOfName(b.name), b]))
    const section = lines.slice(start, end)
    const labelledLines = label => {
      const i = section.findIndex(l => l.startsWith(label + ':'))
      if (i < 0) return null
      const out = [section[i].slice(label.length + 1).trim()]
      for (let j = i + 1; j < section.length; j++) {
        const l = section[j]
        if (isFurniture(l) || /^(Armor|Shields|Weapons|Look The Part|Garb|Examples):/.test(l) || /^(Class Abilities|Level Progression)$/.test(l) || isBlockStart(start + j) || /Abilities By Level$/.test(l) || /^Magic User:/.test(l)) break
        out.push(l)
      }
      return out
    }
    const labelled = label => { const l = labelledLines(label); return l ? clean(joinLines(l)) : null }
    const ltp = labelled('Look The Part')
    const ltpLines = labelledLines('Look The Part')
    const equipment = { armor: labelled('Armor'), shields: labelled('Shields'), weapons: labelled('Weapons') }
    const tableAt = lines.findIndex(l => l === `${cls} Abilities By Level`)
    if (tableAt >= 0) {
      const levels = {}
      let level = 0
      let inReminder = false
      for (let j = tableAt + 1; j < lines.length; j++) {
        const l = lines[j]
        if (isFurniture(l)) continue
        if (isBlockStart(j) || l === 'Class Abilities' || Object.values(classStart).includes(j) || /Abilities By Level$/.test(l)) break
        const m = l.match(/^(1st|2nd|3rd|4th|5th|6th) (.+)$/)
        if (m) { level = ORDINALS[m[1]]; levels[level] = [m[2]]; continue }
        const continues = /^(Charge |\(|\/ )/.test(l) || /^[a-z]/.test(l)
        if (l.startsWith('Reminder:')) { inReminder = true; continue }
        if (inReminder && continues) continue
        inReminder = false
        if (!level || !l) continue
        if (continues) levels[level][levels[level].length - 1] += ' ' + l
        else levels[level].push(l)
      }
      martial[cls] = { ltp, ltpLines, equipment, levels }
    } else {
      const rows = []
      let level = 0
      for (let j = start; j < end; j++) {
        const l = lines[j]
        const h = l.match(/^(1st|2nd|3rd|4th|5th|6th) Level$/)
        if (h) { level = ORDINALS[h[1]]; continue }
        if (level && !isFurniture(l)) rows.push({ level, text: l })
      }
      casterTables[cls] = { ltp, rows }
    }
  }
  return { kind: 'pdf', file, version, lines, master, classBlocks, martial, casterTables }
}

// ---------------------------------------------------------------- the markdown

function readMarkdown(dir) {
  let commit = ''
  try { commit = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD']).toString().trim() } catch {}
  const strip = s => s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/^> ?/gm, '')
    .replace(/^- /gm, '')
    .replace(/<br>/g, ' ')
  const fieldsOf = (body) => {
    const keyOf = { Type: 'type', School: 'school', Range: 'range', Incantation: 'incantation', Materials: 'materials', Effect: 'effect', Limitations: 'limitation', Limitation: 'limitation', Note: 'note', 'Available to': 'available' }
    const out = {}
    const re = /^\*\*([A-Za-z ]+):\*\* ?/gm
    const marks = [...body.matchAll(re)].filter(m => keyOf[m[1]])
    marks.forEach((m, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].index : body.length
      let text = body.slice(m.index + m[0].length, end)
      text = text.split(/\n---\n|\n#{1,3} /)[0]
      out[keyOf[m[1]]] = clean(strip(text))
    })
    return out
  }
  const toBlock = (name, f) => ({
    name: clean(name), type: f.type ?? null, school: f.school ?? null, range: f.range ?? null,
    incantation: f.incantation ?? null, materials: f.materials ?? null, effect: f.effect ?? null,
    limitation: f.limitation ?? null, note: f.note ?? null,
    classes: (f.available || '').split(/, */).map(x => x.match(/^(.+) (\d)$/)).filter(Boolean).map(m => ({ cls: m[1], level: Number(m[2]) })),
  })

  const master = new Map()
  const abilityDir = path.join(dir, 'rules', 'magic-and-abilities')
  for (const f of fs.readdirSync(abilityDir)) {
    if (!f.endsWith('.md') || f.startsWith('_') || f === 'INDEX.md') continue
    const t = fs.readFileSync(path.join(abilityDir, f), 'utf8').replace(/\r/g, '')
    const name = (t.match(/^# (.+)$/m) || [])[1]
    if (name) master.set(keyOfName(name), { ...toBlock(name, fieldsOf(t)), file: f })
  }

  const classBlocks = {}
  const martial = {}
  const casterTables = {}
  for (const cls of Object.values(CLASS_CODES)) {
    const file = path.join(dir, 'rules', 'classes', cls.toLowerCase() + '.md')
    if (!fs.existsSync(file)) continue
    const t = fs.readFileSync(file, 'utf8').replace(/\r/g, '')
    const label = l => { const m = t.match(new RegExp(`^(?:- )?\\*\\*${l}:\\*\\* (.+)$`, 'm')); return m ? clean(strip(m[1])) : null }
    const ltpBlock = t.match(/^(?:- )?\*\*Look The Part:\*\* (.+)\n((?: {2}- .+\n?)*)/m)
    const ltpLines = ltpBlock ? [clean(strip(ltpBlock[1])), ...ltpBlock[2].split('\n').map(l => clean(strip(l.trim()))).filter(Boolean)] : null
    const ltp = ltpLines ? clean(ltpLines.join(' ')) : null
    const equipment = { armor: label('Armor'), shields: label('Shields'), weapons: label('Weapons') }
    const blocks = new Map()
    const abilities = t.split(/^## Abilities$/m)[1]
    if (abilities) {
      for (const part of abilities.split(/^### /m).slice(1)) {
        const name = part.split('\n')[0]
        blocks.set(keyOfName(name), toBlock(name, fieldsOf('\n' + part)))
      }
    }
    classBlocks[cls] = blocks
    const byLevel = t.match(/### .*Abilities By Level\n\n\| Level \| Abilit(?:y|ies) \|\n\|[-| ]+\|\n((?:\|.*\|\n?)+)/)
    // Some V8.7 class files give the levels as a nested list instead of a table.
    const asList = !byLevel && t.match(/\*\*.*Abilities By Level\*\*\n\n((?:\s*- .+\n?)+)/)
    if (asList) {
      const levels = {}
      let level = 0
      for (const line of asList[1].split('\n')) {
        const h = line.match(/^- \*\*(1st|2nd|3rd|4th|5th|6th)\*\*\s*(.*)$/)
        if (h) { level = ORDINALS[h[1]]; levels[level] = h[2] ? [clean(strip(h[2]))] : []; continue }
        const e = line.match(/^\s+- (.+)$/)
        if (level && e) levels[level].push(clean(strip(e[1])))
      }
      martial[cls] = { ltp, ltpLines, equipment, levels }
    } else if (byLevel) {
      const levels = {}
      const done = new Set()
      let level = 0
      for (const row of byLevel[1].trim().split('\n')) {
        // "| 1st | A<br>B |", or in some V8.7 files "| 1st | A |" then "| | B |", or "A; Optional – Pick one: C; D".
        const m = row.match(/^\| (1st|2nd|3rd|4th|5th|6th)? ?\| (.*) \|$/)
        if (!m) continue
        if (m[1]) {
          level = ORDINALS[m[1]]
          if (done.has(level)) { level = 0; continue }
          done.add(level)
          levels[level] = []
        }
        if (!level) continue
        for (const item of m[2].split(/<br>|; /).map(s => clean(strip(s))).filter(Boolean)) {
          const g = item.match(/^(Optional . Pick one:|Pick one:|Pick two of three:)\s+(.+)$/)
          if (g) levels[level].push(g[1], g[2])
          else levels[level].push(item)
        }
      }
      for (const m of t.matchAll(/At (\d)(?:st|nd|rd|th) level, \*\*(.+?)\*\*\s*\n\n((?:- .+\n?)+)/g)) {
        const level = Number(m[1])
        levels[level] = [...(levels[level] || []), clean(m[2]), ...m[3].trim().split('\n').map(s => clean(strip(s)))]
      }
      martial[cls] = { ltp, ltpLines, equipment, levels }
    } else {
      const rows = []
      let level = 0
      for (const line of t.split('\n')) {
        const h = line.match(/^### (\d)(?:st|nd|rd|th) Level/)
        if (h) { level = Number(h[1]); continue }
        const r = line.match(/^\| (?!Name \||---)(.+) \|$/)
        if (level && r) rows.push({ level, cells: r[1].split(' | ').map(c => clean(strip(c))) })
      }
      casterTables[cls] = { ltp, rows }
    }
  }
  return { kind: 'markdown', dir, commit, master, classBlocks, martial, casterTables }
}

// ---------------------------------------------------------------- the app

const app = await import(pathToFileURL(appPath).href)
const byId = new Map(app.ALL_SPELLS.map(s => [s.id, s]))
const nameOf = id => byId.get(id)?.name ?? `#${id}`
const CASTER_TABLES = { Bard: app.BARD_SPELLS, Druid: app.DRUID_SPELLS, Healer: app.HEALER_SPELLS, Wizard: app.WIZARD_SPELLS }
const constName = name => name.toUpperCase().replace(/[^A-Z]/g, '')
const GROUPS = { base: null, pickOne: 'Pick one:', pickOneOfTwo: 'Pick one:', pickTwoOfThree: 'Pick two of three:', optionalPickOne: 'Optional - Pick one:' }

// ---------------------------------------------------------------- comparison

const primary = pdfPath ? readPdf(pdfPath) : readMarkdown(ropDir)
const secondary = pdfPath && ropDir ? readMarkdown(ropDir) : null
const book = primary

const knownNames = [...new Set([
  ...[...book.master.values()].map(b => b.name),
  ...Object.values(book.classBlocks).flatMap(m => [...m.values()].map(b => b.name)),
  ...app.ALL_SPELLS.map(s => clean(s.name)),
])].filter(Boolean).sort((a, b) => b.length - a.length)

/** Splits "Harden (Self) 1/Life (ex)" into its parts. */
function parseEntry(text) {
  const s = clean(text) || ''
  const name = knownNames.find(n => s === n || s.toLowerCase().startsWith(n.toLowerCase() + ' '))
  if (!name) return { name: null, raw: s }
  let rest = s.slice(name.length).trim()
  let range = null
  const r = rest.match(/^\((Self|Other|Touch|20'|50')\)\s*/)
  if (r) { range = r[1]; rest = rest.slice(r[0].length) }
  const tags = []
  let t
  while ((t = rest.match(/\s*\((ex|m|T|A|Ambulant|Swift)\)$/))) { tags.unshift(t[1]); rest = rest.slice(0, t.index) }
  rest = rest.replace(/^- /, '').trim()
  return { name, range, frequency: parseFrequency(rest), tags: tags.sort(), raw: s }
}
function appEntry(entry) {
  const spell = byId.get(entry.id)
  const tags = []
  if (entry.extraordinary) tags.push('ex')
  if (entry.magical) tags.push('m')
  if (entry.trait) tags.push('T')
  if (spell?.type === 'Archetype') tags.push('A')
  if (entry.ambulant) tags.push('Ambulant')
  if (entry.swift) tags.push('Swift')
  return { id: entry.id, name: clean(spell?.name), range: entry.range ?? spell?.range ?? null, frequency: appFrequency(entry.frequency), tags: tags.sort() }
}
// The book writes the tags in this order: Harden (Self) 1/Life (ex) (Ambulant)
const TAG_ORDER = ['ex', 'm', 'T', 'A', 'Ambulant', 'Swift']
const tagText = tags => [...tags].sort((a, b) => TAG_ORDER.indexOf(a) - TAG_ORDER.indexOf(b)).map(t => `(${t})`)
const entryText = (e, joiner = '') => [e.name, e.range ? `(${e.range})` : null, joiner || null, e.frequency ? frequencyText(e.frequency) : null, ...tagText(e.tags)].filter(Boolean).join(' ')

const findings = []
const add = (section, key, message, details = [], data = null) => findings.push({ section, key, message, details, data })

// Which ability entries each class uses, and what the book says for that class.
const usages = new Map() // id -> [{ cls, where, block, range }]
const use = (id, cls, where, range, appRange, trait = false, school = null) => {
  if (!usages.has(id)) usages.set(id, [])
  usages.get(id).push({ cls, where, range, appRange, trait: Boolean(trait), school })
}

// Caster tables
for (const [cls, table] of Object.entries(CASTER_TABLES)) {
  const bookTable = book.casterTables[cls]
  if (!bookTable) { add('Caster tables', `caster:${cls}:missing`, `${cls}: no table found in the book`); continue }
  const bookRows = bookTable.rows.map(r => {
    if (r.cells) {
      const [name, cost, max, freq, type, school, range] = r.cells
      return { level: r.level, name, cost: Number(cost), max: max === '-' ? null : Number(max), frequency: parseFrequency(freq), type, school, range }
    }
    const name = knownNames.find(n => r.text.toLowerCase().startsWith(n.toLowerCase() + ' '))
    // Lines that do not start with an ability name are headings or story text, not rows.
    if (!name) return null
    const m = r.text.slice(name.length).trim().match(/^(\d+) (\d+|-) (.+) (Verbal|Enchantment|Magic Ball|Magic-Ball|Meta-Magic|Trait|Archetype|Neutral) (\S+) (\S+)$/)
    if (!m) return { level: r.level, unparsed: r.text }
    return { level: r.level, name, cost: Number(m[1]), max: m[2] === '-' ? null : Number(m[2]), frequency: parseFrequency(m[3]), type: m[4], school: m[5], range: m[6] }
  }).filter(Boolean)
  for (const row of bookRows.filter(r => r.unparsed)) add('Caster tables', `caster:${cls}:L${row.level}:unparsed:${row.unparsed}`, `${cls} ${row.level}: book row not understood: ${row.unparsed}`)
  for (const level of table.levels) {
    const mine = level.spells.map(s => ({ ...s, name: clean(nameOf(s.id)) }))
    const theirs = bookRows.filter(r => r.level === level.level && !r.unparsed)
    for (const s of mine) {
      const b = theirs.find(r => lower(r.name) === lower(s.name))
      const where = `${cls} ${level.level}`
      if (!b) {
        const elsewhere = bookRows.find(r => !r.unparsed && lower(r.name) === lower(s.name))
        add('Caster tables', `caster:${cls}:${s.id}:level`, `${where}: ${s.name} (#${s.id}) is not on the book's ${cls} ${level.level} list${elsewhere ? `, the book has it at ${elsewhere.level}` : ''}`)
        continue
      }
      use(s.id, cls, where, b.range === '-' ? null : b.range, undefined, false, b.school === '-' ? null : b.school)
      if (s.cost !== b.cost) add('Caster tables', `caster:${cls}:${s.id}:cost`, `${where}: ${s.name} costs ${s.cost}, book ${b.cost}`)
      if ((s.max ?? null) !== b.max) add('Caster tables', `caster:${cls}:${s.id}:max`, `${where}: ${s.name} max ${s.max ?? '-'}, book ${b.max ?? '-'}`)
      if (!sameFrequency(appFrequency(s.frequency), b.frequency)) add('Caster tables', `caster:${cls}:${s.id}:frequency`, `${where}: ${s.name} frequency ${frequencyText(appFrequency(s.frequency))}, book ${frequencyText(b.frequency)}`)
      const spell = byId.get(s.id)
      const bookType = b.type === 'Magic-Ball' ? 'Magic Ball' : b.type
      if (clean(spell.type) !== bookType) add('Caster tables', `caster:${cls}:${s.id}:type`, `${where}: ${s.name} type ${spell.type}, book table ${b.type}`)
      if (clean(spell.school) !== clean(b.school)) add('Caster tables', `caster:${cls}:${s.id}:school`, `${where}: ${s.name} school ${spell.school}, book table ${b.school}`)
    }
    for (const b of theirs) {
      if (!mine.some(s => lower(s.name) === lower(b.name))) add('Caster tables', `caster:${cls}:L${level.level}:${b.name}:missing`, `${cls} ${level.level}: the book has ${b.name} (cost ${b.cost}, max ${b.max ?? '-'}, ${frequencyText(b.frequency)}), the app does not`)
    }
  }
}

// Martial tables
function compareEntries(where, keyBase, mine, theirs) {
  for (const a of mine) {
    const b = theirs.find(x => x.name && lower(x.name) === lower(a.name))
    if (!b) { add('Martial tables', `${keyBase}:${a.id}:extra`, `${where}: app has ${entryText(a)}, the book does not`); continue }
    const diffs = []
    if (!sameFrequency(a.frequency, b.frequency)) diffs.push(`frequency ${frequencyText(a.frequency)}, book ${frequencyText(b.frequency)}`)
    if (a.tags.join() !== b.tags.join()) diffs.push(`tags ${tagText(a.tags).join('') || 'none'}, book ${tagText(b.tags).join('') || 'none'}`)
    if (b.range && b.range !== a.range) diffs.push(`range ${a.range}, book (${b.range})`)
    if (diffs.length) add('Martial tables', `${keyBase}:${a.id}`, `${where}: ${a.name}: ${diffs.join('; ')}`)
  }
  for (const b of theirs) {
    if (!b.name) { add('Martial tables', `${keyBase}:unparsed:${b.raw}`, `${where}: book entry not understood: ${b.raw}`); continue }
    if (!mine.some(a => lower(a.name) === lower(b.name))) add('Martial tables', `${keyBase}:${b.name}:missing`, `${where}: the book has ${b.raw}, the app does not`)
  }
}

for (const cls of app.MARTIAL_CLASSES) {
  const list = app.MARTIAL_CLASS_SPELL_LISTS[cls]
  const bk = book.martial[cls]
  if (!bk) { add('Martial tables', `martial:${cls}:missing`, `${cls}: no table found in the book`); continue }
  for (const level of list.levels) {
    const bookLines = bk.levels[level.level] || []
    const bookGroups = { base: [] }
    let group = 'base'
    for (const l of bookLines) {
      const g = Object.entries(GROUPS).find(([k, v]) => v && clean(v) === clean(l) && k !== 'pickOneOfTwo')
      if (g) { group = g[0]; bookGroups[group] = []; continue }
      bookGroups[group].push(parseEntry(l))
    }
    const appGroups = {}
    for (const g of level.spells) {
      for (const [key, entries] of Object.entries(g)) {
        if (!Array.isArray(entries) || !(key in GROUPS)) continue
        const k = key === 'pickOneOfTwo' ? 'pickOne' : key
        appGroups[k] = [...(appGroups[k] || []), ...entries.map(appEntry)]
        for (const e of entries) {
          // "Harden (Self) 1/Life (ex)": a range in the class table is that class's range.
          const b = (bookGroups[k] || []).find(x => x.name && lower(x.name) === lower(nameOf(e.id)))
          use(e.id, cls, `${cls} ${level.level}`, b?.range ?? null, e.range, e.trait)
        }
      }
    }
    for (const k of new Set([...Object.keys(bookGroups), ...Object.keys(appGroups)])) {
      const mine = appGroups[k] || []
      const theirs = bookGroups[k] || []
      if (!mine.length && !theirs.length) continue
      compareEntries(`${cls} ${level.level}${GROUPS[k] ? ' ' + GROUPS[k] : ''}`, `martial:${cls}:L${level.level}:${k}`, mine, theirs)
    }
  }

  // Look The Part
  // "Insult 1/Life (m)", "Pick one:" followed by one entry a line, or
  // "Pick One Ability: A, B, C; 1 Arrow / Unlimited (ex)".
  const ltpLines = bk.ltpLines || []
  const shared = (bk.ltp || '').match(/^Pick one(?: Ability)?:\s*(.+?);\s*(.+)$/i)
  const ltpBook = /^Pick one:?$/i.test(ltpLines[0] || '')
    ? ltpLines.slice(1).map(parseEntry)
    : shared
      ? shared[1].split(/,\s*/).map(n => parseEntry(`${n} ${shared[2]}`))
      : bk.ltp ? [parseEntry(bk.ltp)] : []
  for (const e of list.lookThePartSpells || []) {
    const b = ltpBook.find(x => x.name && lower(x.name) === lower(nameOf(e.id)))
    use(e.id, cls, `${cls} Look The Part`, b?.range ?? null, e.range, e.trait)
  }
  compareEntries(`${cls} Look The Part`, `ltp:${cls}`, (list.lookThePartSpells || []).map(appEntry), ltpBook)

  // Equipment
  const eq = app[`${constName(cls)}_EQUIPMENT`]
  for (const k of ['armor', 'shields', 'weapons']) {
    if (!eq || clean(eq[k]) !== bk.equipment[k]) add('Equipment', `equipment:${cls}:${k}`, `${cls} ${k}: app ${eq ? JSON.stringify(eq[k]) : 'missing'}, book ${JSON.stringify(bk.equipment[k])}`)
  }
  if (eq?.lookThePart && clean(eq.lookThePart) !== clean(bk.ltp)) add('Equipment', `equipment:${cls}:lookThePart`, `${cls} Look The Part text: app ${JSON.stringify(clean(eq.lookThePart))}, book ${JSON.stringify(bk.ltp)}`)

  // Archetype grants
  for (const level of list.levels) {
    for (const g of level.spells) {
      for (const arch of g.optionalPickOne || []) {
        const name = nameOf(arch.id)
        const block = book.classBlocks[cls]?.get(keyOfName(name)) || book.master.get(keyOfName(name))
        const text = squash(block?.effect) + squash(block?.limitation)
        for (const suffix of ['_SPELLS', '_LOOKTHEPART_SPELL']) {
          const granted = app[`${constName(name)}${suffix}`]
          if (!Array.isArray(granted)) continue
          for (const e of granted.filter(x => x && typeof x.id === 'number')) {
            // "Gain Bear Strength (Self) 1/Life (ex)": a range in the archetype text is the range it grants.
            const escaped = nameOf(e.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const tag = clean([block?.effect, block?.limitation].filter(Boolean).join(' '))?.match(new RegExp(`${escaped} \\((Self|Other|Touch|20'|50')\\)`))
            use(e.id, cls, `${cls} ${name}`, tag ? tag[1] : null, e.range, e.trait)
            const a = appEntry(e)
            // "Gain Momentum Unlimited (ex)", or "Hold Person becomes 1/Life Charge x3 (m)".
            const variants = [entryText(a), entryText({ ...a, range: null }), entryText({ ...a, range: null }, 'becomes')]
            if (!variants.some(v => text.includes(squash(v)))) add('Archetypes', `archetype:${name}:${suffix}:${e.id}`, `${cls} ${name}: app grants "${entryText(a)}", not found in the book's ${name} text`, [`book: ${block ? clean([block.effect, block.limitation].filter(Boolean).join(' ')) : 'no block'}`])
          }
        }
      }
    }
  }
}

// Ability text, per class that uses the entry
for (const spell of app.ALL_SPELLS) {
  const uses = usages.get(spell.id) || []
  const master = book.master.get(keyOfName(spell.name))
  if (!uses.length) {
    // Entries no class table uses are only drawn for lists saved before versions were tracked.
    add('Abilities', `ability:${spell.id}:unused`, `#${spell.id} ${spell.name}: no class table uses it${master ? '' : ', and it is not in the book'}`)
    continue
  }
  const expected = {}
  const ranges = {}
  for (const u of uses) {
    const block = (u.cls && book.classBlocks[u.cls]?.get(keyOfName(spell.name))) || master
    if (!block) continue
    const want = { name: block.name, type: block.type === 'Magic-Ball' ? 'Magic Ball' : block.type, school: block.school ?? u.school ?? null, incantation: block.incantation, materials: block.materials, effect: block.effect, limitation: block.limitation, note: block.note }
    // A class that has the ability as a Trait (T) has it always on. The book: "Traits are always on,
    // and thus ignore any incantation requirement listed in an ability." The app shows these as type
    // Trait with no school, range, incantation or materials, so only the rules text is compared.
    if (u.trait) {
      for (const k of ['type', 'school', 'incantation', 'materials']) delete want[k]
    }
    for (const [k, v] of Object.entries(want)) {
      const key = JSON.stringify(v ?? null)
      expected[k] ||= {}
      expected[k][key] ||= []
      expected[k][key].push(u.where)
    }
    // Martial and archetype entries carry their own range; caster tables print the range per class.
    const wantRange = u.range ?? rangeFor(block.range, u.cls)
    const haveRange = u.appRange !== undefined ? clean(u.appRange) : clean(spell.range)
    if (!u.trait && (haveRange ?? null) !== (wantRange ?? null)) {
      const k = `${u.cls}|${haveRange}|${wantRange}`
      ranges[k] ||= { cls: u.cls, have: haveRange, want: wantRange, where: [], own: u.appRange !== undefined }
      ranges[k].where.push(u.where)
    }
  }
  if (!Object.keys(expected).length) {
    add('Abilities', `ability:${spell.id}:not-in-book`, `#${spell.id} ${spell.name}: not in the book (${uses.map(t => t.where).join(', ')})`)
    continue
  }
  for (const r of Object.values(ranges)) {
    add('Abilities', `ability:${spell.id}:range@${r.cls}`, `#${spell.id} ${spell.name} [range] (${r.where.join(', ')})${r.own ? ', from the class table entry' : ''}`, [`app : ${r.have}`, `book: ${r.want}`], { id: spell.id, field: 'range', value: r.want, where: r.where, own: r.own })
  }
  for (const [field, options] of Object.entries(expected)) {
    const appValue = field === 'name' ? clean(spell.name) : appText(spell[field])
    const entries = Object.entries(options)
    if (entries.length > 1) {
      add('Abilities', `ability:${spell.id}:${field}:shared`, `#${spell.id} ${spell.name} [${field}]: one app entry is shared by classes the book treats differently`, [`app : ${appValue}`, ...entries.map(([v, w]) => `book: ${JSON.parse(v)}  (${w.join(', ')})`)], { id: spell.id, field, options: entries.map(([v, w]) => ({ value: JSON.parse(v), where: w })) })
      continue
    }
    const want = JSON.parse(entries[0][0])
    const ok = field === 'name' ? squash(appValue) === squash(want) : (appValue ?? null) === (want ?? null)
    if (!ok) add('Abilities', `ability:${spell.id}:${field}`, `#${spell.id} ${spell.name} [${field}] (${entries[0][1].join(', ')})`, [`app : ${appValue}`, `book: ${want}`], { id: spell.id, field, value: want, where: entries[0][1] })
  }
}

// Every app text field, found word for word in the PDF
if (book.kind === 'pdf') {
  const whole = squash(joinLines(book.lines.filter(l => !isFurniture(l))))
  for (const spell of app.ALL_SPELLS) {
    if (!usages.has(spell.id)) continue
    for (const field of TEXT_FIELDS) {
      const v = appText(spell[field])
      if (v && !whole.includes(squash(v))) add('Found in the PDF', `pdf:${spell.id}:${field}`, `#${spell.id} ${spell.name} [${field}] is not in the PDF text word for word`, [`app : ${v}`])
    }
  }
}

// Where the markdown and the PDF disagree (the PDF wins)
const sourceNotes = []
if (secondary) {
  for (const [key, b] of book.master) {
    const m = secondary.master.get(key)
    if (!m) { sourceNotes.push(`${b.name}: in the PDF, not in the markdown`); continue }
    for (const f of ['type', 'school', 'range', ...TEXT_FIELDS]) {
      if (clean(b[f]) !== clean(m[f])) sourceNotes.push(`${b.name} [${f}]\n    pdf : ${b[f]}\n    md  : ${m[f]}`)
    }
  }
  for (const [key, m] of secondary.master) if (!book.master.has(key)) sourceNotes.push(`${m.name}: in the markdown, not in the PDF`)
}

// ---------------------------------------------------------------- report

const exceptions = fs.existsSync(exceptionsPath) ? JSON.parse(fs.readFileSync(exceptionsPath, 'utf8')) : {}
const open = findings.filter(f => !exceptions[f.key])
const excepted = findings.filter(f => exceptions[f.key])
const stale = Object.keys(exceptions).filter(k => !k.startsWith('_') && !findings.some(f => f.key === k))

const out = []
const sourceLine = book.kind === 'pdf'
  ? `PDF ${path.basename(book.file)} ("${book.version}")${secondary ? `, cross-checked with the markdown at ${secondary.commit}` : ''}`
  : `markdown rulebook at ${book.commit || book.dir}`
out.push(`Rules audit of ${appLabel} (${app.CURRENT_AMTGARD_VERSION_NAME}) against the ${sourceLine}`)
out.push(`${findings.length} differences: ${open.length} open, ${excepted.length} listed as intended in ${path.basename(exceptionsPath)}${stale.length ? `, ${stale.length} stale exceptions` : ''}.`)
out.push(`Abilities checked: ${usages.size} used by a class, ${app.ALL_SPELLS.length} in the app's master list, ${book.master.size} in the book's ability list.`)
const sections = ['Abilities', 'Caster tables', 'Martial tables', 'Archetypes', 'Equipment', 'Found in the PDF']
for (const section of sections) {
  const items = open.filter(f => f.section === section)
  if (!items.length) continue
  out.push('', `== ${section} (${items.length})`)
  for (const f of items) {
    out.push(`- ${f.message}`)
    for (const d of f.details) out.push(`    ${d}`)
    out.push(`    key: ${f.key}`)
  }
}
if (excepted.length) {
  out.push('', `== Intended differences (${excepted.length})`)
  for (const f of excepted) out.push(`- ${f.message}`, `    reason: ${exceptions[f.key]}`)
}
if (stale.length) out.push('', `== Exceptions that no longer match anything (${stale.length})`, ...stale.map(k => `- ${k}`))
if (secondary) out.push('', `== Where the markdown differs from the PDF, the PDF is used (${sourceNotes.length})`, ...sourceNotes.map(n => `- ${n}`))
const report = out.join('\n') + '\n'
if (jsonPath) fs.writeFileSync(jsonPath, JSON.stringify({ findings: open }, null, 1))
if (outPath) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
  fs.writeFileSync(outPath, report)
  console.log(out.slice(0, 3).join('\n'))
  console.log(`Report: ${outPath}`)
} else {
  process.stdout.write(report)
}
process.exit(open.length || stale.length ? 1 : 0)
