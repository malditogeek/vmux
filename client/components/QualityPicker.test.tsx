import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { QualityPicker } from './QualityPicker.tsx'

describe('quality picker', () => {
  it('offers three video qualities with their sizes', () => {
    render(<QualityPicker quality="standard" onPick={() => {}} />)
    const choices = screen.getAllByRole('radio').map((choice) => choice.getAttribute('aria-label'))
    expect(screen.getByRole('radiogroup', { name: 'Video quality' })).toBeTruthy()
    expect(choices).toEqual(['Low, 360p', 'Standard, 720p', 'High, 1080p'])
  })

  it('marks the quality in use', () => {
    render(<QualityPicker quality="high" onPick={() => {}} />)
    const checked = screen.getAllByRole('radio').map((choice) => choice.getAttribute('aria-checked'))
    expect(checked).toEqual(['false', 'false', 'true'])
  })

  it('picks another quality', () => {
    const onPick = vi.fn()
    render(<QualityPicker quality="standard" onPick={onPick} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Low, 360p' }))
    expect(onPick).toHaveBeenCalledWith('low')
  })
})
