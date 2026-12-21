import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHttpServer } from './httpServer.ts'
import { contentTypeOf, resolveStaticPath } from './staticFiles.ts'
import type { Server } from 'node:http'

describe('static path resolution', () => {
  it('maps a url path inside the root', () => {
    expect(resolveStaticPath('/srv/dist', '/social.jpg')).toBe('/srv/dist/social.jpg')
  })

  it('maps the root path to index.html', () => {
    expect(resolveStaticPath('/srv/dist', '/')).toBe('/srv/dist/index.html')
  })

  it('ignores the query string', () => {
    expect(resolveStaticPath('/srv/dist', '/app.js?v=1')).toBe('/srv/dist/app.js')
  })

  it.each([['/../etc/passwd'], ['/%2e%2e/etc/passwd'], ['/..%2fetc/passwd'], ['/%E0%A4%A']])('refuses %s', (urlPath) => {
    expect(resolveStaticPath('/srv/dist', urlPath)).toBeNull()
  })
})

describe('content types', () => {
  it.each([
    ['robots.txt', 'text/plain; charset=utf-8'],
    ['sitemap.xml', 'application/xml'],
    ['manifest.webmanifest', 'application/manifest+json'],
    ['index.html', 'text/html; charset=utf-8'],
    ['unknown.bin', 'application/octet-stream'],
  ])('serves %s as %s', (file, contentType) => {
    expect(contentTypeOf(file)).toBe(contentType)
  })
})

describe('http server', () => {
  let server: Server
  let base: string

  beforeAll(async () => {
    const dist = mkdtempSync(join(tmpdir(), 'vmux-dist-'))
    writeFileSync(join(dist, 'index.html'), '<title>vmux</title>')
    writeFileSync(join(dist, '404.html'), '<title>Nothing here</title>')
    writeFileSync(join(dist, 'app.js'), 'console.log(1)')
    server = createHttpServer(dist)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  it('serves files with their content type', async () => {
    const response = await fetch(`${base}/app.js`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
  })

  it('answers 404 for missing files', async () => {
    expect((await fetch(`${base}/missing.png`)).status).toBe(404)
  })
})

describe('http server without a built app', () => {
  it('answers 404 for pages instead of crashing', async () => {
    const emptyDist = mkdtempSync(join(tmpdir(), 'vmux-empty-'))
    const server = createHttpServer(emptyDist)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    for (const path of ['/', '/home', '/room/k3fp-9xqa-m2tc']) expect((await fetch(`${base}${path}`)).status).toBe(404)
    await new Promise((resolve) => server.close(resolve))
  })
})
