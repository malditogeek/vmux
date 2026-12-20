import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { CopyButton } from './CopyButton.tsx'

describe('copy button', () => {
  it('copies the text and says so', async () => {
    const copyText = vi.fn(async () => {})
    render(<CopyButton text="http://localhost:5000/room/team-a" label="Copy link" copyText={copyText} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(copyText).toHaveBeenCalledWith('http://localhost:5000/room/team-a')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy())
  })
})
