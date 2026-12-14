import { ALL_CLASSES, CURRENT_AMTGARD_VERSION } from './appConstants'
import { MIGRATED_VERSIONS } from './migrateLists.ts'
import { repairSavedLists } from './savedLists.ts'
import { newListId } from './listIds.ts'

// Moving lists between phones and browsers, with nothing uploaded anywhere.
//
// A share link carries one list inside it: https://swiftgard.com/s/#z<data>,
// where <data> is the list as JSON, compressed and written in base64url. The
// part after # is never sent to a server. The app opens these links itself
// (an App Link, android/app/src/main/AndroidManifest.xml); without the app,
// public/s/index.html sends the browser on to the website's import screen.
//
// A list file holds every list, for a copy kept somewhere else or to load on
// another phone or browser. Loading adds lists and never replaces any.

export const SHARE_SITE = 'https://swiftgard.com'
export const SHARE_PATH = '/s/'

const savedLists = (): any[] => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return Array.isArray(lists) ? lists : []
  } catch {
    return []
  }
}

const withoutId = (list: any) => {
  const { id: _id, ...rest } = list
  return rest
}

/** JSON with the keys sorted, so two copies of a list compare equal. */
function stableJson(value: any): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .filter(key => value[key] !== undefined)
      .sort()
      .map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  bytes.forEach(b => (binary += String.fromCharCode(b)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, c => c.charCodeAt(0))
}

async function streamBytes(bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

/** The part of a share link after the #: 'z' and compressed JSON, or 'j' and plain JSON where the browser cannot compress. */
export async function sharePayload(list: any): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(withoutId(list)))
  if (!canCompress()) return `j${toBase64Url(json)}`
  return `z${toBase64Url(await streamBytes(json, new CompressionStream('deflate-raw')))}`
}

export async function shareLink(list: any): Promise<string> {
  return `${SHARE_SITE}${SHARE_PATH}#${await sharePayload(list)}`
}

/** The payload from a share link the app was opened with, or null for any other link. */
export function payloadFromLink(url: string): string | null {
  const match = /^https:\/\/(www\.)?swiftgard\.com\/s\/?#([zj][A-Za-z0-9_-]+)$/.exec(url.trim())
  return match ? match[2] : null
}

export type ListCheck = { ok: true; list: any } | { ok: false; problem: 'broken' | 'newer' }

/** Whether something read from a link or a file is a list this version of Swiftgard can take. */
export function checkList(value: unknown): ListCheck {
  const list = value as any
  if (
    !list ||
    typeof list !== 'object' ||
    Array.isArray(list) ||
    typeof list.name !== 'string' ||
    !ALL_CLASSES.includes(list.class) ||
    !Array.isArray(list.levels) ||
    typeof list.maxLevel !== 'number'
  ) {
    return { ok: false, problem: 'broken' }
  }
  const known = list.version === undefined || list.version === CURRENT_AMTGARD_VERSION || MIGRATED_VERSIONS.includes(list.version)
  if (!known) return { ok: false, problem: 'newer' }
  return { ok: true, list }
}

/** Reads a share link's payload. */
export async function listFromPayload(payload: string): Promise<ListCheck> {
  try {
    const kind = payload[0]
    const bytes = fromBase64Url(payload.slice(1))
    let json: Uint8Array
    if (kind === 'z') {
      if (!canCompress()) return { ok: false, problem: 'broken' }
      json = await streamBytes(bytes, new DecompressionStream('deflate-raw'))
    } else if (kind === 'j') {
      json = bytes
    } else {
      return { ok: false, problem: 'broken' }
    }
    return checkList(JSON.parse(new TextDecoder().decode(json)))
  } catch {
    return { ok: false, problem: 'broken' }
  }
}

/** The id of a saved list that is the same as this one, apart from its id. */
export function sameSavedList(list: any): number | null {
  const wanted = stableJson(withoutId(list))
  const found = savedLists().find(saved => saved && stableJson(withoutId(saved)) === wanted)
  return found ? found.id : null
}

/**
 * Adds lists with new ids, then brings any made for an older rulebook up to
 * the current one, as happens to saved lists when the app starts. Returns the
 * new ids.
 */
export function addLists(lists: any[]): number[] {
  const all = savedLists()
  const ids: number[] = []
  for (const list of lists) {
    const id = newListId(all)
    all.push({ ...withoutId(list), id })
    ids.push(id)
  }
  localStorage.setItem('allSpellLists', JSON.stringify(all))
  repairSavedLists()
  return ids
}

/** Where a list opens: lists from before versions were kept open read-only. */
export const listPath = (list: any, id: number) =>
  list.version === undefined ? `/legacyListDetails/${id}` : `/listDetails/${id}`

export const FILE_KIND = 'swiftgard-lists'

/** Every saved list, as the text of a list file. */
export function listFileText(): string {
  return JSON.stringify({ kind: FILE_KIND, format: 1, saved: new Date().toISOString(), lists: savedLists() }, null, 1)
}

export const listFileName = (date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `swiftgard-lists-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

export type FileLoad = { added: number; already: number; newer: number; broken: number }

/**
 * Adds the lists in a list file. A list that is already saved is not added
 * again. Also takes a bare array of lists, as saved by the app itself.
 * Returns null when the text has no lists in it at all.
 */
export function loadListFile(text: string): FileLoad | null {
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const lists = Array.isArray(parsed) ? parsed : parsed && parsed.kind === FILE_KIND && Array.isArray(parsed.lists) ? parsed.lists : null
  if (!lists || lists.length === 0) return null
  const result: FileLoad = { added: 0, already: 0, newer: 0, broken: 0 }
  const toAdd: any[] = []
  const seen = new Set<string>()
  for (const value of lists) {
    const check = checkList(value)
    if (!check.ok) {
      result[check.problem]++
      continue
    }
    const key = stableJson(withoutId(check.list))
    if (seen.has(key) || sameSavedList(check.list) !== null) {
      result.already++
      continue
    }
    seen.add(key)
    toAdd.push(check.list)
  }
  if (result.broken === lists.length) return null
  result.added = addLists(toAdd).length
  return result
}
