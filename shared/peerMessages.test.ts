import { describe, expect, it } from 'vitest'
import { isSafetyMessage, MAX_CHAT_LENGTH, MAX_STREAM_NAME_LENGTH, parsePeerMessage, type PeerMessage } from './peerMessages.ts'

const HEX_64 = 'a1'.repeat(32)

const validPeerMessages: PeerMessage[] = [
  { type: 'chat', text: 'hello' },
  { type: 'name', name: 'Ana' },
  { type: 'showing', camera: true, stills: false, screen: null },
  { type: 'showing', camera: true, stills: true, screen: null },
  { type: 'showing', camera: false, stills: false, screen: 'a1b2c3d4-0000-4000-8000-000000000000' },
  { type: 'safetyCommit', commitment: HEX_64 },
  { type: 'safetyNonce', nonce: HEX_64 },
  { type: 'safetyReveal', nonce: HEX_64 },
]

describe('peer messages', () => {
  it('reads what an older tab shows as no stills', () => {
    expect(parsePeerMessage(JSON.stringify({ type: 'showing', camera: true, screen: null }))).toEqual({ type: 'showing', camera: true, stills: false, screen: null })
  })

  it('refuses stills that are not a yes or a no', () => {
    expect(parsePeerMessage(JSON.stringify({ type: 'showing', camera: true, stills: 'yes', screen: null }))).toBeNull()
  })

  it.each(validPeerMessages)('round-trips %j', (message) => {
    expect(parsePeerMessage(JSON.stringify(message))).toEqual(message)
  })

  it.each([
    ['nope'],
    [JSON.stringify({ type: 'chat', text: '' })],
    [JSON.stringify({ type: 'chat', text: 'a'.repeat(MAX_CHAT_LENGTH + 1) })],
    [JSON.stringify({ type: 'name', name: '' })],
    [JSON.stringify({ type: 'name', name: '\u202E\u200B' })],
    [JSON.stringify({ type: 'showing' })],
    [JSON.stringify({ type: 'showing', camera: true })],
    [JSON.stringify({ type: 'showing', screen: null })],
    [JSON.stringify({ type: 'showing', camera: 'yes', screen: null })],
    [JSON.stringify({ type: 'showing', camera: true, screen: '' })],
    [JSON.stringify({ type: 'showing', camera: true, screen: 42 })],
    [JSON.stringify({ type: 'showing', camera: true, screen: 'a'.repeat(MAX_STREAM_NAME_LENGTH + 1) })],
    [JSON.stringify({ type: 'callRequest', media: 'video' })],
    [JSON.stringify({ type: 'safetyCommit' })],
    [JSON.stringify({ type: 'safetyCommit', commitment: HEX_64.slice(2) })],
    [JSON.stringify({ type: 'safetyCommit', commitment: `${HEX_64}a1` })],
    [JSON.stringify({ type: 'safetyCommit', commitment: 'g1'.repeat(32) })],
    [JSON.stringify({ type: 'safetyCommit', commitment: HEX_64.toUpperCase() })],
    [JSON.stringify({ type: 'safetyNonce', nonce: 42 })],
    [JSON.stringify({ type: 'safetyNonce', commitment: HEX_64 })],
    [JSON.stringify({ type: 'safetyReveal', nonce: 'zz'.repeat(32) })],
    [JSON.stringify({ type: 'safetyReveal' })],
  ])('rejects %s', (raw) => {
    expect(parsePeerMessage(raw)).toBeNull()
  })

  it('tells safety messages from the rest', () => {
    expect(validPeerMessages.map(isSafetyMessage)).toEqual([false, false, false, false, false, true, true, true])
  })

  it('trims names', () => {
    expect(parsePeerMessage(JSON.stringify({ type: 'name', name: '  Ana ' }))).toEqual({ type: 'name', name: 'Ana' })
  })

  it('takes a name without the characters a name cannot have', () => {
    expect(parsePeerMessage(JSON.stringify({ type: 'name', name: '<Ana>\u202E' }))).toEqual({ type: 'name', name: 'Ana' })
  })
})
