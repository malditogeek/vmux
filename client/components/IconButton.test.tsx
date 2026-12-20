import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { IconButton } from './IconButton.tsx'

describe('icon button', () => {
  it('names itself for screen readers and tooltips, and acts on click', () => {
    const onClick = vi.fn()
    render(<IconButton icon="copy" label="Copy link" onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Copy link' })
    expect(button.getAttribute('data-tip')).toBe('Copy link')
    expect(button.hasAttribute('title')).toBe(false)
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalled()
  })

  it('says whether a toggle is on', () => {
    const { rerender } = render(<IconButton icon="mic" offIcon="micOff" label="Microphone" pressed onClick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Microphone' }).getAttribute('aria-pressed')).toBe('true')
    rerender(<IconButton icon="mic" offIcon="micOff" label="Microphone" pressed={false} onClick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Microphone' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('shows a different icon while a toggle is off', () => {
    const drawn = (pressed: boolean) => {
      const { container, unmount } = render(<IconButton icon="mic" offIcon="micOff" label="Microphone" pressed={pressed} onClick={() => {}} />)
      const path = container.querySelector('path')?.getAttribute('d')
      unmount()
      return path
    }
    expect(drawn(false)).not.toBe(drawn(true))
  })

  it('says whether the panel it opens is showing', () => {
    render(<IconButton icon="chat" label="Chat" expanded={false} onClick={() => {}} />)
    const button = screen.getByRole('button', { name: 'Chat' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.hasAttribute('aria-pressed')).toBe(false)
  })

  it('counts what is unread in its name', () => {
    render(<IconButton icon="chat" label="Chat" unread={2} onClick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Chat, 2 unread' }).textContent).toBe('2')
  })
})
