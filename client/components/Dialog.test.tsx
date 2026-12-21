import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog.tsx'

describe('dialog', () => {
  const renderDialog = () => {
    const onClose = vi.fn()
    render(
      <Dialog title="About" onClose={onClose}>
        <p>Inside</p>
      </Dialog>,
    )
    return onClose
  }

  it('closes from its close button', () => {
    const onClose = renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('needs no tooltip on its close button', () => {
    renderDialog()
    expect(screen.getByRole('button', { name: 'Close' }).hasAttribute('data-tip')).toBe(false)
  })

  it('closes on Escape', () => {
    const onClose = renderDialog()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes when the backdrop is clicked, but not when the dialog is', () => {
    const onClose = renderDialog()
    fireEvent.click(screen.getByText('Inside'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stops listening for Escape once it is gone', async () => {
    const onClose = vi.fn()
    const { unmount } = render(
      <Dialog title="About" onClose={onClose}>
        <p>Inside</p>
      </Dialog>,
    )
    unmount()
    await waitFor(() => {
      onClose.mockClear()
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(onClose).not.toHaveBeenCalled()
    })
  })
})
