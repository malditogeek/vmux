import { describe, expect, it } from 'vitest'
import { readLinkStats, summarizeCall, withBitrates, type LinkStats } from './callStats.ts'

const CHROME_REPORT = [
  {
    id: 'T01',
    type: 'transport',
    timestamp: 10_000,
    bytesSent: 900_000,
    bytesReceived: 1_200_000,
    dtlsState: 'connected',
    tlsVersion: 'FEFD',
    dtlsCipher: 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256',
    srtpCipher: 'AES_CM_128_HMAC_SHA1_80',
    dtlsRole: 'client',
    selectedCandidatePairId: 'CP1',
  },
  { id: 'CP0', type: 'candidate-pair', localCandidateId: 'L2', remoteCandidateId: 'R2', state: 'failed' },
  {
    id: 'CP1',
    type: 'candidate-pair',
    localCandidateId: 'L1',
    remoteCandidateId: 'R1',
    state: 'succeeded',
    nominated: true,
    currentRoundTripTime: 0.024,
    availableOutgoingBitrate: 2_500_000,
  },
  { id: 'L1', type: 'local-candidate', candidateType: 'host', protocol: 'udp' },
  { id: 'R1', type: 'remote-candidate', candidateType: 'srflx', protocol: 'udp' },
  { id: 'L2', type: 'local-candidate', candidateType: 'relay', protocol: 'udp' },
  { id: 'R2', type: 'remote-candidate', candidateType: 'relay', protocol: 'udp' },
  { id: 'COV', type: 'codec', mimeType: 'video/VP9' },
  { id: 'COA', type: 'codec', mimeType: 'audio/opus' },
  {
    id: 'OTV',
    type: 'outbound-rtp',
    kind: 'video',
    timestamp: 10_000,
    codecId: 'COV',
    bytesSent: 500_000,
    packetsSent: 600,
    frameWidth: 1280,
    frameHeight: 720,
    framesPerSecond: 30,
    qualityLimitationReason: 'bandwidth',
    active: true,
  },
  { id: 'OTA', type: 'outbound-rtp', kind: 'audio', timestamp: 10_000, codecId: 'COA', bytesSent: 40_000, packetsSent: 500 },
  { id: 'OTOLD', type: 'outbound-rtp', kind: 'video', timestamp: 10_000, bytesSent: 9, packetsSent: 1, active: false },
  {
    id: 'ITV',
    type: 'inbound-rtp',
    kind: 'video',
    timestamp: 10_000,
    codecId: 'COV',
    bytesReceived: 700_000,
    packetsReceived: 800,
    packetsLost: 4,
    jitter: 0.012,
    frameWidth: 640,
    frameHeight: 360,
    framesPerSecond: 24,
  },
  { id: 'ITA', type: 'inbound-rtp', kind: 'audio', timestamp: 10_000, codecId: 'COA', bytesReceived: 30_000, packetsReceived: 400, packetsLost: 0, jitter: 0.003, audioLevel: 0.25 },
  { id: 'D1', type: 'data-channel', label: 'vmux', state: 'open', messagesSent: 12, messagesReceived: 14, bytesSent: 3_000, bytesReceived: 4_000 },
]

describe('reading the statistics of one connection', () => {
  const stats = readLinkStats(CHROME_REPORT)

  it('finds the route the connection settled on', () => {
    expect(stats.route).toEqual({ relayed: false, local: 'host', remote: 'srflx', protocol: 'udp', roundTripMs: 24, availableOutgoingBitsPerSecond: 2_500_000 })
  })

  it('names how the connection is encrypted', () => {
    expect(stats.encryption).toEqual({
      dtls: 'DTLS 1.2',
      cipher: 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256',
      srtp: 'AES_CM_128_HMAC_SHA1_80',
      role: 'client',
    })
  })

  it('counts what went over the wire in each direction', () => {
    expect(stats.bytesSent).toBe(900_000)
    expect(stats.bytesReceived).toBe(1_200_000)
  })

  it('lists the media streams still going, with their quality', () => {
    expect(stats.media.map(({ direction, kind }) => `${direction} ${kind}`)).toEqual(['sending video', 'sending audio', 'receiving video', 'receiving audio'])
    expect(stats.media[0]).toMatchObject({ codec: 'VP9', width: 1280, height: 720, framesPerSecond: 30, bytes: 500_000, limitedBy: 'bandwidth' })
    expect(stats.media[2]).toMatchObject({ codec: 'VP9', width: 640, height: 360, bytes: 700_000, packetsLost: 4, jitterMs: 12 })
    expect(stats.media[3]).toMatchObject({ codec: 'opus', width: null, packetsLost: 0, audioLevel: 0.25 })
    expect(stats.media[2]?.audioLevel).toBeNull()
  })

  it('lists the data channels', () => {
    expect(stats.channels).toEqual([{ label: 'vmux', state: 'open', messagesSent: 12, messagesReceived: 14, bytesSent: 3_000, bytesReceived: 4_000 }])
  })

  it('calls a route through a relay relayed', () => {
    const relayed = CHROME_REPORT.map((entry) => (entry.id === 'T01' ? { ...entry, selectedCandidatePairId: 'CP0' } : entry))
    expect(readLinkStats(relayed).route).toMatchObject({ relayed: true, local: 'relay', remote: 'relay' })
  })

  it('finds the nominated pair when the browser names no selected one', () => {
    const unnamed = CHROME_REPORT.map((entry) => (entry.id === 'T01' ? { ...entry, selectedCandidatePairId: undefined } : entry))
    expect(readLinkStats(unnamed).route).toMatchObject({ local: 'host', remote: 'srflx' })
  })

  it('reads DTLS 1.3 and leaves out what the browser does not say', () => {
    const sparse = readLinkStats([{ id: 'T', type: 'transport', tlsVersion: 'FEFC' }])
    expect(sparse.encryption).toEqual({ dtls: 'DTLS 1.3', cipher: null, srtp: null, role: null })
    expect(sparse.route).toBeNull()
    expect(sparse.bytesSent).toBe(0)
  })

  it('makes nothing up from an empty report', () => {
    expect(readLinkStats([])).toEqual({ route: null, encryption: null, media: [], channels: [], bytesSent: 0, bytesReceived: 0 })
  })
})

describe('bitrates between two readings', () => {
  const earlier = readLinkStats(CHROME_REPORT)
  const later = readLinkStats(
    CHROME_REPORT.map((entry) => (entry.id === 'OTV' ? { ...entry, timestamp: 12_000, bytesSent: 750_000 } : entry.id === 'ITA' ? { ...entry, timestamp: 12_000 } : entry)),
  )

  it('works out bits per second from the bytes that went by', () => {
    const rates = withBitrates(later, earlier)
    expect(rates.media.find((stream) => stream.id === 'OTV')?.bitsPerSecond).toBe(1_000_000)
    expect(rates.media.find((stream) => stream.id === 'ITA')?.bitsPerSecond).toBe(0)
  })

  it('has no rate for a stream seen once, or with no time gone by', () => {
    expect(withBitrates(later, undefined).media.every((stream) => stream.bitsPerSecond === null)).toBe(true)
    expect(withBitrates(later, earlier).media.find((stream) => stream.id === 'OTA')?.bitsPerSecond).toBeNull()
  })
})

describe('the call as a whole', () => {
  const direct = readLinkStats(CHROME_REPORT)
  const relayed: LinkStats = { ...direct, route: direct.route && { ...direct.route, relayed: true } }

  it('counts connections, streams and data across everyone', () => {
    expect(summarizeCall([direct, relayed])).toEqual({
      connections: 2,
      direct: 1,
      relayed: 1,
      audio: { sending: 2, receiving: 2 },
      video: { sending: 2, receiving: 2 },
      channels: 2,
      bytesSent: 1_800_000,
      bytesReceived: 2_400_000,
    })
  })
})
