import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { ChatPanel } from './ChatPanel.tsx'

const lines = [
  { mine: false, author: 'Bob', text: 'hello' },
  { mine: true, author: 'Ana', text: 'hi Bob' },
]

describe('chat panel', () => {
  it('lists lines with their authors', () => {
    render(<ChatPanel lines={lines} onSend={() => {}} onRead={() => {}} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Bobhello', 'Anahi Bob'])
  })

  it('sends on Enter and clears the box', () => {
    const onSend = vi.fn()
    render(<ChatPanel lines={[]} onSend={onSend} onRead={() => {}} />)
    const box = screen.getByLabelText('Message') as HTMLInputElement
    fireEvent.input(box, { target: { value: '  hey  ' } })
    fireEvent.submit(box)
    expect(onSend).toHaveBeenCalledWith('hey')
    expect(box.value).toBe('')
  })

  it('sends from the send button', () => {
    const onSend = vi.fn()
    render(<ChatPanel lines={[]} onSend={onSend} onRead={() => {}} />)
    fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'hey' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Send' }))
    expect(onSend).toHaveBeenCalledWith('hey')
  })

  it('ignores blank messages', () => {
    const onSend = vi.fn()
    render(<ChatPanel lines={[]} onSend={onSend} onRead={() => {}} />)
    fireEvent.input(screen.getByLabelText('Message'), { target: { value: '   ' } })
    fireEvent.submit(screen.getByLabelText('Message'))
    expect(onSend).not.toHaveBeenCalled()
  })

  it('marks lines read while shown', () => {
    const onRead = vi.fn()
    const { rerender } = render(<ChatPanel lines={lines.slice(0, 1)} onSend={() => {}} onRead={onRead} />)
    rerender(<ChatPanel lines={lines} onSend={() => {}} onRead={onRead} />)
    expect(onRead).toHaveBeenCalledTimes(2)
  })

  it('marks a new line read while shown, even when it took the place of the oldest one', () => {
    const onRead = vi.fn()
    const view = render(<ChatPanel lines={lines} onSend={() => {}} onRead={onRead} />)
    const newest = { mine: false, author: 'Bob', text: 'still there?' }
    view.rerender(<ChatPanel lines={[...lines.slice(1), newest]} onSend={() => {}} onRead={onRead} />)
    expect(onRead).toHaveBeenCalledTimes(2)
  })
})
