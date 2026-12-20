import { describe, expect, it } from 'vitest'
import { createPersonId, isPersonId } from './personId.ts'

describe('person id', () => {
  it('accepts ten lowercase hex characters', () => {
    expect(isPersonId('0a1b2c3d4e')).toBe(true)
  })

  it.each([['0A1B2C3D4E'], ['home'], ['0a1b2c3d4'], [42]])('rejects %s', (value) => {
    expect(isPersonId(value)).toBe(false)
  })

  it('is created from five random bytes as hex', () => {
    expect(createPersonId(() => new Uint8Array([0, 1, 2, 3, 255]))).toBe('00010203ff')
  })
})
