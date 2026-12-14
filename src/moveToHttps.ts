import { addLists, sameSavedList, checkList } from './shareLists.ts'

// Moving website players from http://swiftgard.com to https://swiftgard.com.
//
// A browser keeps saved data per address, so a player's lists on the http
// address are not on the https one. On the http address the app packs its
// saved data into the part of the link after the # (which never reaches a
// server) and opens the https address, which unpacks it. The http address
// keeps working, so a player who comes back months later through an old
// bookmark is moved the same way. The http copy is kept, never deleted.
//
// The Android app runs at https://localhost and is never moved.

/** Everything the website saves. */
export const SAVED_KEYS = ['allSpellLists', 'swiftgardOptions', 'swiftgardUse', 'enableTips', 'swiftgardLastListId']
const MOVED_KEY = 'swiftgardMovedToHttps'
/** Shown once on the https address after a move. */
export const MOVED_NOTICE_KEY = 'swiftgardMovedNotice'
export const SECURE_SITE = 'https://swiftgard.com/'
const MOVE_ROUTE = '#/moved/'

const HTTP_HOSTS = ['swiftgard.com', 'www.swiftgard.com']

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

async function transform(bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>) {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer())
}

/** Whether this page is the old http address and should move. */
export const onOldAddress = (location: Location = window.location) => location.protocol === 'http:' && HTTP_HOSTS.includes(location.hostname)

/** Packs the saved data for the move: 'z' and compressed JSON, or 'j' and plain JSON. */
export async function packSavedData(): Promise<string> {
  const data: Record<string, string> = {}
  for (const key of SAVED_KEYS) {
    const value = localStorage.getItem(key)
    if (value !== null) data[key] = value
  }
  const json = new TextEncoder().encode(JSON.stringify(data))
  if (!canCompress()) return `j${toBase64Url(json)}`
  return `z${toBase64Url(await transform(json, new CompressionStream('deflate-raw')))}`
}

const hasLists = () => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return Array.isArray(lists) && lists.length > 0
  } catch {
    return false
  }
}

/**
 * On the old http address, opens the https address and returns true; the
 * page should then draw nothing. The first time, the saved data goes along.
 */
export function moveToHttps(location: Location = window.location): boolean {
  if (!onOldAddress(location)) return false
  const route = location.hash && !location.hash.startsWith(MOVE_ROUTE) ? location.hash : ''
  if (localStorage.getItem(MOVED_KEY) || !hasLists()) {
    location.replace(SECURE_SITE + route)
    return true
  }
  packSavedData()
    .then(payload => {
      localStorage.setItem(MOVED_KEY, new Date().toISOString())
      location.replace(`${SECURE_SITE}${MOVE_ROUTE}${payload}`)
    })
    .catch(() => location.replace(SECURE_SITE + route))
  return true
}

export type MoveResult = { added: number; already: number } | null

/**
 * On the https address, opened by a move: unpacks the saved data. With no
 * lists here yet, everything is taken as it was. With lists here already
 * (the player has used the https address before), the lists that are not
 * here are added and the settings here are kept. Returns null when the page
 * was not opened by a move.
 */
export async function receiveMove(location: Location = window.location): Promise<MoveResult> {
  if (!location.hash.startsWith(MOVE_ROUTE)) return null
  const payload = location.hash.slice(MOVE_ROUTE.length)
  window.history.replaceState(null, '', `${location.pathname}${location.search}#/`)
  let data: Record<string, string>
  try {
    const bytes = fromBase64Url(payload.slice(1))
    const json = payload[0] === 'z' ? await transform(bytes, new DecompressionStream('deflate-raw')) : bytes
    data = JSON.parse(new TextDecoder().decode(json))
    if (!data || typeof data !== 'object') return null
  } catch {
    return null
  }
  let lists: any[] = []
  try {
    lists = JSON.parse(data.allSpellLists || '[]')
    if (!Array.isArray(lists)) lists = []
  } catch {
    lists = []
  }
  let result: MoveResult
  if (!hasLists()) {
    for (const key of SAVED_KEYS) if (typeof data[key] === 'string') localStorage.setItem(key, data[key])
    result = { added: lists.length, already: 0 }
  } else {
    const fresh = lists.filter(list => checkList(list).ok && sameSavedList(list) === null)
    addLists(fresh)
    result = { added: fresh.length, already: lists.length - fresh.length }
  }
  localStorage.setItem(MOVED_NOTICE_KEY, JSON.stringify(result))
  return result
}
