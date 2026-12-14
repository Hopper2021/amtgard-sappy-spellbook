import { OPTIONS_CHANGED, OPTIONS_KEY, readOptions } from './options.ts'

// Light or dark. The Theme option is "Same as phone" (the default), Light or
// Dark. Bootstrap 5.3 switches its components with data-bs-theme on <html>,
// and src/index.css switches the few colours the components set themselves.
//
// public/index.html sets data-bs-theme before the page draws, so a dark phone
// never sees a white flash. It repeats the choice below in plain script.

export type Theme = 'light' | 'dark'

const darkQuery = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null)

export function currentTheme(): Theme {
  const choice = readOptions().general.theme
  if (choice === 'light' || choice === 'dark') return choice
  return darkQuery()?.matches ? 'dark' : 'light'
}

const listeners = new Set<(theme: Theme) => void>()

/** Calls the listener now and every time the theme changes. Returns a function that stops it. */
export function onThemeChange(listener: (theme: Theme) => void) {
  listeners.add(listener)
  listener(currentTheme())
  return () => {
    listeners.delete(listener)
  }
}

export function applyTheme() {
  const theme = currentTheme()
  if (document.documentElement.getAttribute('data-bs-theme') !== theme) {
    document.documentElement.setAttribute('data-bs-theme', theme)
  }
  listeners.forEach(listener => listener(theme))
}

/** Applies the theme and follows the phone, the Theme option and other tabs from then on. */
export function setUpTheme() {
  applyTheme()
  const query = darkQuery()
  if (query) {
    if (typeof query.addEventListener === 'function') query.addEventListener('change', applyTheme)
    else if (typeof (query as any).addListener === 'function') (query as any).addListener(applyTheme)
  }
  window.addEventListener(OPTIONS_CHANGED, applyTheme)
  // A phone switched to dark while the app sat in the background is caught
  // when the app comes back, in case the WebView missed the change event.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') applyTheme()
  })
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === OPTIONS_KEY) applyTheme()
  })
}
