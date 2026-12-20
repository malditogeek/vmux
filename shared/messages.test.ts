import { describe, expect, it } from 'vitest'
import { parseClientMessage, parseServerMessage, type ClientMessage, type ServerMessage } from './messages.ts'

const ana = '0a1b2c3d4e'
const bob = 'b0b0b0b0b0'

const validClientMessages: ClientMessage[] = [
  { type: 'hello', secret: 'f'.repeat(32) },
  { type: 'enter', room: 'k3fp-9xqa-m2tc' },
  { type: 'leave' },
  { type: 'signal', to: bob, payload: { kind: 'description', description: { type: 'offer', sdp: 'v=0' } } },
  { type: 'signal', to: bob, payload: { kind: 'candidate', candidate: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 } } },
]

const validServerMessages: ServerMessage[] = [
  { type: 'welcome', you: ana, iceServers: [{ urls: ['stun:localhost:3478'] }, { urls: ['turn:localhost:3478'], username: 'u', credential: 'c' }] },
  { type: 'peerPresent', peerId: bob, justArrived: false },
  { type: 'peerPresent', peerId: bob, justArrived: true },
  { type: 'peerLeft', peerId: bob },
  { type: 'signal', from: bob, payload: { kind: 'description', description: { type: 'answer', sdp: 'v=0' } } },
  { type: 'roomFull' },
  { type: 'replaced' },
]

describe('client messages', () => {
  it.each(validClientMessages)('round-trips %j', (message) => {
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message)
  })

  it.each([
    ['not json'],
    ['{"type":"nope"}'],
    ['null'],
    [JSON.stringify({ type: 'hello' })],
    [JSON.stringify({ type: 'hello', secret: '' })],
    [JSON.stringify({ type: 'hello', secret: 's'.repeat(129) })],
    [JSON.stringify({ type: 'enter', room: 'a b' })],
    [JSON.stringify({ type: 'enter', room: 'test' })],
    [JSON.stringify({ type: 'enter', room: 7 })],
    [JSON.stringify({ type: 'enter' })],
    [JSON.stringify({ type: 'signal', to: bob })],
    [JSON.stringify({ type: 'signal', to: bob, payload: { kind: 'description', description: { type: 'evil' } } })],
  ])('rejects %s', (raw) => {
    expect(parseClientMessage(raw)).toBeNull()
  })

  it('normalizes room names on enter', () => {
    const raw = JSON.stringify({ type: 'enter', room: 'K3FP-9XQA-M2TC' })
    expect(parseClientMessage(raw)).toEqual({ type: 'enter', room: 'k3fp-9xqa-m2tc' })
  })

  it('keeps only known fields, so a hello never carries an id', () => {
    const raw = JSON.stringify({ type: 'hello', id: ana, secret: 's', name: 'Ana', extra: 2 })
    expect(parseClientMessage(raw)).toEqual({ type: 'hello', secret: 's' })
  })
})

describe('server messages', () => {
  it('takes someone as already there unless the server says they just arrived', () => {
    expect(parseServerMessage(JSON.stringify({ type: 'peerPresent', peerId: bob }))).toEqual({ type: 'peerPresent', peerId: bob, justArrived: false })
    expect(parseServerMessage(JSON.stringify({ type: 'peerPresent', peerId: bob, justArrived: 'yes' }))).toEqual({
      type: 'peerPresent',
      peerId: bob,
      justArrived: false,
    })
  })

  it.each(validServerMessages)('round-trips %j', (message) => {
    expect(parseServerMessage(JSON.stringify(message))).toEqual(message)
  })

  it.each([
    ['garbage'],
    ['{"type":"peerLeft"}'],
    ['{"type":"peerPresent","peerId":"nobody"}'],
    ['{"type":"rejected","reason":"taken"}'],
    ['{"type":"welcome","iceServers":[]}'],
    ['{"type":"welcome","you":"nobody","iceServers":[]}'],
  ])('rejects %s', (raw) => {
    expect(parseServerMessage(raw)).toBeNull()
  })
})
