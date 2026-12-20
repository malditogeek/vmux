import { describe, expect, it } from 'vitest'
import { readableCode } from './readableCode.ts'

const countingBytes = (count: number) => Uint8Array.from({ length: count }, (_, index) => index)

describe('readable code', () => {
  it('is as long as asked', () => {
    expect(readableCode(countingBytes, 12)).toHaveLength(12)
  })

  it('uses only lowercase letters and digits that are hard to confuse', () => {
    const everyCharacter = readableCode((count) => Uint8Array.from({ length: count }, (_, index) => index), 256)
    expect(everyCharacter).toMatch(/^[a-km-np-z2-9]+$/)
  })

  it('differs when the random bytes differ', () => {
    const others = (count: number) => new Uint8Array(count).fill(9)
    expect(readableCode(countingBytes, 4)).not.toBe(readableCode(others, 4))
  })
})
