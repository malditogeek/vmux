import { describe, expect, it } from 'vitest'
import { crawlerFiles } from './crawlerFiles.ts'

const files = crawlerFiles()

describe('what the site tells crawlers and agents', () => {
  it('lets search engines read the site, but not make rooms or talk to signaling', () => {
    expect(files['robots.txt']).toBe('User-agent: *\nAllow: /\nDisallow: /new\nDisallow: /signaling\n\nSitemap: https://vmux.co/sitemap.xml\n')
  })

  it('lists the home page and the questions and answers, the only pages worth finding', () => {
    expect(files['sitemap.xml']).toContain('<url><loc>https://vmux.co/</loc></url>')
    expect(files['sitemap.xml']).toContain('<url><loc>https://vmux.co/faq</loc></url>')
    expect(files['sitemap.xml']?.match(/<loc>/g)).toHaveLength(2)
  })

  it('points an agent to the questions and answers', () => {
    expect(files['llms.txt']).toContain('[Questions and answers](https://vmux.co/faq)')
  })

  it('tells an agent how to start a call', () => {
    const forAgents = files['llms.txt'] ?? ''
    expect(forAgents).toMatch(/^# vmux\n\n> /)
    expect(forAgents).toContain('curl https://vmux.co/new')
    expect(forAgents).toContain('{"url":"https://vmux.co/room/k3fp-9xqa-m2tc"}')
    expect(forAgents).toContain('up to 12 people')
  })

  it('warns an agent not to share the address that makes rooms', () => {
    expect(files['llms.txt']).toContain('Do not share https://vmux.co/new itself')
  })
})
