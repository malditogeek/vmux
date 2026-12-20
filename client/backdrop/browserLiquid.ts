import { paintLiquid, rgbOf, type LiquidPalette, type StartLiquid } from './liquid.ts'

const SIZE = 72
const FRAME_MS = 1000 / 24
const OPENING_SECONDS = 60
const COLOUR_TOKENS = ['--canvas-base', '--canvas-olive', '--canvas-coral', '--canvas-lavender', '--canvas-ice', '--canvas-aqua']

export const browserLiquid: StartLiquid = (canvas) => {
  const context = canvas.getContext('2d')
  if (!context) return () => {}
  canvas.width = SIZE
  canvas.height = SIZE
  const palette = paletteFrom(getComputedStyle(canvas))
  const image = context.createImageData(SIZE, SIZE)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let nextFrame = 0
  let paintedAt = -Infinity

  const flow = (now: number) => {
    if (now - paintedAt >= FRAME_MS) {
      paintLiquid(image.data, SIZE, OPENING_SECONDS + now / 1000, palette)
      context.putImageData(image, 0, 0)
      paintedAt = now
    }
    if (!still) nextFrame = requestAnimationFrame(flow)
  }
  flow(performance.now())

  return () => cancelAnimationFrame(nextFrame)
}

function paletteFrom(tokens: CSSStyleDeclaration): LiquidPalette {
  return COLOUR_TOKENS.map((token) => rgbOf(tokens.getPropertyValue(token))).filter((colour) => colour !== null)
}
