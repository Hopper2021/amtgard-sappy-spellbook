import { TextDecoder, TextEncoder } from 'util'
import { MOVED_NOTICE_KEY, SECURE_SITE, moveToHttps, onOldAddress, receiveMove } from './moveToHttps.ts'

// jsdom in this Jest version has no TextEncoder or TextDecoder; browsers do.
// It has no CompressionStream either, so these use the plain 'j' packing.
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

const place = (href, replace = jest.fn()) => {
  const url = new URL(href)
  return { protocol: url.protocol, hostname: url.hostname, hash: url.hash, pathname: url.pathname, search: url.search, replace }
}
const flush = () => new Promise(resolve => setTimeout(resolve, 0))
const list = (id, name) => ({ id, name, version: 'V8.08', class: 'Bard', maxLevel: 2, lookThePart: false, levels: [] })

describe('moving to https', () => {
  beforeEach(() => localStorage.clear())

  test('only the http swiftgard.com addresses move', () => {
    expect(onOldAddress(place('http://swiftgard.com/'))).toBe(true)
    expect(onOldAddress(place('http://www.swiftgard.com/#/options'))).toBe(true)
    expect(onOldAddress(place('https://swiftgard.com/'))).toBe(false)
    expect(onOldAddress(place('https://localhost/'))).toBe(false)
    expect(onOldAddress(place('http://127.0.0.1:4173/'))).toBe(false)
    expect(moveToHttps(place('https://swiftgard.com/'))).toBe(false)
  })

  test('with no lists, or after a move, the http address just opens https at the same screen', () => {
    const first = place('http://swiftgard.com/#/options')
    expect(moveToHttps(first)).toBe(true)
    expect(first.replace).toHaveBeenCalledWith(`${SECURE_SITE}#/options`)
    localStorage.setItem('allSpellLists', JSON.stringify([list(1, 'A')]))
    localStorage.setItem('swiftgardMovedToHttps', '2026-12-13T00:00:00Z')
    const later = place('http://swiftgard.com/')
    expect(moveToHttps(later)).toBe(true)
    expect(later.replace).toHaveBeenCalledWith(SECURE_SITE)
  })

  test('the saved data goes to https and is unpacked there', async () => {
    localStorage.setItem('allSpellLists', JSON.stringify([list(3, 'A')]))
    localStorage.setItem('enableTips', 'false')
    const http = place('http://swiftgard.com/')
    expect(moveToHttps(http)).toBe(true)
    await flush()
    const target = http.replace.mock.calls[0][0]
    expect(target.startsWith(`${SECURE_SITE}#/moved/j`)).toBe(true)
    expect(localStorage.getItem('swiftgardMovedToHttps')).not.toBe(null)

    // The https address has its own, empty storage.
    localStorage.clear()
    const result = await receiveMove(place(target))
    expect(result).toEqual({ added: 1, already: 0 })
    expect(JSON.parse(localStorage.getItem('allSpellLists'))).toEqual([list(3, 'A')])
    expect(localStorage.getItem('enableTips')).toBe('false')
    expect(JSON.parse(localStorage.getItem(MOVED_NOTICE_KEY))).toEqual({ added: 1, already: 0 })
  })

  test('a page not opened by a move, or a damaged move, changes nothing', async () => {
    expect(await receiveMove(place('https://swiftgard.com/#/'))).toBe(null)
    expect(await receiveMove(place('https://swiftgard.com/#/moved/jnot*base64'))).toBe(null)
    expect(localStorage.length).toBe(0)
  })
})
