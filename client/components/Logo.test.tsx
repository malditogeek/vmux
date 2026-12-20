import { render, screen } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { Logo } from './Logo.tsx'

describe('logo', () => {
  it('is the vmux line, named for screen readers', () => {
    render(<Logo />)
    expect(screen.getByRole('img', { name: 'vmux' }).querySelector('polyline')).toBeTruthy()
  })
})
