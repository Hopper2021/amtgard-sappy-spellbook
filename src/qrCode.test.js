import { TextDecoder, TextEncoder } from 'util'
import { alignmentPositions, blockLayout, dataCodewords, encodeQr, rawDataModules, rsRemainder } from './qrCode.ts'

// jsdom in this Jest version has no TextEncoder or TextDecoder; browsers do.
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

// Published capacities (data codewords for L, M, Q, H) and alignment pattern
// centres from ISO/IEC 18004.
const CODEWORDS = { 1: [19, 16, 13, 9], 2: [34, 28, 22, 16], 3: [55, 44, 34, 26], 4: [80, 64, 48, 36], 5: [108, 86, 62, 46], 6: [136, 108, 76, 60], 7: [156, 124, 88, 66], 10: [274, 216, 154, 122], 20: [861, 669, 485, 385], 40: [2956, 2334, 1666, 1276] }
const ALIGNMENT = { 2: [6, 18], 7: [6, 22, 38], 14: [6, 26, 46, 66], 22: [6, 26, 50, 74, 98], 32: [6, 34, 60, 86, 112, 138], 36: [6, 24, 50, 76, 102, 128, 154], 40: [6, 30, 58, 86, 114, 142, 170] }

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

/** Reads a code back the way a scanner does, from the grid alone, and returns the text. */
function readQr(grid) {
  const size = grid.length
  const version = (size - 17) / 4
  // Format information next to the top left finder: level and mask.
  let format = 0
  const cells = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]
  cells.forEach(([x, y], i) => (format |= (grid[y][x] ? 1 : 0) << i))
  format ^= 0x5412
  const levelBits = format >>> 13
  const mask = (format >>> 10) & 7
  const level = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' }[levelBits]
  // Which modules hold data: everything but the finders, separators, timing, alignment, format and version areas.
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false))
  const mark = (x, y) => x >= 0 && y >= 0 && x < size && y < size && (reserved[y][x] = true)
  // Top left: finder, separator and format (9 x 9). Top right and bottom left: finder and separator (8) plus the format row or column.
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) mark(i, j)
  for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) { mark(size - 1 - i, j); mark(j, size - 1 - i) }
  const align = alignmentPositions(version)
  align.forEach(ay => align.forEach(ax => {
    if (reserved[ay][ax]) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(ax + dx, ay + dy)
  }))
  // Timing after alignment: an alignment pattern is left out only where it would overlap a finder.
  for (let i = 0; i < size; i++) { mark(6, i); mark(i, 6) }
  if (version >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { mark(i, size - 11 + j); mark(size - 11 + j, i) }
  const bits = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert
        if (!reserved[y][x]) bits.push(grid[y][x] !== MASKS[mask](x, y))
      }
    }
  }
  const total = Math.floor(rawDataModules(version) / 8)
  const codewords = []
  for (let i = 0; i < total; i++) codewords.push(parseInt(bits.slice(i * 8, i * 8 + 8).map(b => (b ? 1 : 0)).join(''), 2))
  // Undo the interleaving and check every block's error correction.
  const { blocks: numBlocks, eccPerBlock: ecc } = blockLayout(version, level)
  expect(total - numBlocks * ecc).toBe(dataCodewords(version, level))
  const short = numBlocks - (total % numBlocks)
  const shortData = Math.floor(total / numBlocks) - ecc
  const blocks = Array.from({ length: numBlocks }, (_, b) => ({ data: [], ecc: [], len: shortData + (b < short ? 0 : 1) }))
  let k = 0
  for (let i = 0; i < shortData + 1; i++) blocks.forEach(b => { if (i < b.len) b.data.push(codewords[k++]) })
  for (let i = 0; i < ecc; i++) blocks.forEach(b => b.ecc.push(codewords[k++]))
  const generator = (() => {
    // The remainder of the data is the error correction; recompute it independently of the encoder's blocks.
    return block => rsRemainder(block.data, divisorFor(ecc))
  })()
  blocks.forEach(b => expect(generator(b)).toEqual(b.ecc))
  const data = blocks.flatMap(b => b.data)
  const stream = data.flatMap(byte => [7, 6, 5, 4, 3, 2, 1, 0].map(i => (byte >>> i) & 1))
  const read = n => parseInt(stream.splice(0, n).join(''), 2)
  expect(read(4)).toBe(0b0100)
  const count = read(version <= 9 ? 8 : 16)
  const bytes = []
  for (let i = 0; i < count; i++) bytes.push(read(8))
  return { text: new TextDecoder().decode(new Uint8Array(bytes)), level, mask }
}

// The generator polynomial built from its roots, in the plainest way.
function divisorFor(degree) {
  const mul = (a, b) => {
    let r = 0
    while (b) {
      if (b & 1) r ^= a
      a <<= 1
      if (a & 0x100) a ^= 0x11d
      b >>>= 1
    }
    return r
  }
  let poly = [1]
  let root = 1
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0)
    poly.forEach((c, j) => {
      next[j] ^= c
      next[j + 1] ^= mul(c, root)
    })
    poly = next
    root = mul(root, 2)
  }
  return poly.slice(1)
}

describe('QR codes', () => {
  test('capacities and alignment positions match the standard', () => {
    for (const [v, want] of Object.entries(CODEWORDS)) expect(['L', 'M', 'Q', 'H'].map(l => dataCodewords(Number(v), l))).toEqual(want)
    for (const [v, want] of Object.entries(ALIGNMENT)) expect(alignmentPositions(Number(v))).toEqual(want)
  })

  test('codes read back to the same text at every size a share link needs', () => {
    const texts = ['HELLO', 'https://swiftgard.com/', 'https://swiftgard.com/s/#z' + 'aB3-_x'.repeat(40), 'https://swiftgard.com/s/#z' + 'Qr7_k-'.repeat(100), 'é'.repeat(300)]
    for (const level of ['L', 'M', 'Q', 'H']) {
      for (const text of texts) {
        const code = encodeQr(text, level)
        const read = readQr(code.modules)
        expect(read).toEqual({ text, level, mask: code.mask })
      }
    }
  })

  test('the smallest version that holds the text is used', () => {
    expect(encodeQr('a'.repeat(14), 'M').version).toBe(1)
    expect(encodeQr('a'.repeat(15), 'M').version).toBe(2)
    expect(() => encodeQr('a'.repeat(3000), 'L')).toThrow()
  })
})
