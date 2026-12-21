import type { ChannelStats, EncryptionStats, MediaStats, RouteStats } from '../rtc/callStats.ts'

const SEPARATOR = ' · '
const BYTE_UNITS = [
  { size: 1e9, unit: 'GB', digits: 2 },
  { size: 1e6, unit: 'MB', digits: 1 },
  { size: 1e3, unit: 'KB', digits: 1 },
]
const NOT_REPORTED = 'Not reported by this browser'

export function bytesText(bytes: number): string {
  const scale = BYTE_UNITS.find(({ size }) => bytes >= size)
  return scale ? `${(bytes / scale.size).toFixed(scale.digits)} ${scale.unit}` : `${bytes} B`
}

export function sentReceivedText(sent: number, received: number): string {
  return `${bytesText(sent)} / ${bytesText(received)}`
}

export function bitrateText(bitsPerSecond: number): string {
  return bitsPerSecond >= 1e6 ? `${(bitsPerSecond / 1e6).toFixed(1)} Mb/s` : `${Math.round(bitsPerSecond / 1e3)} kb/s`
}

export function routeText(route: RouteStats | null): string {
  if (!route) return 'Not settled yet'
  return joined([
    route.relayed ? 'Relayed' : 'Direct',
    `${route.local} ↔ ${route.remote}`,
    route.protocol.toUpperCase(),
    route.roundTripMs === null ? null : `${route.roundTripMs} ms round trip`,
    route.availableOutgoingBitsPerSecond === null ? null : `${bitrateText(route.availableOutgoingBitsPerSecond)} available`,
  ])
}

export function encryptionText(encryption: EncryptionStats | null): string {
  if (!encryption) return NOT_REPORTED
  return joined([encryption.dtls, encryption.cipher, encryption.srtp && `SRTP ${encryption.srtp}`]) || NOT_REPORTED
}

export type LabelledText = { label: string; text: string }

export function streamParts(stream: MediaStats): LabelledText {
  return {
    label: `${stream.kind === 'video' ? 'Video' : 'Audio'} ${stream.direction === 'sending' ? 'out' : 'in'}`,
    text: joined([
      stream.codec,
      stream.width && stream.height ? `${stream.width}×${stream.height}` : null,
      stream.framesPerSecond === null ? null : `${Math.round(stream.framesPerSecond)} fps`,
      stream.bitsPerSecond === null ? null : bitrateText(stream.bitsPerSecond),
      bytesText(stream.bytes),
      stream.packetsLost === null ? null : `${stream.packetsLost} packets lost`,
      stream.jitterMs === null ? null : `${stream.jitterMs} ms jitter`,
      stream.limitedBy && `limited by ${stream.limitedBy}`,
    ]),
  }
}

export function channelParts(channel: ChannelStats): LabelledText {
  return {
    label: `Channel ${channel.label}`,
    text: joined([
      channel.state,
      `${channel.messagesSent} messages out, ${channel.messagesReceived} in`,
      `${bytesText(channel.bytesSent)} out, ${bytesText(channel.bytesReceived)} in`,
    ]),
  }
}

function joined(parts: (string | null)[]): string {
  return parts.filter((part) => part !== null && part !== '').join(SEPARATOR)
}
