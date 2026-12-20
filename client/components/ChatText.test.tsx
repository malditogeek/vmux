import { render } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { ChatText } from './ChatText.tsx'

describe('chat text', () => {
  it('shows markup as plain text', () => {
    const { container } = render(<ChatText text="<b>hi</b> <img src=x onerror=alert(1)>" />)
    expect(container.textContent).toBe('<b>hi</b> <img src=x onerror=alert(1)>')
    expect(container.querySelector('b, img')).toBeNull()
  })

  it('turns web addresses into safe links', () => {
    const { container } = render(<ChatText text="look https://x.y/z?a=1 now" />)
    const links = container.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0]?.getAttribute('href')).toBe('https://x.y/z?a=1')
    expect(links[0]?.getAttribute('target')).toBe('_blank')
    expect(links[0]?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(container.textContent).toBe('look https://x.y/z?a=1 now')
  })

  it.each([['javascript:alert(1)'], ['data:text/html,hi'], ['ftp://files.example']])('does not link %s', (text) => {
    const { container } = render(<ChatText text={text} />)
    expect(container.querySelector('a')).toBeNull()
  })
})
