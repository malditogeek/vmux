import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import type { InstallOffer } from '../install/installOffer.ts'
import { InstallPanel } from './InstallPanel.tsx'

function renderPanel(offer: InstallOffer) {
  render(<InstallPanel offer={offer} />)
  return { panel: screen.getByRole('complementary', { name: 'Install vmux' }) }
}

describe('install panel', () => {
  it('says why to install, with no heading', () => {
    const { panel } = renderPanel({ kind: 'steps' })
    expect(panel.textContent).toContain('Start a call from your home screen.')
    expect(panel.textContent).not.toContain('Install vmux')
  })

  it('opens the install sheet', () => {
    const install = vi.fn(async () => {})
    renderPanel({ kind: 'prompt', install })
    fireEvent.click(screen.getByRole('button', { name: 'Install' }))
    expect(install).toHaveBeenCalled()
  })

  it('gives the steps where no page can open the install sheet', () => {
    const { panel } = renderPanel({ kind: 'steps' })
    expect(panel.textContent).toContain('Tap Share, then Add to Home Screen.')
    expect(screen.queryByRole('button', { name: 'Install' })).toBeNull()
  })

  it('keeps the share icon in the line, between Share and its comma, so the words never break around it', () => {
    const { panel } = renderPanel({ kind: 'steps' })
    const share = panel.querySelector('.install-steps .unbroken')
    expect(share?.textContent).toBe('Share,')
    expect(share?.querySelector('svg.icon')).not.toBeNull()
  })

  it('stays until vmux is installed, with nothing to close it', () => {
    renderPanel({ kind: 'steps' })
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })
})
