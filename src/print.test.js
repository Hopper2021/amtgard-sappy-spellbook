import { DEFAULT_PRINT_OPTIONS, defaultPaper } from './print.ts'
import { readOptions, setPrintOption, validPrintOptions } from './options.ts'

describe('print options', () => {
  beforeEach(() => localStorage.clear())

  test('the paper follows the region: Letter in the Americas and the Philippines, A4 elsewhere', () => {
    expect(defaultPaper('en-US')).toBe('letter')
    expect(defaultPaper('en-CA')).toBe('letter')
    expect(defaultPaper('es-MX')).toBe('letter')
    expect(defaultPaper('fil-PH')).toBe('letter')
    expect(defaultPaper('en-GB')).toBe('a4')
    expect(defaultPaper('de-DE')).toBe('a4')
    expect(defaultPaper('en-AU')).toBe('a4')
    expect(defaultPaper('en')).toBe('letter')
  })

  test('saved choices are kept, and anything invalid goes back to the default', () => {
    const chosen = {
      size: 'wallet',
      paper: 'a4',
      output: 'card',
      incantations: 'off',
      materials: 'on',
      kind: 'off',
      rules: 'on',
      charge: false,
      uses: 'number',
      textSize: 'larger',
      copies: 'fill',
      colour: true,
    }
    expect(validPrintOptions(chosen)).toEqual(chosen)
    const fixed = validPrintOptions({
      size: 'poster',
      paper: 'legal',
      output: 'x',
      incantations: 'some',
      materials: 1,
      rules: null,
      charge: 'no',
      uses: 1,
      textSize: 'huge',
      copies: 3,
      colour: 'yes',
    })
    expect({ ...fixed, paper: 'letter' }).toEqual(DEFAULT_PRINT_OPTIONS)
    expect(['letter', 'a4']).toContain(fixed.paper)
    expect(validPrintOptions(null).size).toBe('3x5')
  })

  test('a print choice is saved with the other options', () => {
    setPrintOption('size', '4x6')
    setPrintOption('colour', true)
    const saved = readOptions().general.print
    expect(saved.size).toBe('4x6')
    expect(saved.colour).toBe(true)
    expect(saved.output).toBe('cut')
  })
})
