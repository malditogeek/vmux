import { describe, expect, it } from 'vitest'
import { crispBlend, paintLiquid, rgbOf, type LiquidPalette, type Rgb } from './liquid.ts'

const SIZE = 24
const pool: Rgb = [38, 37, 33]
const coral: Rgb = [248, 113, 95]
const aqua: Rgb = [103, 207, 214]
const palette: LiquidPalette = [pool, coral, aqua]

function painted(seconds: number, colours: LiquidPalette = palette): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(SIZE * SIZE * 4)
  paintLiquid(pixels, SIZE, seconds, colours)
  return pixels
}

const pixelsOf = (image: Uint8ClampedArray) => Array.from({ length: image.length / 4 }, (_, index) => Array.from(image.slice(index * 4, index * 4 + 4)))

const coloursOver = (moments: number[]) => new Set(moments.flatMap((seconds) => pixelsOf(painted(seconds)).map((pixel) => pixel.slice(0, 3).join())))

describe('colour from a token', () => {
  it.each<[string, Rgb]>([
    ['#F8715F', [248, 113, 95]],
    [' #262521 ', [38, 37, 33]],
    ['#cff6fc', [207, 246, 252]],
  ])('reads %j', (token, expected) => {
    expect(rgbOf(token)).toEqual(expected)
  })

  it.each([[''], ['coral'], ['#fff'], ['#12345g']])('does not read %j', (token) => {
    expect(rgbOf(token)).toBeNull()
  })
})

describe('liquid canvas', () => {
  it('paints every pixel fully opaque', () => {
    expect(pixelsOf(painted(3)).every((pixel) => pixel[3] === 255)).toBe(true)
  })

  it('is one colour everywhere when the palette has one colour', () => {
    expect(pixelsOf(painted(3, [coral])).every((pixel) => pixel.slice(0, 3).join() === coral.join())).toBe(true)
  })

  it('only ever mixes the palette, never a colour outside it', () => {
    const lowest = [0, 1, 2].map((channel) => Math.min(...palette.map((colour) => colour[channel] as number)))
    const highest = [0, 1, 2].map((channel) => Math.max(...palette.map((colour) => colour[channel] as number)))
    for (const pixel of pixelsOf(painted(7))) {
      for (const channel of [0, 1, 2]) {
        expect(pixel[channel]).toBeGreaterThanOrEqual(lowest[channel] as number)
        expect(pixel[channel]).toBeLessThanOrEqual(highest[channel] as number)
      }
    }
  })

  it('runs from dark pools of the first colour up to the last colour', () => {
    const seen = coloursOver([0, 30, 60, 90, 150])
    expect(seen.has(pool.join())).toBe(true)
    expect(seen.has(aqua.join())).toBe(true)
  })

  it('passes through the colours in between', () => {
    const closestToCoral = Math.min(...pixelsOf(painted(30)).map((pixel) => Math.abs((pixel[0] as number) - coral[0]) + Math.abs((pixel[1] as number) - coral[1])))
    expect(closestToCoral).toBeLessThan(24)
  })

  it('looks the same at the same moment', () => {
    expect(painted(12)).toEqual(painted(12))
  })

  it('has moved a minute later', () => {
    expect(painted(72)).not.toEqual(painted(12))
  })

  it('moves gently: no pixel jumps between two frames', () => {
    const now = painted(12, [pool, [106, 120, 46], coral, [152, 156, 251], [207, 246, 252], aqua])
    const nextFrame = painted(12 + 1 / 30, [pool, [106, 120, 46], coral, [152, 156, 251], [207, 246, 252], aqua])
    const biggestJump = Math.max(...Array.from(now, (value, index) => Math.abs(value - (nextFrame[index] as number))))
    expect(biggestJump).toBeLessThanOrEqual(5)
  })
})

describe('blend between two neighbouring colours', () => {
  const blends = Array.from({ length: 101 }, (_, step) => step / 100)

  it.each([[0], [0.5], [1]])('leaves %j where it was', (blend) => {
    expect(crispBlend(blend)).toBeCloseTo(blend)
  })

  it('stays nearer the colour it is closest to, so the edge between two colours is crisper', () => {
    expect(crispBlend(0.2)).toBeLessThan(0.2)
    expect(crispBlend(0.8)).toBeGreaterThan(0.8)
  })

  it('never runs backwards', () => {
    const crisp = blends.map(crispBlend)
    expect(crisp.every((value, step) => step === 0 || value >= (crisp[step - 1] as number))).toBe(true)
  })

  it('is only a little crisper than an even blend', () => {
    expect(Math.max(...blends.map((blend) => Math.abs(crispBlend(blend) - blend)))).toBeLessThan(0.06)
  })
})
