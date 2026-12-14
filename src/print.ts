import { SavedSpellList } from './spellUses.ts'
import { CHARGE_INCANTATION, SWATCH, UseChip, UseModel, UseRow, buildUseModel, incantationLines } from './useModel.ts'
import { equipmentFor } from './equipment.ts'
import { spellData } from './components/SpellRules.tsx'

// Print mode: a list as a small reference card in black ink. The card is one
// HTML document, used for the preview, for printing on the website (from a
// hidden frame) and for printing in the Android app (the app's plugin loads
// it into its own WebView). The design is in outputs/use-and-print/design.md.

export type SizeKey = 'wallet' | '3x5' | '4x6' | 'half' | 'full'
export type PrintOptions = {
  size: SizeKey
  paper: 'letter' | 'a4'
  /** Cut the card out of a full sheet, or print straight on card-size paper. */
  output: 'cut' | 'card'
  /** What the card shows: 'auto' follows the size. */
  incantations: Show
  materials: Show
  kind: Show
  rules: Show
  /** The Charge incantation at the bottom, when anything has a Charge. */
  charge: boolean
  /** Uses as circles to tick, or as a number. */
  uses: 'circles' | 'number'
  textSize: 'auto' | 'smaller' | 'larger'
  /** One card on the sheet, or as many as fit. */
  copies: 'one' | 'fill'
  colour: boolean
}
export type Show = 'auto' | 'on' | 'off'

type Size = {
  name: string
  w: number
  h: number
  pad: number
  gap: number
  cols: number
  /** Largest text size, the smallest for one side, and the smallest for two sides (pt). */
  max: number
  soft: number
  hard: number
  inc: boolean
  mat: boolean
  kind: boolean
  effect: boolean
  /** How two sides sit on the sheet: next to each other, or one above the other. */
  pair: 'side' | 'down'
  compact?: boolean
  /** A half or full page, printed on plain paper with no cut marks. */
  whole?: boolean
}

// Sizes in inches, as the card is read.
const SIZES: Record<SizeKey, Size> = {
  wallet: { name: 'Wallet card', w: 3.5, h: 2, pad: 0.07, gap: 0.09, cols: 2, max: 8, soft: 6, hard: 5.5, inc: false, mat: false, kind: false, effect: false, pair: 'side', compact: true },
  '3x5': { name: '3 x 5 index card', w: 5, h: 3, pad: 0.12, gap: 0.12, cols: 2, max: 9.5, soft: 7, hard: 6, inc: true, mat: false, kind: false, effect: false, pair: 'down' },
  '4x6': { name: '4 x 6 index card', w: 6, h: 4, pad: 0.15, gap: 0.14, cols: 2, max: 10.5, soft: 7.5, hard: 6.5, inc: true, mat: true, kind: false, effect: false, pair: 'down' },
  half: { name: 'Half page', w: 8.5, h: 5.5, pad: 0.4, gap: 0.18, cols: 3, max: 11, soft: 8, hard: 7, inc: true, mat: true, kind: true, effect: false, pair: 'down', whole: true },
  full: { name: 'Full page', w: 8.5, h: 11, pad: 0.5, gap: 0.22, cols: 2, max: 11.5, soft: 8.5, hard: 7.5, inc: true, mat: true, kind: true, effect: true, pair: 'down', whole: true },
}
export const SIZE_ORDER: SizeKey[] = ['3x5', 'wallet', '4x6', 'half', 'full']
export const sizeName = (key: SizeKey) => SIZES[key].name

const PAPER = {
  letter: { w: 8.5, h: 11, css: '8.5in 11in' },
  a4: { w: 210 / 25.4, h: 297 / 25.4, css: '210mm 297mm' },
}

/** Letter in the Americas and the Philippines, where it is the usual paper; A4 elsewhere. */
export function defaultPaper(locale = typeof navigator !== 'undefined' ? navigator.language : 'en-US'): 'letter' | 'a4' {
  const region = (/[-_]([A-Za-z]{2})\b/.exec(locale || '') || [])[1]?.toUpperCase()
  const letter = ['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE', 'PR', 'GT', 'CR', 'SV', 'HN', 'NI', 'PA', 'DO', 'BO']
  if (!region) return 'letter'
  return letter.includes(region) ? 'letter' : 'a4'
}

export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  size: '3x5',
  paper: 'letter',
  output: 'cut',
  incantations: 'auto',
  materials: 'auto',
  kind: 'auto',
  rules: 'auto',
  charge: true,
  uses: 'circles',
  textSize: 'auto',
  copies: 'one',
  colour: false,
}

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

const CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
.page { position: relative; background: #fff; overflow: hidden; }
.page + .page { break-before: page; }
.face { position: relative; overflow: hidden; background: #fff; color: #000;
  font-family: 'Arial Narrow', 'Roboto Condensed', sans-serif-condensed, 'Helvetica Neue', Arial, sans-serif; line-height: 1.16; }
.face .pad { position: absolute; inset: var(--pad); display: flex; flex-direction: column; }
.face .hd { flex: none; display: flex; justify-content: space-between; gap: 1em; font-weight: 700; border-bottom: 0.5pt solid #000; padding-bottom: 0.15em; margin-bottom: 0.25em; white-space: nowrap; overflow: hidden; }
.face .hd span:first-child { overflow: hidden; text-overflow: ellipsis; }
.face .hd span:last-child { font-weight: 400; flex: none; }
.face .win { flex: 1; min-height: 0; overflow: hidden; position: relative; }
.face .flow { height: 100%; column-fill: auto; column-gap: var(--gap); column-count: var(--cols); }
.g { font-weight: 700; text-transform: uppercase; font-size: 0.86em; letter-spacing: .04em; border-bottom: 0.5pt solid #000; margin: 0.35em 0 0.2em; break-after: avoid; break-inside: avoid; }
.g:first-child { margin-top: 0; }
.g i { font-style: normal; font-weight: 400; text-transform: none; letter-spacing: 0; }
.r { break-inside: avoid; padding-left: 0.9em; text-indent: -0.9em; margin-bottom: 0.12em; }
.r b { font-weight: 700; }
.r .tk { white-space: nowrap; margin-right: 0.25em; }
.r .tk u { text-decoration: none; display: inline-block; width: 0.62em; height: 0.62em; border: 0.5pt solid #000; border-radius: 50%; margin-right: 0.12em; vertical-align: -0.02em; text-indent: 0; }
.r .tk u:nth-child(5n) { margin-right: 0.35em; }
.r .n { font-weight: 700; margin-right: 0.3em; }
.r .last { text-decoration: underline; text-decoration-thickness: 0.4pt; text-underline-offset: 0.12em; }
.r .ex { display: block; text-indent: 0; font-size: 0.92em; }
.r.run { padding-left: 0; text-indent: 0; }
.ft { break-inside: avoid; border-top: 0.5pt solid #000; margin-top: 0.4em; padding-top: 0.2em; font-size: 0.9em; }
.sq { display: none; width: 0.6em; height: 0.6em; border: 0.5pt solid #000; margin-right: 0.2em; vertical-align: -0.02em; text-indent: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sq.round { border-radius: 50%; }
body.colour .sq { display: inline-block; }
body.colour .g.life { border-bottom: 1.2pt solid #2b8a3e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body.colour .g.refresh { border-bottom: 1.2pt solid #1c7ed6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body.number .r .tk { display: none; }
body:not(.number) .r .n.alt { display: none; }
.sheet .place { position: absolute; left: 0.5in; top: 0.55in; }
.sheet .pair { position: relative; display: flex; }
.sheet .pair.down { flex-direction: column; }
.sheet .fold { flex: none; }
.sheet .pair.side .fold { width: 0; border-left: 0.5pt dashed #000; }
.sheet .pair.down .fold { height: 0; border-top: 0.5pt dashed #000; }
.sheet .mark { position: absolute; border: 0 solid #000; }
.sheet .how { position: absolute; left: 0.75in; top: 0.2in; font: 7pt Arial, sans-serif; color: #000; }
.sheet.whole .place { left: 0; top: 0; }
`

/** The on-screen preview: each side of the card on its own, with a shadow round it. */
const PREVIEW_CSS = `
html, body { background: transparent; }
.page { margin: 0 0 24px; box-shadow: 0 1px 6px rgba(0,0,0,.35); }
.page + .page { break-before: auto; }
`

type Content = { inc: boolean; mat: boolean; kind: boolean; effect: boolean; charge: boolean; compact: boolean }

function swatches(materials: string | null | undefined) {
  if (!materials) return ''
  const found = materials.toLowerCase().match(/blue|brown|purple|white|yellow|red|gray|green|black/g) || []
  const round = /ball/i.test(materials)
  return found.map(c => `<span class="sq ${round ? 'round' : ''}" style="background:${SWATCH[c]}"></span>`).join('')
}

function incText(text: string | null | undefined) {
  const lines = incantationLines(text)
  if (lines.length <= 1) return esc(lines[0] || '')
  return lines.map((line, i) => (i === lines.length - 1 ? `<span class="last">${esc(line)}</span>` : esc(line))).join(' ')
}

const tagText = (tags: string[]) => tags.map(t => (t === 'ex' || t === 'm' || t === 'T' ? `(${t})` : t)).join(' ')

function rulesHtml(id: number) {
  const spell = spellData(id)
  if (!spell) return ''
  let h = ''
  if (spell.effect) h += `<span class="ex">E: ${esc(spell.effect.replace(/\n>>\s*/g, ' ').replace(/\n/g, ' '))}</span>`
  if (spell.limitation) h += `<span class="ex">L: ${esc(spell.limitation.replace(/\n/g, ' '))}</span>`
  if (spell.note) h += `<span class="ex">N: ${esc(spell.note.replace(/\n/g, ' '))}</span>`
  return h
}

function rowHtml(row: UseRow, c: Content) {
  const lead = `<span class="tk">${'<u></u>'.repeat(row.full)}</span><span class="n alt">${row.full}</span>`
  const bits: string[] = []
  if (row.tags.length) bits.push(esc(tagText(row.tags)))
  if (row.range) bits.push(esc(row.range))
  if (row.charge) bits.push(`Charge x${row.charge}`)
  if (c.kind && row.type) bits.push(esc([row.type, row.school && row.school !== 'Neutral' ? row.school : null].filter(Boolean).join(', ')))
  if (c.mat && row.materials) bits.push(swatches(row.materials) + esc(row.materials.toLowerCase()))
  let h = `<div class="r">${lead}<b>${esc(row.name)}</b>${bits.length ? ` ${bits.join(', ')}` : ''}`
  if (c.inc && row.incantation) h += ` ${incText(row.incantation)}`
  if (c.effect) h += rulesHtml(row.id)
  return `${h}</div>`
}

function chipHtml(chip: UseChip, c: Content) {
  const spell = spellData(chip.id)
  const carried = chip.kind === 'ball' || chip.kind === 'arrow'
  const lead = carried ? `<span class="n">${chip.carry}</span>` : ''
  const bits: string[] = []
  if (chip.tags.length) bits.push(esc(tagText(chip.tags)))
  if (chip.kind === 'unlimited') bits.push('Unlimited')
  if (chip.kind === 'charge' && chip.count.charge) bits.push(`Charge x${chip.count.charge}`)
  if (spell?.range && chip.kind !== 'always') bits.push(esc(spell.range))
  if (chip.kind === 'ball') bits.push(swatches(spell?.materials) + esc((spell?.materials || '').replace(/ Magic Ball/i, ' ball').toLowerCase()))
  if (c.kind && spell?.type && chip.kind !== 'always') bits.push(esc([spell.type, spell.school && spell.school !== 'Neutral' ? spell.school : null].filter(Boolean).join(', ')))
  if (c.mat && spell?.materials && chip.kind !== 'ball') bits.push(swatches(spell.materials) + esc(spell.materials.toLowerCase()))
  const name = chip.detail ? `${chip.name}: ${chip.detail}` : chip.name
  let h = `<div class="r">${lead}<b>${esc(name)}</b>${bits.length ? ` ${bits.join(', ')}` : ''}`
  if (c.inc && spell?.incantation && chip.kind !== 'always') h += ` ${incText(spell.incantation)}`
  if (c.effect) h += rulesHtml(chip.id)
  return `${h}</div>`
}

function flowHtml(model: UseModel, equipment: ReturnType<typeof equipmentFor> | null, c: Content) {
  const group = (rows: UseRow[], cls: string, title: string, sub: string) =>
    rows.length ? `<div class="g ${cls}">${title} <i>${sub}</i></div>${rows.map(row => rowHtml(row, c)).join('')}` : ''
  let h = group(model.life, 'life', 'Per Life', 'back when you respawn') + group(model.refresh, 'refresh', 'Per Refresh', 'back on a Refresh')
  const balls = model.chips.filter(chip => chip.kind === 'ball')
  const free = model.chips.filter(chip => chip.kind === 'arrow' || chip.kind === 'unlimited')
  const always = model.chips.filter(chip => chip.kind === 'always' || chip.kind === 'charge')
  const equipmentLine = equipment
    ? `<div class="r run"><b>Armor</b> ${esc(equipment.armor)}. <b>Shields</b> ${esc(equipment.shields)}. <b>Weapons</b> ${esc(equipment.weapons)}.</div>`
    : ''
  if (c.compact && !c.inc) {
    const colour = (chip: UseChip) => (spellData(chip.id)?.materials || '').replace(/ Magic Ball/i, '').toLowerCase()
    if (balls.length) h += `<div class="g">Magic balls <i>carry this many</i></div><div class="r run">${balls.map(chip => `${chip.carry} <b>${esc(chip.name)}</b> ${swatches(spellData(chip.id)?.materials)}${esc(colour(chip))}`).join(', ')}</div>`
    if (free.length) h += `<div class="g">No limit</div><div class="r run">${free.map(chip => `${chip.kind === 'arrow' ? `${chip.carry} ` : ''}<b>${esc(chip.name)}</b>`).join(', ')}</div>`
    if (always.length || equipment) h += `<div class="g">Always on</div>`
    if (always.length) h += `<div class="r run">${always.map(chip => `<b>${esc(chip.detail ? `${chip.name}: ${chip.detail}` : chip.name)}</b>${chip.tags.includes('T') ? ' (T)' : ''}`).join(', ')}</div>`
    return h + equipmentLine + chargeFooter(model, c)
  }
  if (balls.length) h += `<div class="g">Magic balls <i>carry this many</i></div>${balls.map(chip => chipHtml(chip, c)).join('')}`
  if (free.length) h += `<div class="g">No limit</div>${free.map(chip => chipHtml(chip, c)).join('')}`
  if (always.length || equipment) h += `<div class="g">Always on</div>${always.map(chip => chipHtml(chip, c)).join('')}${equipmentLine}`
  return h + chargeFooter(model, c)
}

const hasCharge = (model: UseModel) => [...model.life, ...model.refresh].some(row => row.charge) || model.chips.some(chip => chip.count.charge)

function chargeFooter(model: UseModel, c: Content) {
  if (!c.charge || !hasCharge(model)) return ''
  return `<div class="ft"><b>Charge:</b> say this the number of times shown to get one use back: "${esc(CHARGE_INCANTATION.join(' '))}"</div>`
}

function faceHtml(size: Size, list: SavedSpellList, flow: string, side: number, pt: number | null) {
  const title = `${list.class} ${list.maxLevel ?? list.levels.length}, ${list.name}${list.lookThePart ? ', Look The Part' : ''}${side === 2 ? ' (side 2)' : ''}`
  const style = `width:${size.w}in;height:${size.h}in;--pad:${size.pad}in;--gap:${size.gap}in;--cols:${size.cols}${pt ? `;font-size:${pt}pt` : ''}`
  const shift = side === 2 ? ` style="transform:translateX(calc(-100% - ${size.gap}in))"` : ''
  return `<div class="face" style="${style}"><div class="pad"><div class="hd"><span>${esc(title)}</span><span>Amtgard ${esc(list.version || '')}</span></div><div class="win"><div class="flow"${shift}>${flow}</div></div></div></div>`
}

function marks(w: number, h: number) {
  // Corner marks just outside the card: 0.14 in long, 0.5 pt thick, 0.04 in off the corner.
  const len = 0.14
  const off = 0.04
  let out = ''
  for (const [x, sx] of [[0, -1], [w, 1]]) {
    for (const [y, sy] of [[0, -1], [h, 1]]) {
      out += `<span class="mark" style="left:${sx < 0 ? x - off - len : x + off}in;top:calc(${y}in - 0.25pt);width:${len}in;height:0;border-top-width:0.5pt"></span>`
      out += `<span class="mark" style="left:calc(${x}in - 0.25pt);top:${sy < 0 ? y - off - len : y + off}in;width:0;height:${len}in;border-left-width:0.5pt"></span>`
    }
  }
  return out
}

function documentHtml(body: string, bodyClass: string, pageCss: string, extraCss = '') {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Swiftgard</title><style>${pageCss}${CSS}${extraCss}</style></head><body class="${bodyClass}">${body}</body></html>`
}

export type Fit = { pt: number; sides: 1 | 2; ok: boolean }

/** Picks the text size: the largest that fits one side, then two sides, without going under the size's floors. */
function fitText(html: string, size: Size): Fit {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:1200px;border:0;visibility:hidden'
  document.body.appendChild(frame)
  try {
    const doc = frame.contentDocument!
    doc.open()
    doc.write(html)
    doc.close()
    const face = doc.querySelector<HTMLElement>('.face')!
    const flow = face.querySelector<HTMLElement>('.flow')!
    const win = face.querySelector<HTMLElement>('.win')!
    const oneSide = () => flow.scrollWidth <= win.clientWidth + 1
    const twoSides = () => flow.scrollWidth <= win.clientWidth * 2 + size.gap * 96 + 1
    const set = (pt: number) => {
      face.style.fontSize = `${pt}pt`
    }
    for (let pt = size.max; pt >= size.soft - 0.001; pt -= 0.25) {
      set(pt)
      if (oneSide()) return { pt, sides: 1, ok: true }
    }
    for (let pt = size.max; pt >= size.hard - 0.001; pt -= 0.25) {
      set(pt)
      if (twoSides()) return { pt, sides: 2, ok: true }
    }
    return { pt: size.hard, sides: 2, ok: false }
  } finally {
    frame.remove()
  }
}

export type PrintJob = {
  /** The document to print. */
  html: string
  /** The card's sides on their own, for the screen. */
  preview: string
  fit: Fit
  /** The size of one side of the card, in inches, and how many sides. */
  card: { w: number; h: number }
  sides: number
  /** The size of each printed page, in inches, and how many pages. */
  page: { w: number; h: number }
  pages: number
  /** How many copies of the card are on the sheet. */
  copies: number
  /** What the card shows, for the line under the size. */
  shows: string[]
  /** The paper the app's print dialog should start with. */
  media: 'letter' | 'a4' | 'wallet' | '3x5' | '4x6'
  sizeName: string
}

export function buildPrintJob(list: SavedSpellList, options: PrintOptions): PrintJob {
  const model = buildUseModel(list)
  const equipment = model.martial ? equipmentFor(list) : null
  const paper = PAPER[options.paper]
  const base = SIZES[options.size]
  let size: Size = base.whole ? { ...base, w: paper.w, h: options.size === 'half' ? paper.h / 2 : paper.h } : base
  // Smaller starts lower; larger starts higher and will not go as small.
  if (options.textSize === 'smaller') size = { ...size, max: size.max - 1.5 }
  if (options.textSize === 'larger') size = { ...size, max: size.max + 1.5, soft: size.soft + 1, hard: size.hard + 1 }
  const shown = (choice: Show, byDefault: boolean) => (choice === 'auto' ? byDefault : choice === 'on')
  const c: Content = {
    inc: shown(options.incantations, size.inc),
    mat: shown(options.materials, size.mat),
    kind: shown(options.kind, size.kind),
    effect: shown(options.rules, size.effect),
    charge: options.charge,
    compact: !!size.compact,
  }
  const flow = flowHtml(model, equipment, c)
  const bodyClass = [options.colour ? 'colour' : '', options.uses === 'number' ? 'number' : ''].filter(Boolean).join(' ')
  const fit = fitText(documentHtml(faceHtml(size, list, flow, 1, null), bodyClass, ''), size)

  const face = (side: number) => faceHtml(size, list, flow, side, fit.pt)
  const onCards = options.output === 'card' && !size.whole
  let body = ''
  let page = { w: paper.w, h: paper.h }
  let pages = 1
  let copies = 1
  if (onCards) {
    page = { w: size.w, h: size.h }
    pages = fit.sides
    for (let side = 1; side <= fit.sides; side++) body += `<div class="page" style="width:${size.w}in;height:${size.h}in">${face(side)}</div>`
  } else if (size.whole && options.size === 'full' && fit.sides === 2) {
    pages = 2
    for (let side = 1; side <= 2; side++) body += `<div class="page sheet whole" style="width:${paper.w}in;height:${paper.h}in"><div class="place">${face(side)}</div></div>`
  } else {
    const two = fit.sides === 2
    const pairW = size.pair === 'side' && two ? size.w * 2 : size.w
    const pairH = size.pair === 'down' && two ? size.h * 2 : size.h
    const pair = `<div class="pair ${size.pair}">${face(1)}${two ? `${size.whole ? '' : '<div class="fold"></div>'}${face(2)}` : ''}</div>`
    const how = size.whole ? '' : `<div class="how">${esc(size.name)}. Cut on the corner marks.${two ? ' Fold on the dashed line.' : ''}</div>`
    let placed = `<div class="place">${pair}${size.whole ? '' : marks(pairW, pairH)}</div>`
    if (!size.whole && options.copies === 'fill') {
      // As many as fit inside half-inch margins, 0.4 in apart so the corner marks do not touch.
      const gap = 0.4
      const across = Math.max(1, Math.floor((paper.w - 1 + gap) / (pairW + gap)))
      const down = Math.max(1, Math.floor((paper.h - 1.05 + gap) / (pairH + gap)))
      placed = ''
      for (let row = 0; row < down; row++) {
        for (let col = 0; col < across; col++) {
          placed += `<div class="place" style="left:${0.5 + col * (pairW + gap)}in;top:${0.55 + row * (pairH + gap)}in">${pair}${marks(pairW, pairH)}</div>`
        }
      }
      copies = across * down
    }
    body = `<div class="page sheet${size.whole ? ' whole' : ''}" style="width:${paper.w}in;height:${paper.h}in">${placed}${how}</div>`
  }
  const pageCss = `@page { size: ${page.w}in ${page.h}in; margin: 0; }\n`
  const shows = ['names', 'uses', 'range']
  if (c.mat) shows.push('materials')
  if (c.kind) shows.push('type and school')
  if (c.inc) shows.push('incantations')
  if (c.effect) shows.push('rules text')
  if (c.charge && hasCharge(model)) shows.push('the Charge line')
  let sidesHtml = ''
  for (let side = 1; side <= fit.sides; side++) sidesHtml += `<div class="page" style="width:${size.w}in;height:${size.h}in">${face(side)}</div>`
  return {
    html: documentHtml(body, bodyClass, pageCss),
    preview: documentHtml(sidesHtml, bodyClass, '', PREVIEW_CSS),
    fit,
    card: { w: size.w, h: size.h },
    sides: fit.sides,
    page,
    pages,
    copies,
    shows,
    media: onCards ? (options.size as 'wallet' | '3x5' | '4x6') : options.paper,
    sizeName: size.name,
  }
}

/** Prints on the website: the browser's print dialog for a hidden frame holding the card. */
export function printInBrowser(job: PrintJob) {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(job.html)
  doc.close()
  const remove = () => setTimeout(() => frame.remove(), 1000)
  frame.contentWindow!.addEventListener('afterprint', remove)
  frame.contentWindow!.focus()
  frame.contentWindow!.print()
  // Some browsers return from print() before the dialog closes and never fire afterprint.
  setTimeout(() => frame.isConnected && frame.remove(), 60_000)
}
