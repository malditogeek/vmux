import { describe, expect, it } from 'vitest'
import { crawlerFiles } from './crawlerFiles.ts'

const files = crawlerFiles()

describe('what the site tells crawlers and agents', () => {
  it('lets search engines read the site, but not make rooms or talk to signaling', () => {
    expect(files['robots.txt']).toBe('User-agent: *\nAllow: /\nDisallow: /new\nDisallow: /signaling\n\nSitemap: https://vmux.co/sitemap.xml\n')
  })

  it('lists the home page, the only page worth finding', () => {
    expect(files['sitemap.xml']).toContain('<url><loc>https://vmux.co/</loc></url>')
    expect(files['sitemap.xml']?.match(/<loc>/g)).toHaveLength(1)
  })

  it('tells an agent how to start a call', () => {
    const forAgents = files['llms.txt'] ?? ''
    expect(forAgents).toMatch(/^# vmux\n\n> /)
    expect(forAgents).toContain('curl https://vmux.co/new')
    expect(forAgents).toContain('{"url":"https://vmux.co/room/k3fp-9xqa-m2tc"}')
    expect(forAgents).toContain('up to 6 people')
  })

  it('warns an agent not to share the address that makes rooms', () => {
    expect(files['llms.txt']).toContain('Do not share https://vmux.co/new itself')
  })
})
