import { readOptions, setListUseOption } from './options.ts'
import { countsFor, saveCounts, setOpenUseList, openUseList } from './useCounts.ts'
import { deleteList, newListId } from './listIds.ts'

describe('list ids', () => {
  beforeEach(() => localStorage.clear())
  const save = lists => localStorage.setItem('allSpellLists', JSON.stringify(lists))
  const ids = () => JSON.parse(localStorage.getItem('allSpellLists')).map(list => list.id)

  test('a new list gets one more than the highest id', () => {
    expect(newListId([])).toBe(1)
    save([{ id: 1 }, { id: 4 }, { id: 2 }])
    expect(newListId()).toBe(5)
  })

  test('a deleted list id is never given to a new list', () => {
    save([{ id: 1 }, { id: 2 }, { id: 3 }])
    deleteList(3)
    expect(ids()).toEqual([1, 2])
    expect(newListId()).toBe(4)
    deleteList(2)
    expect(newListId()).toBe(4)
  })

  test('deleting a list deletes its use mode counts and its own options', () => {
    save([{ id: 1 }, { id: 2 }])
    saveCounts(2, { used: { 'id:5': 1 }, life: 2, changedAt: Date.now() })
    setOpenUseList(2)
    setListUseOption(2, 'incantation', 'off')
    setListUseOption(1, 'incantation', 'full')
    deleteList(2)
    expect(countsFor(2)).toEqual({ used: {}, life: 1, changedAt: 0 })
    expect(openUseList()).toBe(null)
    expect(readOptions().lists['2']).toBeUndefined()
    expect(readOptions().lists['1'].use.incantation).toBe('full')
  })
})
