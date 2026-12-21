import { describe, expect, it } from 'vitest'
import type { MediaStats } from '../rtc/callStats.ts'
import { bitrateText, bytesText, channelParts, encryptionText, routeText, sentReceivedText, streamParts } from './callStatsText.ts'

const VIDEO_OUT: MediaStats = {
  id: 'OTV',
  direction: 'sending',
  kind: 'video',
  codec: 'VP9',
  width: 1280,
  height: 720,
  framesPerSecond: 30,
  bytes: 5_400_000,
  packets: 6000,
  packetsLost: null,
  jitterMs: null,
  limitedBy: 'bandwidth',
  audioLevel: null,
  measuredAt: 1,
  bitsPerSecond: 1_234_000,
}

describe('call statistics in words', () => {
  it('puts what was sent and received on one line', () => {
    expect(sentReceivedText(3_000, 5_400_000)).toBe('3.0 KB / 5.4 MB')
  })

  it.each([
    [0, '0 B'],
    [999, '999 B'],
    [3_000, '3.0 KB'],
    [5_400_000, '5.4 MB'],
    [2_100_000_000, '2.10 GB'],
  ])('writes %d bytes as %s', (bytes, text) => {
    expect(bytesText(bytes)).toBe(text)
  })

  it.each([
    [0, '0 kb/s'],
    [32_400, '32 kb/s'],
    [1_234_000, '1.2 Mb/s'],
  ])('writes %d bits a second as %s', (bitsPerSecond, text) => {
    expect(bitrateText(bitsPerSecond)).toBe(text)
  })

  it('describes a direct route and a relayed one', () => {
    const direct = { relayed: false, local: 'host', remote: 'srflx', protocol: 'udp', roundTripMs: 24, availableOutgoingBitsPerSecond: 2_500_000 }
    expect(routeText(direct)).toBe('Direct · host ↔ srflx · UDP · 24 ms round trip · 2.5 Mb/s available')
    expect(routeText({ ...direct, relayed: true, local: 'relay', roundTripMs: null, availableOutgoingBitsPerSecond: null })).toBe('Relayed · relay ↔ srflx · UDP')
    expect(routeText(null)).toBe('Not settled yet')
  })

  it('names the ciphers, and says when the browser does not', () => {
    expect(encryptionText({ dtls: 'DTLS 1.2', cipher: 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256', srtp: 'AES_CM_128_HMAC_SHA1_80', role: 'client' })).toBe(
      'DTLS 1.2 · TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256 · SRTP AES_CM_128_HMAC_SHA1_80',
    )
    expect(encryptionText({ dtls: null, cipher: null, srtp: null, role: null })).toBe('Not reported by this browser')
    expect(encryptionText(null)).toBe('Not reported by this browser')
  })

  it('names a stream, then gives its quality, its rate, what went by and what holds it back', () => {
    expect(streamParts(VIDEO_OUT)).toEqual({ label: 'Video out', text: 'VP9 · 1280×720 · 30 fps · 1.2 Mb/s · 5.4 MB · limited by bandwidth' })
    expect(
      streamParts({ ...VIDEO_OUT, direction: 'receiving', kind: 'audio', codec: 'opus', width: null, height: null, framesPerSecond: null, bitsPerSecond: null, bytes: 30_000, limitedBy: null, packetsLost: 4, jitterMs: 12 }),
    ).toEqual({ label: 'Audio in', text: 'opus · 30.0 KB · 4 packets lost · 12 ms jitter' })
  })

  it('names a data channel, then counts its messages and bytes', () => {
    expect(channelParts({ label: 'vmux', state: 'open', messagesSent: 12, messagesReceived: 14, bytesSent: 3_000, bytesReceived: 4_000 })).toEqual({
      label: 'Channel vmux',
      text: 'open · 12 messages out, 14 in · 3.0 KB out, 4.0 KB in',
    })
  })
})
