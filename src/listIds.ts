import { forgetListCounts } from './useCounts.ts'
import { forgetListOptions } from './options.ts'

// List ids. A new list gets one more than the highest id ever used, so a
// deleted list's id is never given to a new list. Use mode counts and a list's
// own options are kept by id, so they are deleted with the list.

const LAST_ID_KEY = 'swiftgardLastListId'

const savedLists = (): any[] => {
  try {
    const lists = JSON.parse(localStorage.getItem('allSpellLists') || '[]')
    return Array.isArray(lists) ? lists : []
  } catch {
    return []
  }
}

/** The id for a new list. */
export function newListId(lists: any[] = savedLists()): number {
  const highest = lists.reduce((max, list) => (list && typeof list.id === 'number' ? Math.max(max, list.id) : max), 0)
  const lastUsed = Number(localStorage.getItem(LAST_ID_KEY)) || 0
  return Math.max(highest, lastUsed) + 1
}

/** Deletes a list, with its use mode counts and its own options. */
export function deleteList(id: number) {
  const lists = savedLists()
  const highest = lists.reduce((max, list) => (list && typeof list.id === 'number' ? Math.max(max, list.id) : max), 0)
  const lastUsed = Number(localStorage.getItem(LAST_ID_KEY)) || 0
  localStorage.setItem(LAST_ID_KEY, String(Math.max(highest, lastUsed, id)))
  localStorage.setItem('allSpellLists', JSON.stringify(lists.filter(list => !list || list.id !== id)))
  forgetListCounts(id)
  forgetListOptions(id)
}
