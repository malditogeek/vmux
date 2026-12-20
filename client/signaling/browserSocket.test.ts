import { describe, expect, it } from 'vitest'
import { signalingUrl } from './browserSocket.ts'

describe('signaling url', () => {
  it('uses ws on plain http', () => {
    expect(signalingUrl(new URL('http://localhost:5000/home') as unknown as Location)).toBe('ws://localhost:5000/ws')
  })

  it('uses wss on https', () => {
    expect(signalingUrl(new URL('https://vmux.example/room/x') as unknown as Location)).toBe('wss://vmux.example/ws')
  })
})
