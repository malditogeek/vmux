import { describe, expect, it } from 'vitest'
import { SITE } from '../shared/site.ts'
import { FAQ_PAGE, HOME_PAGE, NOT_FOUND_PAGE, pagesFrom, ROOM_PAGE } from './pages.ts'

const SHELL = '<!doctype html><html><head><meta charset="utf-8" /></head><body><div id="app"></div><script type="module" src="/assets/app.js"></script></body></html>'
const HOME = '<main class="landing"><h1>One click</h1></main>'
const FAQ =
  '<main class="faq"><h2>How it works</h2><div class="answers"><details><summary><h3>Do I need an account?</h3><span class="short">No.</span></summary><p><em>Free</em> &amp; in the browser.</p></details><details id="safety-code"><summary><h3>What is the safety code?</h3><span class="short">A code.</span></summary><p>\n  You read it out loud: <code>1234</code>.\n</p></details></div></main>'
const structuredData = (page: string) => [...page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((found) => JSON.parse(found[1] ?? 'null'))

const pages = pagesFrom(SHELL, { home: HOME, faq: FAQ })
const home = pages[HOME_PAGE] ?? ''
const faq = pages[FAQ_PAGE] ?? ''
const room = pages[ROOM_PAGE] ?? ''
const notFound = pages[NOT_FOUND_PAGE] ?? ''

describe('the documents the site is made of', () => {
  it('makes a home page, a page of questions, a room page and a page for anything else', () => {
    expect(Object.keys(pages)).toEqual(['index.html', 'faq.html', 'room.html', '404.html'])
  })

  it('keeps what the shell loads in every page', () => {
    for (const page of [home, faq, room, notFound]) expect(page).toContain('<script type="module" src="/assets/app.js"></script>')
  })

  it('puts the home screen in the home page, for readers that run no script', () => {
    expect(home).toContain(`<div id="app">${HOME}</div>`)
  })

  it('puts the questions and answers in their page, for readers that run no script', () => {
    expect(faq).toContain(`<div id="app">${FAQ}</div>`)
  })

  it('tells search engines where the questions live, and lets them read them', () => {
    expect(faq).toContain(`<link rel="canonical" href="${SITE}/faq" />`)
    expect(faq).toContain(`<meta property="og:url" content="${SITE}/faq" />`)
    expect(faq).toMatch(/<meta name="description" content="[^"]*" \/>/)
    expect(faq).not.toContain('noindex')
  })

  it('leaves the other pages empty until the app draws them', () => {
    for (const page of [room, notFound]) expect(page).toContain('<div id="app"></div>')
  })

  it('says in the home description how many people a call holds', () => {
    expect(home).toMatch(/<meta name="description" content="[^"]*up to 12 people[^"]*" \/>/)
  })

  it('names one click and no account in the home title and description', () => {
    expect(home).toMatch(/<title>[^<]*one-click video calls[^<]*<\/title>/i)
    expect(home).toMatch(/<meta name="description" content="[^"]*one click[^"]*No account[^"]*" \/>/)
  })

  it('tells search engines where the home page lives', () => {
    expect(home).toContain(`<link rel="canonical" href="${SITE}/" />`)
    expect(home).toContain(`<meta property="og:url" content="${SITE}/" />`)
  })

  it('describes the site and the app to search engines', () => {
    const [data] = structuredData(home)
    expect(data['@graph']).toEqual([
      expect.objectContaining({ '@type': 'WebSite', name: 'vmux', url: `${SITE}/` }),
      expect.objectContaining({ '@type': 'WebApplication', name: 'vmux', url: `${SITE}/`, offers: expect.objectContaining({ price: '0' }) }),
    ])
  })

  it('lists what the app does, in the words of the FAQ, for search engines', () => {
    const app = structuredData(home)[0]['@graph'][1]
    expect(app.featureList).toEqual(
      expect.arrayContaining([
        'Up to 12 people',
        'Peer to peer, encrypted end to end',
        'Text chat',
        'Screen sharing',
        'Safety code to check nobody is listening in',
        'Hide your IP address behind a relay',
      ]),
    )
    expect(app.sameAs).toEqual(['https://github.com/malditogeek/vmux'])
    expect(app.image).toBe(`${SITE}/social.jpg`)
  })

  it('names free, one click, no account, peer to peer and encryption in a home description that fits a search result', () => {
    expect(home).toMatch(/<title>vmux \| free one-click video calls[^<]*<\/title>/)
    const description = /<meta name="description" content="([^"]*)" \/>/.exec(home)?.[1] ?? ''
    for (const words of ['Free', 'one click', 'No account', 'peer to peer', 'encrypted end to end', 'up to 12 people']) expect(description).toContain(words)
    expect(description.length).toBeLessThanOrEqual(160)
  })

  it('describes the shared image, for readers who cannot see it', () => {
    for (const page of [home, faq, room]) expect(page).toMatch(/<meta property="og:image:alt" content="[^"]+" \/>/)
  })

  it('gives search engines the questions and answers of the FAQ, as they read on the page', () => {
    expect(structuredData(faq)).toEqual([
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          { '@type': 'Question', name: 'Do I need an account?', acceptedAnswer: { '@type': 'Answer', text: 'No. Free & in the browser.' } },
          { '@type': 'Question', name: 'What is the safety code?', acceptedAnswer: { '@type': 'Answer', text: 'A code. You read it out loud: 1234.' } },
        ],
      },
    ])
  })

  it('keeps rooms and missing pages out of search results', () => {
    for (const page of [room, notFound]) expect(page).toContain('<meta name="robots" content="noindex" />')
    expect(home).not.toContain('noindex')
  })

  it('claims no address for a room, so a shared link previews as itself', () => {
    expect(room).not.toContain('canonical')
    expect(room).not.toContain('og:url')
  })

  it('previews a shared room link as an invitation', () => {
    expect(room).toContain('<meta property="og:title" content="Join the video call" />')
    expect(room).toContain(`<meta property="og:image" content="${SITE}/social.jpg" />`)
  })

  it('gives every page a title', () => {
    for (const page of [home, faq, room, notFound]) expect(page).toMatch(/<title>vmux \| [^<]+<\/title>/)
  })

  it('lets a phone install the app from any page', () => {
    for (const page of [home, faq, room, notFound]) {
      expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
      expect(page).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />')
      expect(page).toContain('<meta name="apple-mobile-web-app-title" content="vmux" />')
    }
  })

  it.each([['<html><body><div id="app"></div></body></html>'], ['<html><head></head><body></body></html>']])('refuses a shell it cannot fill: %s', (shell) => {
    expect(() => pagesFrom(shell, { home: HOME, faq: FAQ })).toThrow()
  })
})
