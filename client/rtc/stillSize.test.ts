import { describe, expect, it } from 'vitest'
import { stillSizeFor } from './stillSize.ts'

describe('the size of a still', () => {
  it.each([
    [1920, 1080, 640, 360],
    [640, 480, 480, 360],
    [720, 1280, 203, 360],
    [320, 180, 320, 180],
  ])('fits a %i×%i camera into %i×%i', (width, height, stillWidth, stillHeight) => {
    expect(stillSizeFor({ width, height })).toEqual({ width: stillWidth, height: stillHeight })
  })

  it('has nothing to fit before the camera has a picture', () => {
    expect(stillSizeFor({ width: 0, height: 0 })).toBeNull()
  })
})
