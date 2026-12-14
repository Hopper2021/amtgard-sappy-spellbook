import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import './UseMode.css'
import { SavedSpellList } from '../spellUses.ts'
import {
  CHARGE_INCANTATION,
  SWATCH,
  UseChip,
  UseRow,
  incantationCue,
  incantationLines,
  saysOnlyItsName,
  strips,
  buildUseModel,
} from '../useModel.ts'
import { ListCounts, countsFor, looksLikeAnOldGame, saveCounts, setOpenUseList } from '../useCounts.ts'
import {
  UseOptions,
  clearListUseOptions,
  listHasOwnUseOptions,
  setListUseOption,
  useOptions,
  listUseOptions,
} from '../options.ts'
import { equipmentFor } from '../equipment.ts'
import { spellData, SpellRulesText } from './SpellRules.tsx'
import { onBackButton } from '../backButton.ts'
import { setStatusBarOnPage } from '../nativeApp.ts'
import { buzz, keepScreenOn, showOverLockScreen } from '../device.ts'

// Use mode: one screen for a fight, with no edit controls. Per Life abilities
// are on the left above Respawn, per Refresh on the right above Refresh. A tap
// on a row opens it with a bar over the row, and a tap on the bar marks one
// used. Holding a row gives one back. The design is in
// outputs/use-and-print/design.md.

const HOLD_MS = 500
const MOVE_PX = 12
const ARM_MS = 3000
const TOAST_MS = 5000

const LIFE_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
  </svg>
)
const REFRESH_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
  </svg>
)
const Mark = ({ kind }: { kind: 'life' | 'refresh' }) => (
  <span className={`um-ic ${kind}`}>{kind === 'life' ? LIFE_ICON : REFRESH_ICON}</span>
)

const readList = (id: number): SavedSpellList | null => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return (Array.isArray(lists) && lists.find((list: any) => list && list.id === id)) || null
  } catch {
    return null
  }
}

const Pips = ({ full, left }: { full: number; left: number }) => {
  if (full > 3) {
    return (
      <span className="um-num" aria-hidden="true">
        <b>{left}</b>
        <i>of {full}</i>
      </span>
    )
  }
  return (
    <span className="um-pips" aria-hidden="true">
      {Array.from({ length: full }, (_, i) => (
        <span key={i} className={`um-pip ${i < left ? 'on' : 'off'}`} />
      ))}
    </span>
  )
}

const tagText = (tags: string[]) => tags.map(tag => (tag === 'ex' || tag === 'm' || tag === 'T' ? `(${tag})` : tag)).join(' ')

/** Line 2 of a row: range, strips, Charge and martial flags, or the type when there are none. */
const Facts = ({ row }: { row: UseRow }) => {
  const parts: React.ReactNode[] = []
  if (row.range) parts.push(<span className="rg" key="rg">{row.range}</span>)
  const st = strips(row.materials)
  if (st) {
    const total = st.reduce((n, s) => n + s.n, 0)
    const words = st.map(s => (s.n > 1 ? `${s.n} ` : '') + s.colour).join(' + ') + (total > 1 ? ' strips' : ' strip')
    parts.push(
      <span key="st">
        {st.flatMap((s, i) => Array.from({ length: s.n }, (_, j) => <i key={`${i}-${j}`} className="um-sw" style={{ background: SWATCH[s.colour] || 'transparent' }} />))}
        {words}
      </span>,
    )
  }
  if (row.charge) parts.push(<span className="chg" key="chg">Charge x{row.charge}</span>)
  if (row.tags.length) parts.push(<span key="tags">{tagText(row.tags)}</span>)
  if (!parts.length && row.type) parts.push(<span key="type">{row.type}</span>)
  return (
    <span className="um-meta">
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' · '}
          {part}
        </React.Fragment>
      ))}
    </span>
  )
}

/** Line 3 of a row: the first words of the incantation, with its repeat count at the right. */
const Cue = ({ row, mode }: { row: UseRow; mode: UseOptions['incantation'] }) => {
  if (mode === 'off' || !row.incantation) return null
  if (mode === 'full') {
    return (
      <span className="um-cue">
        <span className="q">{incantationLines(row.incantation).join('\n')}</span>
      </span>
    )
  }
  const effect = spellData(row.id)?.effect
  if (saysOnlyItsName(row.incantation, row.name) && effect) {
    return (
      <span className="um-cue">
        <span className="q plain">{effect.split('\n')[0]}</span>
      </span>
    )
  }
  const cue = incantationCue(row.incantation)
  if (!cue) return null
  return (
    <span className="um-cue">
      <span className="q">{cue.words}</span>
      {cue.repeat && <span className="rp">{cue.repeat}</span>}
    </span>
  )
}

type Opened =
  | { kind: 'row'; key: string; up: boolean; barH: number; style: React.CSSProperties }
  | { kind: 'chip'; key: string; style: React.CSSProperties }
  | { kind: 'equipment'; style: React.CSSProperties }

type Toast = { text: string; undo: ListCounts | null }

type Fit = { h: number; full: boolean; tall: boolean; big: boolean; compact: boolean }

const Seg = <T extends string | boolean>({ label, value, choices, onChange }: { label: string; value: T; choices: [T, string][]; onChange: (value: T) => void }) => (
  <div className="um-opt">
    <span>{label}</span>
    <span className="um-seg" role="group" aria-label={label}>
      {choices.map(([choice, text]) => (
        <button type="button" key={String(choice)} aria-pressed={value === choice} onClick={() => onChange(choice)}>
          {text}
        </button>
      ))}
    </span>
  </div>
)

const UseMode = () => {
  const { id: idParam } = useParams()
  const id = parseInt(idParam || '0')
  const navigate = useNavigate()
  const location = useLocation()
  const list = useMemo(() => readList(id), [id])
  const model = useMemo(() => (list ? buildUseModel(list) : null), [list])
  const options = useOptions()
  const uo = listUseOptions(options, id)

  const [counts, setCounts] = useState<ListCounts>(() => countsFor(id))
  const [opened, setOpened] = useState<Opened | null>(null)
  const [sheet, setSheet] = useState(false)
  const [askNewGame, setAskNewGame] = useState(() => looksLikeAnOldGame(countsFor(id)))
  const [armed, setArmed] = useState<'life' | 'refresh' | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [fit, setFit] = useState<Fit>({ h: 48, full: true, tall: false, big: false, compact: false })

  const rootRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const colsRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLButtonElement>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const armTimer = useRef<number | undefined>(undefined)
  const hold = useRef<{ timer: number | undefined; x: number; y: number; fired: boolean }>({ timer: undefined, x: 0, y: 0, fired: false })

  const sortRows = useCallback(
    (rows: UseRow[]) => (uo.order === 'az' ? [...rows].sort((a, b) => a.name.localeCompare(b.name)) : rows),
    [uo.order],
  )
  const lifeRows = useMemo(() => sortRows(model?.life ?? []), [model, sortRows])
  const refreshRows = useMemo(() => sortRows(model?.refresh ?? []), [model, sortRows])
  const allRows = useMemo(() => [...lifeRows, ...refreshRows], [lifeRows, refreshRows])
  const equipment = model?.martial && list ? equipmentFor(list) : null

  const keyOf = (row: UseRow) => String(row.id)
  const left = (row: UseRow, from: ListCounts = counts) => Math.max(0, row.full - (from.used[keyOf(row)] || 0))

  const leave = useCallback(() => {
    setOpenUseList(null)
    if ((location.state as any)?.fromList) navigate(-1)
    else navigate(`/listDetails/${id}`, { replace: true })
  }, [id, location.state, navigate])

  // While open: keep the screen on, let the page sit under the status bar, and
  // remember the list so the app opens here again if it is closed in a fight.
  useEffect(() => {
    setOpenUseList(id)
    keepScreenOn(true)
    setStatusBarOnPage(true)
    document.documentElement.classList.add('use-mode')
    return () => {
      setOpenUseList(null)
      keepScreenOn(false)
      setStatusBarOnPage(false)
      document.documentElement.classList.remove('use-mode')
    }
  }, [id])

  const overLockScreen = options.general.overLockScreen
  useEffect(() => {
    showOverLockScreen(overLockScreen)
    return () => showOverLockScreen(false)
  }, [overLockScreen])

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current)
      window.clearTimeout(armTimer.current)
      window.clearTimeout(hold.current.timer)
    },
    [],
  )

  // Android back, and Escape on a keyboard, close what is open first.
  const state = useRef({ opened, sheet, askNewGame })
  state.current = { opened, sheet, askNewGame }
  const back = useCallback(() => {
    const now = state.current
    if (now.opened) setOpened(null)
    else if (now.sheet) setSheet(false)
    else if (now.askNewGame) setAskNewGame(false)
    else leave()
    return true
  }, [leave])
  useEffect(() => onBackButton(back), [back])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') back()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [back])

  // The tallest rows (36 to 80 pixels) that let the longer column fit. 48 or
  // more shows the incantation line, 60 lets it run to two lines, and 80 uses
  // larger text. With every incantation in full, rows take what they need.
  const longest = Math.max(lifeRows.length, refreshRows.length, 1)
  useLayoutEffect(() => {
    const cols = colsRef.current
    if (!cols) return
    const measure = () => {
      let next: Fit
      if (uo.incantation === 'full') next = { h: 0, full: true, tall: true, big: false, compact: false }
      else {
        const avail = cols.clientHeight - 24 - 2
        const h = Math.max(36, Math.min(80, Math.floor(avail / longest) - 3))
        next = { h, full: uo.incantation !== 'off' && h >= 48, tall: h >= 60, big: h >= 80, compact: h < 48 }
      }
      setFit(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(cols)
    return () => observer.disconnect()
  }, [longest, uo.incantation])

  // A name that wraps to two lines leaves less room for the other lines.
  useLayoutEffect(() => {
    rootRef.current?.querySelectorAll<HTMLElement>('.um-row').forEach(row => {
      const name = row.querySelector<HTMLElement>('.um-nm')
      if (!name) return
      row.classList.remove('wrapped')
      row.classList.toggle('wrapped', name.offsetHeight > parseFloat(getComputedStyle(name).lineHeight) * 1.5)
    })
  })

  useEffect(() => {
    if (opened?.kind === 'row') barRef.current?.focus({ preventScroll: true })
  }, [opened])

  // A turned phone or a resized window moves the rows, so an opened card closes.
  useEffect(() => {
    const close = () => setOpened(null)
    window.addEventListener('resize', close)
    return () => window.removeEventListener('resize', close)
  }, [])

  const showToast = (text: string, undo: ListCounts | null) => {
    window.clearTimeout(toastTimer.current)
    setToast({ text, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS)
  }

  const commit = (next: ListCounts, text: string) => {
    const before = counts
    const stamped = { ...next, changedAt: Date.now() }
    setCounts(stamped)
    saveCounts(id, stamped)
    showToast(text, before)
  }

  const undo = () => {
    if (!toast?.undo) return
    const restored = { ...toast.undo, changedAt: Date.now() }
    setCounts(restored)
    saveCounts(id, restored)
    window.clearTimeout(toastTimer.current)
    setToast(null)
  }

  const markUsed = (row: UseRow) => {
    setOpened(null)
    const now = left(row)
    if (now <= 0) return
    commit({ ...counts, used: { ...counts.used, [keyOf(row)]: (counts.used[keyOf(row)] || 0) + 1 } }, `${row.name}: ${now - 1} of ${row.full} left`)
  }

  const giveBack = (row: UseRow) => {
    setOpened(null)
    const spent = counts.used[keyOf(row)] || 0
    if (spent <= 0) {
      showToast(`${row.name} is already full`, null)
      return
    }
    const used = { ...counts.used }
    if (spent - 1 > 0) used[keyOf(row)] = spent - 1
    else delete used[keyOf(row)]
    commit({ ...counts, used }, `${row.name}: 1 back, ${left(row) + 1} of ${row.full} left`)
  }

  const reset = (kind: 'life' | 'refresh') => {
    setOpened(null)
    if (armed !== kind) {
      setArmed(kind)
      window.clearTimeout(armTimer.current)
      armTimer.current = window.setTimeout(() => setArmed(null), ARM_MS)
      return
    }
    window.clearTimeout(armTimer.current)
    setArmed(null)
    const rows = kind === 'life' ? lifeRows : refreshRows
    const used = { ...counts.used }
    rows.forEach(row => delete used[keyOf(row)])
    buzz()
    if (kind === 'life') commit({ ...counts, used, life: counts.life + 1 }, `Respawned. Per Life is back to full (life ${counts.life + 1}).`)
    else commit({ ...counts, used }, 'Refresh. Per Refresh is back to full.')
  }

  const newGame = () => {
    setSheet(false)
    setAskNewGame(false)
    buzz()
    commit({ used: {}, life: 1, changedAt: 0 }, 'New game. Every use is back to full.')
  }

  const openRow = (row: UseRow, el: HTMLElement) => {
    const area = areaRef.current?.getBoundingClientRect()
    if (!area) return
    setArmed(null)
    const box = el.getBoundingClientRect()
    const barH = Math.max(52, Math.min(72, box.height))
    const top = Math.max(0, Math.min(box.top - area.top, area.height - barH - 4))
    const below = area.height - (top + barH) - 6
    const above = top - 6
    const up = below < 250 && above > below
    const style: React.CSSProperties = up
      ? { bottom: Math.round(area.height - (top + barH)), maxHeight: Math.round(top + barH - 4) }
      : { top: Math.round(top), maxHeight: Math.round(area.height - top - 4) }
    setOpened({ kind: 'row', key: keyOf(row), up, barH, style })
  }

  const bottomCard = (): React.CSSProperties => {
    const area = areaRef.current?.getBoundingClientRect()
    return { bottom: 8, maxHeight: Math.floor((area?.height ?? 400) - 16) }
  }

  // A hold of half a second gives one back. A finger that moves is scrolling.
  const rowPointer = (row: UseRow) => ({
    onPointerDown: (event: React.PointerEvent) => {
      if (opened) return
      window.clearTimeout(hold.current.timer)
      hold.current = {
        x: event.clientX,
        y: event.clientY,
        fired: false,
        timer: window.setTimeout(() => {
          hold.current.fired = true
          hold.current.timer = undefined
          giveBack(row)
        }, HOLD_MS),
      }
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (hold.current.timer && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > MOVE_PX) {
        window.clearTimeout(hold.current.timer)
        hold.current.timer = undefined
      }
    },
    onPointerUp: () => {
      window.clearTimeout(hold.current.timer)
      hold.current.timer = undefined
    },
    onPointerCancel: () => {
      window.clearTimeout(hold.current.timer)
      hold.current.timer = undefined
    },
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      if (hold.current.fired) {
        hold.current.fired = false
        return
      }
      openRow(row, event.currentTarget)
    },
  })

  if (!list || !model) return null

  const openedRow = opened?.kind === 'row' ? allRows.find(row => keyOf(row) === opened.key) : undefined
  const openedChip = opened?.kind === 'chip' ? model.chips.find(chip => `${chip.id}` === opened.key) : undefined
  const both = lifeRows.length > 0 && refreshRows.length > 0
  const ownOptions = listHasOwnUseOptions(options, id)
  const set = <K extends keyof UseOptions>(key: K) => (value: UseOptions[K]) => setListUseOption(id, key, value)

  const rootClass = [
    'um',
    fit.full ? 'full' : '',
    fit.tall ? 'tall' : '',
    fit.big ? 'big' : '',
    fit.compact ? 'compact' : '',
    uo.incantation === 'full' ? 'incfull' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const rowButton = (row: UseRow) => {
    const now = left(row)
    const className = ['um-row', now === 0 ? 'spent' : '', row.name.length >= 18 ? 'long' : ''].filter(Boolean).join(' ')
    return (
      <button
        type="button"
        key={keyOf(row)}
        className={className}
        data-row={keyOf(row)}
        aria-label={`${row.name}, ${now} of ${row.full} left`}
        onContextMenu={event => event.preventDefault()}
        {...rowPointer(row)}
      >
        <span className="um-nm">{row.name}</span>
        <Pips full={row.full} left={now} />
        {uo.facts && <Facts row={row} />}
        <Cue row={row} mode={uo.incantation} />
      </button>
    )
  }

  const column = (kind: 'life' | 'refresh', rows: UseRow[]) =>
    rows.length > 0 && (
      <div className="um-col">
        <div className="um-colhead">
          <Mark kind={kind} />
          {kind === 'life' ? 'Per Life' : 'Per Refresh'}
          <small>{kind === 'life' ? 'back on Respawn' : 'back on Refresh'}</small>
        </div>
        {rows.map(rowButton)}
      </div>
    )

  const resetButton = (kind: 'life' | 'refresh', rows: UseRow[]) => {
    if (!rows.length) return null
    const isArmed = armed === kind
    const label = kind === 'life' ? 'Respawn' : 'Refresh'
    const per = kind === 'life' ? 'per Life' : 'per Refresh'
    return (
      <button type="button" className={`um-reset ${isArmed ? 'armed' : ''}`} onClick={() => reset(kind)}>
        <b>
          <Mark kind={kind} />
          {isArmed ? 'Tap again' : label}
        </b>
        <small>{isArmed ? `to put ${rows.length} ${per} back to full` : `${per} back to full`}</small>
        {kind === 'life' && !isArmed && <em>Life {counts.life}</em>}
      </button>
    )
  }

  const kindLine = (spellId: number, range: string, levels?: UseRow['levels']) => {
    const spell = spellData(spellId)
    const parts = [spell?.type, spell?.school && spell.school !== 'Neutral' ? spell.school : null, range || spell?.range, spell?.materials].filter(Boolean)
    const from = levels && levels.length > 1 ? ` · from ${levels.map(level => (typeof level === 'number' ? `level ${level}` : level)).join(', ')}` : ''
    return (
      <div className="um-kind">
        {parts.join(' · ')}
        {from}
      </div>
    )
  }

  const Say = ({ text }: { text: string | null | undefined }) => {
    const lines = incantationLines(text)
    if (!lines.length) return null
    return <div className={`um-say ${lines.length > 1 ? 'multi' : ''}`}>{lines.join('\n')}</div>
  }

  const ChargeBox = ({ charge }: { charge: number | null }) =>
    charge ? (
      <div className="um-chgbox">
        <b>Charge x{charge}.</b> Say this {charge} times to get one use back:
        <span className="q">{CHARGE_INCANTATION.join('\n')}</span>
      </div>
    ) : null

  const rowCard = (row: UseRow, card: Extract<Opened, { kind: 'row' }>) => {
    const now = left(row)
    const spell = spellData(row.id)
    return (
      <>
        <div className="um-scrim" onClick={() => setOpened(null)} />
        <div className={`um-card ${card.up ? 'up' : ''}`} style={card.style} role="dialog" aria-label={row.name}>
          {now > 0 ? (
            <button type="button" ref={barRef} className="um-act" style={{ minHeight: card.barH }} onClick={() => markUsed(row)}>
              <span className="t">
                <b>{row.name}</b>
                <small>Tap again: mark 1 used</small>
              </span>
              <Pips full={row.full} left={now} />
            </button>
          ) : (
            <div className="um-act none" style={{ minHeight: card.barH }}>
              <span className="t">
                <b>{row.name}</b>
                <small>{row.charge ? `None left. Charge x${row.charge} gives 1 back.` : 'None left.'}</small>
              </span>
              <Pips full={row.full} left={now} />
            </div>
          )}
          <div className="um-det">
            <div className="um-scroll">
              {kindLine(row.id, row.range, row.levels)}
              <Say text={row.incantation} />
              {uo.rules && spell && <SpellRulesText spell={spell} />}
              <ChargeBox charge={row.charge} />
            </div>
            <div className="um-btns">
              <button type="button" onClick={() => giveBack(row)}>
                +1 back
              </button>
              <button type="button" className="grow" onClick={() => setOpened(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      </>
    )
  }

  const chipLabel = (chip: UseChip) => (chip.detail ? `${chip.name}: ${chip.detail}` : chip.name)
  const chipSummary = (chip: UseChip) => {
    const carry = chip.carry || 1
    if (chip.kind === 'ball') return `${carry} ${carry === 1 ? 'ball' : 'balls'}, no limit on throws`
    if (chip.kind === 'arrow') return `${carry} ${carry === 1 ? 'arrow' : 'arrows'}, no limit on shots`
    if (chip.kind === 'unlimited') return 'Unlimited'
    return chip.frequency || spellData(chip.id)?.type || ''
  }

  const chipCard = (chip: UseChip) => {
    const spell = spellData(chip.id)
    return (
      <>
        <div className="um-scrim" onClick={() => setOpened(null)} />
        <div className="um-card" style={opened?.style} role="dialog" aria-label={chipLabel(chip)}>
          <div className="um-act none">
            <span className="t">
              <b>{chipLabel(chip)}</b>
              <small>{chipSummary(chip)}</small>
            </span>
          </div>
          <div className="um-det">
            <div className="um-scroll">
              {kindLine(chip.id, spell?.range || '', chip.levels)}
              <Say text={spell?.incantation} />
              {uo.rules && spell && <SpellRulesText spell={spell} />}
              <ChargeBox charge={chip.count.charge} />
            </div>
            <div className="um-btns">
              <button type="button" className="grow" onClick={() => setOpened(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      </>
    )
  }

  const equipmentCard = () =>
    equipment && (
      <>
        <div className="um-scrim" onClick={() => setOpened(null)} />
        <div className="um-card" style={opened?.style} role="dialog" aria-label="Equipment">
          <div className="um-act none">
            <span className="t">
              <b>Equipment</b>
              <small>{list.class}</small>
            </span>
          </div>
          <div className="um-det">
            <div className="um-scroll">
              <p>Armor: {equipment.armor}</p>
              <p>Shields: {equipment.shields}</p>
              <p>Weapons: {equipment.weapons}</p>
            </div>
            <div className="um-btns">
              <button type="button" className="grow" onClick={() => setOpened(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      </>
    )

  const lastChanged = new Date(counts.changedAt).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })

  return (
    <div className={rootClass} ref={rootRef} style={fit.h ? ({ '--um-rowh': `${fit.h}px` } as React.CSSProperties) : undefined}>
      <div className="um-top">
        <button type="button" className="um-ico" aria-label="Leave use mode" onClick={leave}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h1 className="um-ttl m-0">
          {list.name} <small>{list.class}</small>
        </h1>
        <button type="button" className="um-ico" aria-label="Options for this list" onClick={() => { setOpened(null); setSheet(true) }}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
          </svg>
        </button>
      </div>

      <div className="um-area" ref={areaRef}>
        <div className={`um-cols ${both ? '' : 'one'}`} ref={colsRef}>
          {column('life', lifeRows)}
          {column('refresh', refreshRows)}
          {!allRows.length && <p className="um-empty">Nothing on this list is counted per Life or per Refresh.</p>}
        </div>
        {(model.chips.length > 0 || equipment) && (
          <div className="um-strip">
            {model.chips.map(chip => (
              <button
                type="button"
                key={`${chip.kind}-${chip.id}`}
                className={`um-chip ${chip.kind === 'always' || chip.kind === 'charge' ? 'plain' : ''}`}
                onClick={() => setOpened({ kind: 'chip', key: `${chip.id}`, style: bottomCard() })}
              >
                {chip.colour && <span className="um-dot" style={{ background: SWATCH[chip.colour] || 'transparent' }} />}
                <b>{chipLabel(chip)}</b>
                {(chip.kind === 'ball' || chip.kind === 'arrow') && <span className="cnt">x{chip.carry}</span>}
                {chip.kind === 'unlimited' && <span className="cnt">Unlimited</span>}
                {chip.tags.includes('T') && <span className="cnt">(T)</span>}
              </button>
            ))}
            {equipment && (
              <button type="button" className="um-chip plain" onClick={() => setOpened({ kind: 'equipment', style: bottomCard() })}>
                <b>Equipment</b>
              </button>
            )}
          </div>
        )}

        {opened?.kind === 'row' && openedRow && rowCard(openedRow, opened)}
        {opened?.kind === 'chip' && openedChip && chipCard(openedChip)}
        {opened?.kind === 'equipment' && equipmentCard()}

        {toast && (
          <div className="um-toast" role="status">
            <span>{toast.text}</span>
            {toast.undo && (
              <button type="button" onClick={undo}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>

      {(lifeRows.length > 0 || refreshRows.length > 0) && (
        <div className={`um-bottom ${both ? '' : 'one'}`}>
          {resetButton('life', lifeRows)}
          {resetButton('refresh', refreshRows)}
        </div>
      )}

      {sheet && (
        <div className="um-sheetwrap" onClick={() => setSheet(false)}>
          <div className="um-sheet" role="dialog" aria-labelledby="umSheetTitle" onClick={event => event.stopPropagation()}>
            <h2 id="umSheetTitle">Options for this list</h2>
            <p className="sub">Changes here apply to {list.name} only. Your defaults for every list are in Options.</p>
            <Seg label="Incantation in each row" value={uo.incantation} choices={[['cue', 'First words'], ['full', 'In full'], ['off', 'Off']]} onChange={set('incantation')} />
            <Seg label="Range, strip and Charge line" value={uo.facts} choices={[[true, 'On'], [false, 'Off']]} onChange={set('facts')} />
            <Seg label="Order" value={uo.order} choices={[['level', 'By level'], ['az', 'A to Z']]} onChange={set('order')} />
            <Seg label="Rules when a spell is opened" value={uo.rules} choices={[[true, 'On'], [false, 'Off']]} onChange={set('rules')} />
            <button type="button" className="um-wide" onClick={newGame}>
              Start a new game (all uses back to full)
            </button>
            {ownOptions && (
              <button type="button" className="um-link" onClick={() => clearListUseOptions(id)}>
                Set this list back to my defaults
              </button>
            )}
            <button type="button" className="um-wide primary" onClick={() => setSheet(false)}>
              Done
            </button>
          </div>
        </div>
      )}

      {askNewGame && (
        <div className="um-sheetwrap center">
          <div className="um-sheet" role="dialog" aria-labelledby="umNewGameTitle">
            <h2 id="umNewGameTitle">Start a new game?</h2>
            <p className="sub">These counts were last changed {lastChanged}.</p>
            <button type="button" className="um-wide primary" onClick={newGame}>
              New game (all uses back to full)
            </button>
            <button type="button" className="um-wide" onClick={() => setAskNewGame(false)}>
              Keep these counts
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default UseMode
