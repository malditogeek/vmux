import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import type { InstallOffer } from '../install/installOffer.ts'
import { InstallPanel } from './InstallPanel.tsx'

function renderPanel(offer: InstallOffer) {
  const onClose = vi.fn()
  render(<InstallPanel offer={offer} onClose={onClose} />)
  return { onClose, panel: screen.getByRole('complementary', { name: 'Install vmux' }) }
}

describe('install panel', () => {
  it('says why to install', () => {
    const { panel } = renderPanel({ kind: 'steps' })
    expect(panel.textContent).toContain('Start a call from your home screen.')
  })

  it('opens the install sheet, then closes', async () => {
    const install = vi.fn(async () => {})
    const { onClose } = renderPanel({ kind: 'prompt', install })
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(install).toHaveBeenCalled()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('gives the steps where no page can open the install sheet', () => {
    const { panel } = renderPanel({ kind: 'steps' })
    expect(panel.textContent).toContain('Tap Share, then Add to Home Screen.')
    expect(screen.queryByRole('button', { name: 'Install' })).toBeNull()
  })

  it('closes', () => {
    const { onClose } = renderPanel({ kind: 'steps' })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })
})
