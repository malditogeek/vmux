import { describe, expect, it } from 'vitest'
import { readConfig } from './config.ts'

describe('server config', () => {
  it('defaults to port 5000 without STUN or TURN', () => {
    expect(readConfig({})).toEqual({ port: 5000, stunUrls: [], cloudflareTurn: null })
  })

  it('accepts port 0 for a random free port', () => {
    expect(readConfig({ PORT: '0' }).port).toBe(0)
  })

  it('reads comma separated STUN urls', () => {
    expect(readConfig({ STUN_URLS: 'stun:a.example:3478, stun:b.example:3478' }).stunUrls).toEqual([
      'stun:a.example:3478',
      'stun:b.example:3478',
    ])
  })

  it('reads the Cloudflare TURN key', () => {
    const config = readConfig({ CLOUDFLARE_TURN_KEY_ID: 'key-id', CLOUDFLARE_TURN_API_TOKEN: 'api-token' })
    expect(config.cloudflareTurn).toEqual({ keyId: 'key-id', apiToken: 'api-token' })
  })

  it('ignores a Cloudflare TURN key without its token', () => {
    expect(readConfig({ CLOUDFLARE_TURN_KEY_ID: 'key-id' }).cloudflareTurn).toBeNull()
  })

  it('rejects a port that is not a number', () => {
    expect(() => readConfig({ PORT: 'abc' })).toThrow('PORT must be a number between 0 and 65535')
  })
})
