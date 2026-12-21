import { isRecord, type JsonRecord } from '../../shared/untrustedJson.ts'

export type StreamDirection = 'sending' | 'receiving'
export type StreamKind = 'audio' | 'video'

export type MediaStats = {
  id: string
  direction: StreamDirection
  kind: StreamKind
  codec: string | null
  width: number | null
  height: number | null
  framesPerSecond: number | null
  bytes: number
  packets: number
  packetsLost: number | null
  jitterMs: number | null
  limitedBy: string | null
  audioLevel: number | null
  measuredAt: number | null
  bitsPerSecond: number | null
}

export type ChannelStats = { label: string; state: string; messagesSent: number; messagesReceived: number; bytesSent: number; bytesReceived: number }

export type RouteStats = {
  relayed: boolean
  local: string
  remote: string
  protocol: string
  roundTripMs: number | null
  availableOutgoingBitsPerSecond: number | null
}

export type EncryptionStats = { dtls: string | null; cipher: string | null; srtp: string | null; role: string | null }

export type LinkStats = {
  route: RouteStats | null
  encryption: EncryptionStats | null
  media: MediaStats[]
  channels: ChannelStats[]
  bytesSent: number
  bytesReceived: number
}

export type CallSummary = {
  connections: number
  direct: number
  relayed: number
  audio: Record<StreamDirection, number>
  video: Record<StreamDirection, number>
  channels: number
  bytesSent: number
  bytesReceived: number
}

export type StatsSource = { getStats(): Promise<{ forEach(visit: (entry: unknown) => void): void }> }

const DTLS_VERSIONS: Record<string, string> = { FEFF: 'DTLS 1.0', FEFD: 'DTLS 1.2', FEFC: 'DTLS 1.3' }
const RELAY = 'relay'
const MS_PER_SECOND = 1000
const BITS_PER_BYTE = 8

export async function statisticsOf(source: StatsSource): Promise<JsonRecord[]> {
  const entries: JsonRecord[] = []
  try {
    const report = await source.getStats()
    report.forEach((entry) => {
      if (isRecord(entry)) entries.push(entry)
    })
  } catch {
    return []
  }
  return entries
}

export function readLinkStats(entries: JsonRecord[]): LinkStats {
  const transport = entries.find((entry) => entry.type === 'transport') ?? null
  return {
    route: routeOf(transport, entries),
    encryption: transport && encryptionOf(transport),
    media: entries.flatMap((entry) => mediaOf(entry, entries)),
    channels: entries.filter((entry) => entry.type === 'data-channel').map(channelOf),
    bytesSent: numberOr(transport?.bytesSent, 0),
    bytesReceived: numberOr(transport?.bytesReceived, 0),
  }
}

export function withBitrates(current: LinkStats, previous: LinkStats | undefined): LinkStats {
  const before = new Map(previous?.media.map((stream) => [stream.id, stream]))
  return { ...current, media: current.media.map((stream) => ({ ...stream, bitsPerSecond: bitrateSince(stream, before.get(stream.id)) })) }
}

export function summarizeCall(links: LinkStats[]): CallSummary {
  const count = (kind: StreamKind, direction: StreamDirection) =>
    links.flatMap((link) => link.media).filter((stream) => stream.kind === kind && stream.direction === direction).length
  return {
    connections: links.length,
    direct: links.filter((link) => link.route?.relayed === false).length,
    relayed: links.filter((link) => link.route?.relayed === true).length,
    audio: { sending: count('audio', 'sending'), receiving: count('audio', 'receiving') },
    video: { sending: count('video', 'sending'), receiving: count('video', 'receiving') },
    channels: links.reduce((sum, link) => sum + link.channels.length, 0),
    bytesSent: links.reduce((sum, link) => sum + link.bytesSent, 0),
    bytesReceived: links.reduce((sum, link) => sum + link.bytesReceived, 0),
  }
}

function routeOf(transport: JsonRecord | null, entries: JsonRecord[]): RouteStats | null {
  const pair = selectedPair(transport, entries)
  if (!pair) return null
  const local = entryWithId(entries, pair.localCandidateId)
  const remote = entryWithId(entries, pair.remoteCandidateId)
  const localType = textOr(local?.candidateType, 'unknown')
  const remoteType = textOr(remote?.candidateType, 'unknown')
  return {
    relayed: localType === RELAY || remoteType === RELAY,
    local: localType,
    remote: remoteType,
    protocol: textOr(local?.protocol, 'unknown'),
    roundTripMs: secondsToMs(pair.currentRoundTripTime),
    availableOutgoingBitsPerSecond: numberOrNull(pair.availableOutgoingBitrate),
  }
}

function selectedPair(transport: JsonRecord | null, entries: JsonRecord[]): JsonRecord | null {
  const named = entryWithId(entries, transport?.selectedCandidatePairId)
  if (named) return named
  return entries.find((entry) => entry.type === 'candidate-pair' && entry.nominated === true && entry.state === 'succeeded') ?? null
}

function encryptionOf(transport: JsonRecord): EncryptionStats {
  const version = typeof transport.tlsVersion === 'string' ? transport.tlsVersion.toUpperCase() : null
  return {
    dtls: version === null ? null : (DTLS_VERSIONS[version] ?? version),
    cipher: textOrNull(transport.dtlsCipher),
    srtp: textOrNull(transport.srtpCipher),
    role: textOrNull(transport.dtlsRole),
  }
}

function mediaOf(entry: JsonRecord, entries: JsonRecord[]): MediaStats[] {
  const direction = entry.type === 'outbound-rtp' ? 'sending' : entry.type === 'inbound-rtp' ? 'receiving' : null
  if (direction === null || entry.active === false) return []
  if (entry.kind !== 'audio' && entry.kind !== 'video') return []
  const sending = direction === 'sending'
  return [
    {
      id: textOr(entry.id, ''),
      direction,
      kind: entry.kind,
      codec: codecName(entryWithId(entries, entry.codecId)),
      width: numberOrNull(entry.frameWidth),
      height: numberOrNull(entry.frameHeight),
      framesPerSecond: numberOrNull(entry.framesPerSecond),
      bytes: numberOr(sending ? entry.bytesSent : entry.bytesReceived, 0),
      packets: numberOr(sending ? entry.packetsSent : entry.packetsReceived, 0),
      packetsLost: numberOrNull(entry.packetsLost),
      jitterMs: secondsToMs(entry.jitter),
      limitedBy: sending ? limitationOf(entry.qualityLimitationReason) : null,
      audioLevel: numberOrNull(entry.audioLevel),
      measuredAt: numberOrNull(entry.timestamp),
      bitsPerSecond: null,
    },
  ]
}

function channelOf(entry: JsonRecord): ChannelStats {
  return {
    label: textOr(entry.label, ''),
    state: textOr(entry.state, 'unknown'),
    messagesSent: numberOr(entry.messagesSent, 0),
    messagesReceived: numberOr(entry.messagesReceived, 0),
    bytesSent: numberOr(entry.bytesSent, 0),
    bytesReceived: numberOr(entry.bytesReceived, 0),
  }
}

function bitrateSince(stream: MediaStats, earlier: MediaStats | undefined): number | null {
  if (!earlier || stream.measuredAt === null || earlier.measuredAt === null) return null
  const elapsedMs = stream.measuredAt - earlier.measuredAt
  if (elapsedMs <= 0) return null
  return Math.max(0, Math.round(((stream.bytes - earlier.bytes) * BITS_PER_BYTE * MS_PER_SECOND) / elapsedMs))
}

function codecName(codec: JsonRecord | null): string | null {
  const mimeType = textOrNull(codec?.mimeType)
  return mimeType === null ? null : (mimeType.split('/')[1] ?? mimeType)
}

function limitationOf(reason: unknown): string | null {
  return typeof reason === 'string' && reason !== 'none' ? reason : null
}

function entryWithId(entries: JsonRecord[], id: unknown): JsonRecord | null {
  if (typeof id !== 'string') return null
  return entries.find((entry) => entry.id === id) ?? null
}

function secondsToMs(seconds: unknown): number | null {
  return typeof seconds === 'number' && Number.isFinite(seconds) ? Math.round(seconds * MS_PER_SECOND) : null
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function numberOr(value: unknown, fallback: number): number {
  return numberOrNull(value) ?? fallback
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function textOr(value: unknown, fallback: string): string {
  return textOrNull(value) ?? fallback
}
