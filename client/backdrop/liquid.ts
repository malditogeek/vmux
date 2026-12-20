export type Rgb = [number, number, number]

export type LiquidPalette = Rgb[]

export type StartLiquid = (canvas: HTMLCanvasElement) => () => void

type Wave = { strength: number; ripples: number; drift: number }

const HEX_COLOUR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i
const BLACK: Rgb = [0, 0, 0]
const SHADES = 256
const POOL_UNTIL = 0.18
const ACROSS = 2.6
const DOWN = 1.8
const RESTING_HEAT = 0.62
const CRISPNESS = 0.5
const SLOW_BEND_X: Wave = { strength: 0.6, ripples: 1.7, drift: 0.055 }
const SLOW_BEND_Y: Wave = { strength: 0.6, ripples: 1.3, drift: -0.065 }
const SWIRL_X: Wave = { strength: 0.35, ripples: 3.1, drift: 0.085 }
const SWIRL_Y: Wave = { strength: 0.35, ripples: 2.7, drift: 0.095 }
const SWELL_X: Wave = { strength: 0.27, ripples: 2.1, drift: 0.035 }
const SWELL_Y: Wave = { strength: 0.27, ripples: 1.9, drift: -0.025 }
const RIPPLE: Wave = { strength: 0.06, ripples: 3.3, drift: 0.045 }

export function rgbOf(token: string): Rgb | null {
  const channels = HEX_COLOUR.exec(token.trim())
  return channels ? [parseInt(channels[1] ?? '', 16), parseInt(channels[2] ?? '', 16), parseInt(channels[3] ?? '', 16)] : null
}

export function paintLiquid(pixels: Uint8ClampedArray, size: number, seconds: number, palette: LiquidPalette): void {
  const shades = shadesOf(palette)
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const heat = heatAt((column / size) * ACROSS, (row / size) * DOWN, seconds)
      const shade = Math.round(Math.min(Math.max(heat, 0), 1) * (SHADES - 1)) * 3
      const pixel = (row * size + column) * 4
      pixels[pixel] = shades[shade] ?? 0
      pixels[pixel + 1] = shades[shade + 1] ?? 0
      pixels[pixel + 2] = shades[shade + 2] ?? 0
      pixels[pixel + 3] = 255
    }
  }
}

function heatAt(x: number, y: number, seconds: number): number {
  const bentX = x + push(SLOW_BEND_X, y, seconds)
  const bentY = y + push(SLOW_BEND_Y, x, seconds)
  const swirledX = bentX + push(SWIRL_X, bentY, seconds)
  const swirledY = bentY + push(SWIRL_Y, swirledX, seconds)
  return RESTING_HEAT + push(SWELL_X, swirledX, seconds) + push(SWELL_Y, swirledY, seconds) + push(RIPPLE, swirledX + swirledY, seconds)
}

export function crispBlend(blend: number): number {
  const eased = blend * blend * (3 - 2 * blend)
  return mix(blend, eased, CRISPNESS)
}

function push(wave: Wave, along: number, seconds: number): number {
  return wave.strength * Math.sin(along * wave.ripples + seconds * wave.drift)
}

function shadesOf(palette: LiquidPalette): Uint8ClampedArray {
  const shades = new Uint8ClampedArray(SHADES * 3)
  for (let shade = 0; shade < SHADES; shade += 1) shades.set(colourAt(shade / (SHADES - 1), palette), shade * 3)
  return shades
}

function colourAt(heat: number, palette: LiquidPalette): Rgb {
  const lastColour = palette.length - 1
  const position = (Math.max(heat - POOL_UNTIL, 0) / (1 - POOL_UNTIL)) * lastColour
  const cooler = palette[Math.min(Math.floor(position), lastColour)] ?? BLACK
  const warmer = palette[Math.min(Math.floor(position) + 1, lastColour)] ?? cooler
  const blend = crispBlend(position - Math.floor(position))
  return [mix(cooler[0], warmer[0], blend), mix(cooler[1], warmer[1], blend), mix(cooler[2], warmer[2], blend)]
}

function mix(from: number, to: number, blend: number): number {
  return from + (to - from) * blend
}
