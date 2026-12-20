import { describe, expect, it } from 'vitest'
import { PAGE_SECURITY_HEADERS } from '../server/securityHeaders.ts'
import { assetHeadersFile } from './assetHeaders.ts'

describe('the headers Cloudflare sends with the site', () => {
  it('sends every page security header with every path', () => {
    const everyPath = rulesIn(assetHeadersFile())['/*'] ?? []
    expect(everyPath).toEqual(Object.entries(PAGE_SECURITY_HEADERS).map(([name, value]) => `${name}: ${value}`))
  })

  it('lets browsers keep the fingerprinted assets for good', () => {
    expect(rulesIn(assetHeadersFile())['/assets/*']).toEqual(['cache-control: public, max-age=31536000, immutable'])
  })
})

function rulesIn(file: string): Record<string, string[]> {
  const rules: Record<string, string[]> = {}
  let path = ''
  for (const line of file.split('\n').filter((text) => text.trim().length > 0)) {
    if (line.startsWith('  ')) rules[path]?.push(line.trim())
    else rules[(path = line)] = []
  }
  return rules
}
