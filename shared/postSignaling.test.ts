import { describe, expect, it } from 'vitest'
import { parsePostReply, parsePostRequest } from './postSignaling.ts'

const mailbox = 'a3f09c1e5b7d4f6a8c2e0b9d1f3a5c7e'

describe('requests of signaling over POST', () => {
  it('reads each kind of request', () => {
    expect(parsePostRequest('{"type":"open"}')).toEqual({ type: 'open' })
    expect(parsePostRequest(JSON.stringify({ type: 'send', mailbox, frames: ['{"type":"leave"}'] }))).toEqual({
      type: 'send',
      mailbox,
      frames: ['{"type":"leave"}'],
    })
    expect(parsePostRequest(JSON.stringify({ type: 'collect', mailbox }))).toEqual({ type: 'collect', mailbox })
    expect(parsePostRequest(JSON.stringify({ type: 'close', mailbox }))).toEqual({ type: 'close', mailbox })
  })

  it('drops whatever is added to a request', () => {
    expect(parsePostRequest(JSON.stringify({ type: 'collect', mailbox, frames: ['x'], extra: 1 }))).toEqual({ type: 'collect', mailbox })
  })

  it('rejects garbage and unknown kinds', () => {
    expect(parsePostRequest('not json')).toBeNull()
    expect(parsePostRequest('[]')).toBeNull()
    expect(parsePostRequest('{"type":"peek"}')).toBeNull()
  })

  it('rejects a request that names no mailbox, or one too long to be ours', () => {
    expect(parsePostRequest('{"type":"collect"}')).toBeNull()
    expect(parsePostRequest(JSON.stringify({ type: 'collect', mailbox: '' }))).toBeNull()
    expect(parsePostRequest(JSON.stringify({ type: 'close', mailbox: 'x'.repeat(65) }))).toBeNull()
    expect(parsePostRequest(JSON.stringify({ type: 'send', mailbox: 7, frames: [] }))).toBeNull()
  })

  it('rejects frames that are not all text', () => {
    expect(parsePostRequest(JSON.stringify({ type: 'send', mailbox }))).toBeNull()
    expect(parsePostRequest(JSON.stringify({ type: 'send', mailbox, frames: 'leave' }))).toBeNull()
    expect(parsePostRequest(JSON.stringify({ type: 'send', mailbox, frames: ['ok', { type: 'leave' }] }))).toBeNull()
  })
})

describe('replies of signaling over POST', () => {
  it('reads the mailbox it was given and the frames it collected', () => {
    expect(parsePostReply(JSON.stringify({ mailbox }))).toEqual({ mailbox })
    expect(parsePostReply('{"frames":["a","b"]}')).toEqual({ frames: ['a', 'b'] })
    expect(parsePostReply('{}')).toEqual({})
  })

  it('rejects garbage, a mailbox that is not text and frames that are not all text', () => {
    expect(parsePostReply('<html>')).toBeNull()
    expect(parsePostReply('{"mailbox":7}')).toBeNull()
    expect(parsePostReply('{"frames":[1]}')).toBeNull()
  })
})
