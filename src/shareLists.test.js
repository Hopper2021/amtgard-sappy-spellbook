import { TextDecoder, TextEncoder } from 'util'
import { checkList, listFileText, loadListFile, payloadFromLink, listFromPayload, sameSavedList, addLists } from './shareLists.ts'
import { CURRENT_AMTGARD_VERSION } from './appConstants'

// jsdom in this Jest version has no TextEncoder or TextDecoder; browsers do.
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

const list = (name, extra = {}) => ({
  id: 1,
  version: CURRENT_AMTGARD_VERSION,
  name,
  class: 'Druid',
  maxLevel: 2,
  lookThePart: false,
  levels: [
    { level: 1, points: 5, spells: [] },
    { level: 2, points: 5, spells: [] },
  ],
  ...extra,
})
const save = lists => localStorage.setItem('allSpellLists', JSON.stringify(lists))
const saved = () => JSON.parse(localStorage.getItem('allSpellLists'))

describe('share links', () => {
  beforeEach(() => localStorage.clear())

  test('only share links for swiftgard.com are read', () => {
    expect(payloadFromLink('https://swiftgard.com/s/#zAbC_-9')).toBe('zAbC_-9')
    expect(payloadFromLink('https://www.swiftgard.com/s#jAbC')).toBe('jAbC')
    expect(payloadFromLink('https://swiftgard.com/#/listDetails/1')).toBe(null)
    expect(payloadFromLink('https://example.com/s/#zAbC')).toBe(null)
    expect(payloadFromLink('http://swiftgard.com/s/#zAbC')).toBe(null)
    expect(payloadFromLink('https://swiftgard.com/s/#x<script>')).toBe(null)
  })

  test('a plain payload reads back, and bad ones are broken', async () => {
    const payload = 'j' + Buffer.from(JSON.stringify(list('Shared'))).toString('base64url')
    const read = await listFromPayload(payload)
    expect(read.ok).toBe(true)
    expect(read.list.name).toBe('Shared')
    expect(await listFromPayload('jnot base64!')).toEqual({ ok: false, problem: 'broken' })
    expect(await listFromPayload('q' + payload.slice(1))).toEqual({ ok: false, problem: 'broken' })
    expect(await listFromPayload('j' + Buffer.from('[1,2]').toString('base64url'))).toEqual({ ok: false, problem: 'broken' })
  })

  test('lists are checked before they are added', () => {
    expect(checkList(list('Fine')).ok).toBe(true)
    expect(checkList({ ...list('Old'), version: undefined }).ok).toBe(true)
    expect(checkList({ ...list('Old'), version: 'V8.7' }).ok).toBe(true)
    expect(checkList({ ...list('Future'), version: 'V9.0' })).toEqual({ ok: false, problem: 'newer' })
    expect(checkList({ ...list('Who'), class: 'Pirate' })).toEqual({ ok: false, problem: 'broken' })
    expect(checkList({ ...list('No levels'), levels: null })).toEqual({ ok: false, problem: 'broken' })
    expect(checkList(null)).toEqual({ ok: false, problem: 'broken' })
  })

  test('an added list gets a new id and is found again', () => {
    save([list('Mine', { id: 4 })])
    const [id] = addLists([list('Shared', { id: 4 })])
    expect(id).toBe(5)
    expect(saved().map(l => l.id)).toEqual([4, 5])
    expect(sameSavedList(list('Shared', { id: 99 }))).toBe(5)
    expect(sameSavedList(list('Other'))).toBe(null)
  })
})

describe('list files', () => {
  beforeEach(() => localStorage.clear())

  test('a saved file loads into another phone, adding only what is new', () => {
    save([list('A', { id: 1 }), list('B', { id: 2, maxLevel: 3 })])
    const text = listFileText()
    expect(JSON.parse(text).kind).toBe('swiftgard-lists')
    save([list('A', { id: 7 })])
    expect(loadListFile(text)).toEqual({ added: 1, already: 1, newer: 0, broken: 0 })
    expect(saved().map(l => [l.id, l.name])).toEqual([[7, 'A'], [8, 'B']])
    expect(loadListFile(text)).toEqual({ added: 0, already: 2, newer: 0, broken: 0 })
  })

  test('a bare array of lists also loads, and bad entries are counted', () => {
    const text = JSON.stringify([list('A'), { ...list('Z'), version: 'V9' }, { nope: 1 }, list('A')])
    expect(loadListFile(text)).toEqual({ added: 1, already: 1, newer: 1, broken: 1 })
  })

  test('text with no lists is turned away', () => {
    expect(loadListFile('hello')).toBe(null)
    expect(loadListFile('{"kind":"other","lists":[]}')).toBe(null)
    expect(loadListFile('[]')).toBe(null)
    expect(loadListFile('[{"x":1}]')).toBe(null)
    expect(saved()).toBe(null)
  })
})
