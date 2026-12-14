import { useEffect, useState } from 'react'
import { DEFAULT_PRINT_OPTIONS, PrintOptions, SIZE_ORDER, Show, defaultPaper } from './print.ts'

// The player's options, saved under one localStorage key. "general" holds
// app-wide settings. Use mode and print add their own sections, and "lists"
// holds the single options a list sets for itself (anything a list leaves out
// follows the defaults, so a later change to a default still reaches it).
//
// Tips are not here: they stay under their old key, enableTips, which every
// earlier version of the app reads and writes.

export type ThemeChoice = 'phone' | 'light' | 'dark'

/** How use mode shows a list. Each can be set for every list, and changed for one list. */
export type UseOptions = {
  /** The incantation on each row: its first words, all of it, or none. */
  incantation: 'cue' | 'full' | 'off'
  /** The line with range, strips and Charge under each name. */
  facts: boolean
  /** Rows in list order (by level) or A to Z. */
  order: 'level' | 'az'
  /** Effect, limitation and note when a spell is opened. */
  rules: boolean
}

export type GeneralOptions = {
  theme: ThemeChoice
  use: UseOptions
  /** In the Android app, use mode shows over the lock screen, so the power button brings it back. */
  overLockScreen: boolean
  /** The print screen's choices, kept for next time. */
  print: PrintOptions
}

export type ListOverrides = { use?: Partial<UseOptions> } & Record<string, unknown>

export type Options = {
  version: 1
  general: GeneralOptions
  lists: Record<string, ListOverrides>
}

export const OPTIONS_KEY = 'swiftgardOptions'
export const OPTIONS_CHANGED = 'swiftgard-options-changed'

export const DEFAULT_USE_OPTIONS: UseOptions = { incantation: 'cue', facts: true, order: 'level', rules: true }

export const DEFAULT_OPTIONS: Options = {
  version: 1,
  general: { theme: 'phone', use: DEFAULT_USE_OPTIONS, overLockScreen: true, print: DEFAULT_PRINT_OPTIONS },
  lists: {},
}

const THEMES: ThemeChoice[] = ['phone', 'light', 'dark']

/** Keeps only the use options that are set to something valid. */
export function validUseOptions(value: unknown): Partial<UseOptions> {
  const out: Partial<UseOptions> = {}
  if (!isObject(value)) return out
  if (['cue', 'full', 'off'].includes(value.incantation)) out.incantation = value.incantation
  if (typeof value.facts === 'boolean') out.facts = value.facts
  if (['level', 'az'].includes(value.order)) out.order = value.order
  if (typeof value.rules === 'boolean') out.rules = value.rules
  return out
}

/** Keeps the print options that are set to something valid, with the paper for this region otherwise. */
export function validPrintOptions(value: unknown): PrintOptions {
  const v = isObject(value) ? value : {}
  const show = (choice: unknown): Show => (choice === 'on' || choice === 'off' ? choice : 'auto')
  return {
    size: SIZE_ORDER.includes(v.size) ? v.size : DEFAULT_PRINT_OPTIONS.size,
    paper: v.paper === 'letter' || v.paper === 'a4' ? v.paper : defaultPaper(),
    output: v.output === 'card' ? 'card' : 'cut',
    incantations: show(v.incantations),
    materials: show(v.materials),
    kind: show(v.kind),
    rules: show(v.rules),
    charge: v.charge !== false,
    uses: v.uses === 'number' ? 'number' : 'circles',
    textSize: v.textSize === 'smaller' || v.textSize === 'larger' ? v.textSize : 'auto',
    copies: v.copies === 'fill' ? 'fill' : 'one',
    colour: v.colour === true,
  }
}

function isObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Reads the saved options, filling in defaults for anything missing or unreadable. */
export function readOptions(): Options {
  let saved: unknown = null
  try {
    saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) || 'null')
  } catch {
    saved = null
  }
  const stored = isObject(saved) ? saved : {}
  const general = isObject(stored.general) ? stored.general : {}
  const lists = isObject(stored.lists) ? stored.lists : {}
  return {
    version: 1,
    general: {
      theme: THEMES.includes(general.theme) ? general.theme : DEFAULT_OPTIONS.general.theme,
      use: { ...DEFAULT_USE_OPTIONS, ...validUseOptions(general.use) },
      overLockScreen: typeof general.overLockScreen === 'boolean' ? general.overLockScreen : DEFAULT_OPTIONS.general.overLockScreen,
      print: validPrintOptions(general.print),
    },
    lists: Object.fromEntries(
      Object.entries(lists)
        .filter(([, value]) => isObject(value))
        .map(([id, value]) => [id, { ...(value as object), use: validUseOptions((value as any).use) }]),
    ) as Options['lists'],
  }
}

/** The use options for one list: its own choices over the defaults. */
export function listUseOptions(options: Options, listId: number): UseOptions {
  return { ...options.general.use, ...(options.lists[String(listId)]?.use ?? {}) }
}

/** True when a list has any use option of its own. */
export function listHasOwnUseOptions(options: Options, listId: number): boolean {
  return Object.keys(options.lists[String(listId)]?.use ?? {}).length > 0
}

/** Sets one use option for one list only. */
export function setListUseOption<K extends keyof UseOptions>(listId: number, key: K, value: UseOptions[K]) {
  updateOptions(options => {
    const own = options.lists[String(listId)] ?? {}
    return { ...options, lists: { ...options.lists, [String(listId)]: { ...own, use: { ...(own.use ?? {}), [key]: value } } } }
  })
}

/** Puts a list back on the default use options. */
export function clearListUseOptions(listId: number) {
  updateOptions(options => {
    const own = options.lists[String(listId)]
    if (!own) return options
    const { use: _cleared, ...rest } = own
    return { ...options, lists: { ...options.lists, [String(listId)]: rest } }
  })
}

/** Remembers one print choice for next time. */
export function setPrintOption<K extends keyof PrintOptions>(key: K, value: PrintOptions[K]) {
  updateOptions(options => ({ ...options, general: { ...options.general, print: { ...options.general.print, [key]: value } } }))
}

/** Sets one default use option for every list. */
export function setDefaultUseOption<K extends keyof UseOptions>(key: K, value: UseOptions[K]) {
  updateOptions(options => ({ ...options, general: { ...options.general, use: { ...options.general.use, [key]: value } } }))
}

/** Saves the options and tells every open screen that they changed. */
export function writeOptions(options: Options) {
  localStorage.setItem(OPTIONS_KEY, JSON.stringify(options))
  window.dispatchEvent(new Event(OPTIONS_CHANGED))
}

export function updateOptions(change: (options: Options) => Options) {
  writeOptions(change(readOptions()))
}

/** Forgets everything a list set for itself. Called when a list is deleted. */
export function forgetListOptions(listId: number | string) {
  const options = readOptions()
  if (!(String(listId) in options.lists)) return
  const { [String(listId)]: _removed, ...rest } = options.lists
  writeOptions({ ...options, lists: rest })
}

/** The current options, kept up to date when any screen (or another tab) changes them. */
export function useOptions(): Options {
  const [options, setOptions] = useState(readOptions)
  useEffect(() => {
    const refresh = () => setOptions(readOptions())
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === OPTIONS_KEY) refresh()
    }
    window.addEventListener(OPTIONS_CHANGED, refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(OPTIONS_CHANGED, refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return options
}
