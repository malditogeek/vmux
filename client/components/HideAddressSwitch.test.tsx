import { fireEvent, render, screen } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { HideAddressSwitch } from './HideAddressSwitch.tsx'

describe('hide address switch', () => {
  it('says what it does and what it costs', () => {
    render(<HideAddressSwitch on={false} onSwitch={() => {}} />)
    const control = screen.getByRole('switch', { name: 'Hide my IP address' })
    expect(control.getAttribute('aria-checked')).toBe('false')
    expect(control.textContent).toContain('Slower. Goes through a relay.')
  })

  it('shows when it is on', () => {
    render(<HideAddressSwitch on onSwitch={() => {}} />)
    expect(screen.getByRole('switch', { name: 'Hide my IP address' }).getAttribute('aria-checked')).toBe('true')
  })

  it.each([
    [false, true],
    [true, false],
  ])('switches from %s to %s', (from, to) => {
    const onSwitch = vi.fn()
    render(<HideAddressSwitch on={from} onSwitch={onSwitch} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Hide my IP address' }))
    expect(onSwitch).toHaveBeenCalledWith(to)
  })
})
