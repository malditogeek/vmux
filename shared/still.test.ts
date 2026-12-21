import { describe, expect, it } from 'vitest'
import { MAX_STILL_BYTES, readStill } from './still.ts'

const bytes = (...values: number[]) => new Uint8Array(values).buffer
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0)
const WEBP = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBPVP8 '].map((c) => c.charCodeAt(0)))).buffer

describe('a still received from someone', () => {
  it('is a JPEG or a WebP picture, by its first bytes', () => {
    expect(readStill(JPEG)?.type).toBe('image/jpeg')
    expect(readStill(WEBP)?.type).toBe('image/webp')
    expect(readStill(JPEG)?.bytes).toBe(JPEG)
  })

  it('refuses anything else', () => {
    expect(readStill(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a))).toBeNull()
    expect(readStill(bytes())).toBeNull()
    expect(readStill(bytes(0xff, 0xd8))).toBeNull()
  })

  it('refuses a picture too big to be a still', () => {
    const big = new Uint8Array(MAX_STILL_BYTES + 1)
    big.set([0xff, 0xd8, 0xff])
    expect(readStill(big.buffer)).toBeNull()
    expect(MAX_STILL_BYTES).toBe(64 * 1024)
  })
})
