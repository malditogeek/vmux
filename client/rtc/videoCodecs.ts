import type { QualityHold } from './videoQuality.ts'

const MOST_EFFICIENT = ['video/vp9', 'video/av1']
const LIGHTEST_TO_ENCODE = ['video/h264', ...MOST_EFFICIENT]

export function videoCodecsFor(codecs: RTCRtpCodec[], hold: QualityHold): RTCRtpCodec[] {
  return hold === 'none' ? mostEfficientFirst(codecs) : inOrder(codecs, LIGHTEST_TO_ENCODE)
}

export function mostEfficientFirst(codecs: RTCRtpCodec[]): RTCRtpCodec[] {
  return inOrder(codecs, MOST_EFFICIENT)
}

function inOrder(codecs: RTCRtpCodec[], first: string[]): RTCRtpCodec[] {
  const rank = (codec: RTCRtpCodec) => {
    const found = first.indexOf(codec.mimeType.toLowerCase())
    return found === -1 ? first.length : found
  }
  return [...codecs].sort((one, other) => rank(one) - rank(other))
}
