// The uses spent in use mode, saved on every change so they survive the app
// being closed in a pouch. Kept apart from the saved lists, under their own key.
//
// "used" is stored rather than "left", so a list edited later still makes
// sense: left = full - used, never below zero, and abilities no longer on the
// list are ignored.

export const USE_KEY = 'swiftgardUse'

/** Uses left over from a game this long ago are probably from an earlier game. */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000

export type ListCounts = {
  /** Uses spent, by ability id. */
  used: Record<string, number>
  /** Which life the player is on. Respawn adds one. */
  life: number
  /** When the counts last changed (ms since 1970), or 0 if never. */
  changedAt: number
}

type UseState = {
  version: 1
  /** The list open in use mode when the app was closed, so it opens there again. */
  open: number | null
  lists: Record<string, ListCounts>
}

export const freshCounts = (): ListCounts => ({ used: {}, life: 1, changedAt: 0 })

const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value)

function readState(): UseState {
  let saved: unknown = null
  try {
    saved = JSON.parse(localStorage.getItem(USE_KEY) || 'null')
  } catch {
    saved = null
  }
  const stored = isObject(saved) ? saved : {}
  const lists: Record<string, ListCounts> = {}
  if (isObject(stored.lists)) {
    for (const [id, value] of Object.entries(stored.lists)) {
      if (!isObject(value)) continue
      const used: Record<string, number> = {}
      if (isObject(value.used)) {
        for (const [key, n] of Object.entries(value.used)) {
          if (typeof n === 'number' && Number.isFinite(n) && n > 0) used[key] = Math.floor(n)
        }
      }
      lists[id] = {
        used,
        life: typeof value.life === 'number' && value.life >= 1 ? Math.floor(value.life) : 1,
        changedAt: typeof value.changedAt === 'number' ? value.changedAt : 0,
      }
    }
  }
  return { version: 1, open: typeof stored.open === 'number' ? stored.open : null, lists }
}

function writeState(state: UseState) {
  try {
    localStorage.setItem(USE_KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked: the counts still work until the app closes.
  }
}

export function countsFor(listId: number): ListCounts {
  return readState().lists[String(listId)] ?? freshCounts()
}

export function saveCounts(listId: number, counts: ListCounts) {
  const state = readState()
  state.lists[String(listId)] = counts
  writeState(state)
}

/** The list that was open in use mode when the app closed. */
export function openUseList(): number | null {
  return readState().open
}

export function setOpenUseList(listId: number | null) {
  const state = readState()
  if (state.open === listId) return
  state.open = listId
  writeState(state)
}

/** Forgets a deleted list's counts. List ids can be used again by a new list. */
export function forgetListCounts(listId: number) {
  const state = readState()
  if (!(String(listId) in state.lists) && state.open !== listId) return
  delete state.lists[String(listId)]
  if (state.open === listId) state.open = null
  writeState(state)
}

/** True when the counts are from a while ago and something has been used. */
export function looksLikeAnOldGame(counts: ListCounts, now = Date.now()): boolean {
  const anyUsed = Object.values(counts.used).some(n => n > 0) || counts.life > 1
  return anyUsed && counts.changedAt > 0 && now - counts.changedAt > STALE_AFTER_MS
}

/**
 * Opens use mode again at start-up if the app was closed in it, with the home
 * screen behind it so leaving use mode and going back still works.
 */
export function reopenUseMode() {
  const listId = openUseList()
  if (listId === null) return
  const hash = window.location.hash
  if (hash !== '' && hash !== '#' && hash !== '#/') return
  let exists = false
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    exists = Array.isArray(lists) && lists.some((list: any) => list && list.id === listId)
  } catch {
    exists = false
  }
  if (!exists) {
    setOpenUseList(null)
    return
  }
  window.history.replaceState(null, '', '#/')
  window.history.pushState(null, '', `#/use/${listId}`)
}
