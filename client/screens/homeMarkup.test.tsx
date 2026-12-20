import { describe, expect, it } from 'vitest'
import { homeMarkup } from './homeMarkup.tsx'

describe('the home screen as markup, for the page that is served', () => {
  it('holds the words of the home screen', async () => {
    const markup = await homeMarkup()
    expect(markup).toContain('<h1>Private video calls in one click.</h1>')
    expect(markup).toContain('Start video call')
    expect(markup).toContain('Do I need an account?')
  })

  it('is one element and carries no script', async () => {
    const markup = await homeMarkup()
    expect(markup).toMatch(/^<main class="home">.*<\/main>$/s)
    expect(markup).not.toContain('<script')
  })
})
