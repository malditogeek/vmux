import { describe, expect, it } from 'vitest'
import { loudness } from './micLevel.ts'

const SILENCE = 128

describe('microphone level', () => {
  it('is zero for silence', () => {
    expect(loudness(new Uint8Array(8).fill(SILENCE))).toBe(0)
  })

  it('is one for the loudest sound', () => {
    expect(loudness(Uint8Array.from([SILENCE, 0, SILENCE, 255]))).toBe(1)
  })

  it('follows the loudest moment, above or below silence', () => {
    expect(loudness(Uint8Array.from([SILENCE, SILENCE + 32, SILENCE - 64]))).toBe(0.5)
  })

  it('is zero when there is nothing to measure', () => {
    expect(loudness(new Uint8Array(0))).toBe(0)
  })
})
