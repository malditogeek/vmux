import { describe, expect, it } from 'vitest'
import { assetRewritesFile } from './assetRewrites.ts'

describe('the addresses Cloudflare answers with another file', () => {
  it('answers every room with the room page, without sending the browser elsewhere', () => {
    expect(assetRewritesFile()).toBe('/room/* /room 200\n')
  })
})
