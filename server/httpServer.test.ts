import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createHttpServer } from './httpServer.ts'

describe('http server', () => {
  let server: Server | null = null

  const start = async () => {
    const distDir = mkdtempSync(join(tmpdir(), 'vmux-dist-'))
    writeFileSync(join(distDir, 'index.html'), '<!doctype html>home')
    writeFileSync(join(distDir, 'faq.html'), '<!doctype html>faq')
    writeFileSync(join(distDir, 'room.html'), '<!doctype html>room')
    writeFileSync(join(distDir, '404.html'), '<!doctype html>nothing here')
    mkdirSync(join(distDir, 'assets'))
    writeFileSync(join(distDir, 'assets', 'app.js'), 'export {}')
    server = createHttpServer(distDir)
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  }

  afterEach(async () => {
    server?.closeAllConnections()
    await new Promise((resolve) => server?.close(resolve))
    server = null
  })

  it.each([['/'], ['/faq'], ['/room/k3fp-9xqa-m2tc'], ['/assets/app.js']])('sends the page security headers with %s', async (path) => {
    const base = await start()
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(200)
    expect(securityHeadersOf(response)).toEqual({
      'content-security-policy':
        "default-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'strict-transport-security': 'max-age=63072000; includeSubDomains',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'camera=(self), microphone=(self), geolocation=(), display-capture=(self)',
      'cross-origin-opener-policy': 'same-origin',
    })
  })

  it('keeps the content type of what it serves next to the security headers', async () => {
    const base = await start()
    expect((await fetch(`${base}/assets/app.js`)).headers.get('content-type')).toContain('javascript')
  })

  it('serves the home page at the root', async () => {
    const base = await start()
    expect(await (await fetch(`${base}/`)).text()).toBe('<!doctype html>home')
  })

  it.each([['/faq'], ['/faq?from=home']])('serves the questions and answers at %s', async (path) => {
    const base = await start()
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(await response.text()).toBe('<!doctype html>faq')
  })

  it.each([['/room/k3fp-9xqa-m2tc'], ['/room/k3fp-9xqa-m2tc?relay'], ['/room/anything']])('serves the room page at %s', async (path) => {
    const base = await start()
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('<!doctype html>room')
  })

  it.each([['/nothing'], ['/robots.txt'], ['/assets/missing.js'], ['/room'], ['/rooms/k3fp-9xqa-m2tc'], ['/faq/more']])('answers %s with 404 and the page for it', async (path) => {
    const base = await start()
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(404)
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(await response.text()).toBe('<!doctype html>nothing here')
  })

  it('sends a browser that asks for a new room to one', async () => {
    const base = await start()
    const response = await fetch(`${base}/new`, { redirect: 'manual', headers: { accept: 'text/html' } })
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toMatch(/^\/room\/[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('gives a program that asks for a new room its link', async () => {
    const base = await start()
    const response = await fetch(`${base}/new?from=a-script`)
    expect(response.status).toBe(200)
    const { url } = (await response.json()) as { url: string }
    expect(url).toMatch(new RegExp(`^${base}/room/[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$`))
  })

  it('refuses to make a room for a POST', async () => {
    const base = await start()
    const response = await fetch(`${base}/new`, { method: 'POST' })
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('GET, HEAD')
  })
})

const SECURITY_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'cross-origin-opener-policy',
]

function securityHeadersOf(response: Response): Record<string, string | null> {
  return Object.fromEntries(SECURITY_HEADERS.map((name) => [name, response.headers.get(name)]))
}
