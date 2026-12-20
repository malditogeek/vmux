import { describe, expect, it } from 'vitest'
import { MAX_NAME_LENGTH, readPersonName } from './personName.ts'

describe('person name', () => {
  it('trims the name', () => {
    expect(readPersonName('  Ana  ')).toBe('Ana')
  })

  it.each([[''], ['   '], [7], [null], ['🎉'], ['\u202E\u200B'], ['...']])('rejects %j', (value) => {
    expect(readPersonName(value)).toBeNull()
  })

  it.each([['Ana López'], ["Seán O'Brien"], ['Jean-Luc'], ['Dr. Who'], ['ana_99'], ['李雷'], ['Зоя'], ['محمد'], ['अमित'], ['D’Arcy']])(
    'keeps %s as it is',
    (name) => {
      expect(readPersonName(name)).toBe(name)
    },
  )

  it('keeps a name short enough to read on a tile', () => {
    expect(MAX_NAME_LENGTH).toBe(24)
    expect(readPersonName('a'.repeat(MAX_NAME_LENGTH + 10))).toBe('a'.repeat(MAX_NAME_LENGTH))
  })

  it('does not end a shortened name with a space', () => {
    expect(readPersonName(`${'a'.repeat(MAX_NAME_LENGTH - 1)} bcd`)).toBe('a'.repeat(MAX_NAME_LENGTH - 1))
  })

  it.each([
    ['emoji', 'Ana 🎉🎉', 'Ana'],
    ['markup', '<b>Ana</b>', 'bAnab'],
    ['line breaks and tabs', 'Ana\n\tLópez', 'Ana López'],
    ['runs of spaces', 'Ana    López', 'Ana López'],
    ['characters nobody can see', 'A\u200Bn\u200Da\uFEFF', 'Ana'],
    ['characters that turn the text around', '\u202EanA\u202C \u2066x\u2069', 'anA x'],
    ['control characters', 'A\u0000n\u0007a', 'Ana'],
    ['symbols', 'Ana ✓ @home #1 (admin)', 'Ana home 1 admin'],
    ['punctuation in front', "-_.'Ana", 'Ana'],
  ])('drops %s', (_what, typed, kept) => {
    expect(readPersonName(typed)).toBe(kept)
  })

  it('writes accents the same way however they were typed', () => {
    expect(readPersonName('Lo\u0301pez')).toBe('L\u00F3pez')
  })

  it('keeps two marks on a letter and drops the pile above them', () => {
    expect(readPersonName('Z\u0351\u0352\u0357\u035B\u0346algo')).toBe('Z\u0351\u0352algo')
  })

  it('counts a letter outside the basic plane as one', () => {
    const letter = '\u{10400}'
    expect(readPersonName(letter.repeat(MAX_NAME_LENGTH + 1))).toBe(letter.repeat(MAX_NAME_LENGTH))
  })
})
