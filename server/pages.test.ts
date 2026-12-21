import { describe, expect, it } from 'vitest'
import { SITE } from '../shared/site.ts'
import { HOME_PAGE, NOT_FOUND_PAGE, pagesFrom, ROOM_PAGE } from './pages.ts'

const SHELL = '<!doctype html><html><head><meta charset="utf-8" /></head><body><div id="app"></div><script type="module" src="/assets/app.js"></script></body></html>'
const HOME = '<main class="landing"><h1>One click</h1></main>'

const pages = pagesFrom(SHELL, HOME)
const home = pages[HOME_PAGE] ?? ''
const room = pages[ROOM_PAGE] ?? ''
const notFound = pages[NOT_FOUND_PAGE] ?? ''

describe('the documents the site is made of', () => {
  it('makes a home page, a room page and a page for anything else', () => {
    expect(Object.keys(pages)).toEqual(['index.html', 'room.html', '404.html'])
  })

  it('keeps what the shell loads in every page', () => {
    for (const page of [home, room, notFound]) expect(page).toContain('<script type="module" src="/assets/app.js"></script>')
  })

  it('puts the home screen in the home page, for readers that run no script', () => {
    expect(home).toContain(`<div id="app">${HOME}</div>`)
  })

  it('leaves the other pages empty until the app draws them', () => {
    for (const page of [room, notFound]) expect(page).toContain('<div id="app"></div>')
  })

  it('names one click and no account in the home title and description', () => {
    expect(home).toMatch(/<title>[^<]*one-click video calls[^<]*<\/title>/i)
    expect(home).toMatch(/<meta name="description" content="[^"]*one click[^"]*No account[^"]*" \/>/)
  })

  it('tells search engines where the home page lives', () => {
    expect(home).toContain(`<link rel="canonical" href="${SITE}/" />`)
    expect(home).toContain(`<meta property="og:url" content="${SITE}/" />`)
  })

  it('describes the app to search engines', () => {
    const data = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(home)?.[1] ?? ''
    expect(JSON.parse(data)).toMatchObject({ '@type': 'WebApplication', name: 'vmux', url: `${SITE}/`, offers: { price: '0' } })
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
    for (const page of [home, room, notFound]) expect(page).toMatch(/<title>vmux \| [^<]+<\/title>/)
  })

  it('lets a phone install the app from any page', () => {
    for (const page of [home, room, notFound]) {
      expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
      expect(page).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />')
      expect(page).toContain('<meta name="apple-mobile-web-app-title" content="vmux" />')
    }
  })

  it.each([['<html><body><div id="app"></div></body></html>'], ['<html><head></head><body></body></html>']])('refuses a shell it cannot fill: %s', (shell) => {
    expect(() => pagesFrom(shell, HOME)).toThrow()
  })
})
