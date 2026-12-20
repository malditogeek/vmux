import { render } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { Icon, ICON_NAMES } from './Icon.tsx'

describe('icon', () => {
  it('draws every icon as a decorative outline', () => {
    for (const name of ICON_NAMES) {
      const { container } = render(<Icon name={name} />)
      const drawing = container.querySelector('svg')
      expect(drawing?.getAttribute('aria-hidden')).toBe('true')
      expect(drawing?.querySelector('path')?.getAttribute('d')).toBeTruthy()
    }
  })
})
