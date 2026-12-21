import { describe, expect, it } from 'vitest'
import { faqMarkup, homeMarkup } from './screenMarkup.tsx'

describe('screens as markup, for the pages that are served', () => {
  it('holds the words of the home screen', async () => {
    const markup = await homeMarkup()
    expect(markup).toContain('<h1>Private video calls in one click.</h1>')
    expect(markup).toContain('Start video call')
    expect(markup).toContain('href="/faq"')
  })

  it('holds the questions and their answers', async () => {
    const markup = await faqMarkup()
    expect(markup).toContain('How it works')
    expect(markup).toContain('Do I need an account?')
    expect(markup).toContain('id="safety-code"')
  })

  it('makes each screen one element that carries no script', async () => {
    expect(await homeMarkup()).toMatch(/^<main class="home">.*<\/main>$/s)
    expect(await faqMarkup()).toMatch(/^<main class="faq">.*<\/main>$/s)
    for (const markup of [await homeMarkup(), await faqMarkup()]) expect(markup).not.toContain('<script')
  })
})
