import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { JoinRoomForm } from './JoinRoomForm.tsx'

function renderForm() {
  const onJoin = vi.fn()
  render(<JoinRoomForm onJoin={onJoin} />)
  return { onJoin }
}

const submit = (idOrLink: string) => {
  fireEvent.input(screen.getByLabelText('Chat ID'), { target: { value: idOrLink } })
  fireEvent.submit(screen.getByRole('button', { name: 'Join' }))
}

describe('join room form', () => {
  it('joins with the ID as typed, whatever the case', () => {
    const { onJoin } = renderForm()
    submit('K3FP-9XQA-M2TC')
    expect(onJoin).toHaveBeenCalledWith('k3fp-9xqa-m2tc')
  })

  it('joins with a pasted link', () => {
    const { onJoin } = renderForm()
    submit('http://localhost:5000/room/k3fp-9xqa-m2tc')
    expect(onJoin).toHaveBeenCalledWith('k3fp-9xqa-m2tc')
  })

  it('says so when that is not an ID and does not join', () => {
    const { onJoin } = renderForm()
    submit('a b')
    expect(onJoin).not.toHaveBeenCalled()
    expect(screen.getByText("That's not a chat ID.")).toBeTruthy()
  })
})
