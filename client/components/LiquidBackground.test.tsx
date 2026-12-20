import { render, waitFor } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { LiquidBackground } from './LiquidBackground.tsx'

function fakeLiquid() {
  const flowing: HTMLCanvasElement[] = []
  const start = (canvas: HTMLCanvasElement) => {
    flowing.push(canvas)
    return () => void flowing.splice(flowing.indexOf(canvas), 1)
  }
  return { flowing, start }
}

describe('liquid background', () => {
  it('is a canvas that screen readers skip', () => {
    const { container } = render(<LiquidBackground start={fakeLiquid().start} />)
    expect(container.querySelector('canvas.liquid')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('starts flowing on its canvas', () => {
    const liquid = fakeLiquid()
    const { container } = render(<LiquidBackground start={liquid.start} />)
    expect(liquid.flowing).toEqual([container.querySelector('canvas')])
  })

  it('stops flowing once it is gone', async () => {
    const liquid = fakeLiquid()
    const { unmount } = render(<LiquidBackground start={liquid.start} />)
    unmount()
    await waitFor(() => expect(liquid.flowing).toEqual([]))
  })
})
