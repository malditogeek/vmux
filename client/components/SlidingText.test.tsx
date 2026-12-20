import { render, screen, waitFor } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SlidingText } from './SlidingText.tsx'

function laidOut(textWidth: number, roomWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(textWidth)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(roomWidth)
}

const slider = () => screen.getByText('Bartholomew').parentElement as HTMLElement

describe('sliding text', () => {
  afterEach(() => vi.restoreAllMocks())

  it('slides by the part that does not fit', async () => {
    laidOut(120, 80)
    render(<SlidingText text="Bartholomew" />)
    await waitFor(() => expect(slider().hasAttribute('data-slides')).toBe(true))
    expect(slider().style.getPropertyValue('--slide-by')).toBe('-40px')
  })

  it('stays still when it fits', async () => {
    laidOut(80, 120)
    render(<SlidingText text="Bartholomew" />)
    await waitFor(() => expect(slider().style.getPropertyValue('--slide-by')).toBe('0px'))
    expect(slider().hasAttribute('data-slides')).toBe(false)
  })
})
