import { useEffect, useState } from 'react'

// The player's options, saved under one localStorage key. "general" holds
// app-wide settings. Use mode and print add their own sections, and "lists"
// holds the single options a list sets for itself (anything a list leaves out
// follows the defaults, so a later change to a default still reaches it).
//
// Tips are not here: they stay under their old key, enableTips, which every
// earlier version of the app reads and writes.

export type ThemeChoice = 'phone' | 'light' | 'dark'

export type GeneralOptions = {
  theme: ThemeChoice
}

export type ListOverrides = Record<string, Record<string, unknown>>

export type Options = {
  version: 1
  general: GeneralOptions
  lists: Record<string, ListOverrides>
}

export const OPTIONS_KEY = 'swiftgardOptions'
export const OPTIONS_CHANGED = 'swiftgard-options-changed'

export const DEFAULT_OPTIONS: Options = {
  version: 1,
  general: { theme: 'phone' },
  lists: {},
}

const THEMES: ThemeChoice[] = ['phone', 'light', 'dark']

const isObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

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
    },
    lists: Object.fromEntries(Object.entries(lists).filter(([, value]) => isObject(value))) as Options['lists'],
  }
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
