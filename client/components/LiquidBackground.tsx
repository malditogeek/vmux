import { useEffect, useRef } from 'preact/hooks'
import type { StartLiquid } from '../backdrop/liquid.ts'

export function LiquidBackground({ start }: { start: StartLiquid }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => (canvas.current ? start(canvas.current) : undefined), [start])

  return <canvas ref={canvas} class="liquid" aria-hidden="true" />
}
