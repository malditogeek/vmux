const MOST_EFFICIENT = ['video/vp9', 'video/av1']

export function mostEfficientFirst(codecs: RTCRtpCodec[]): RTCRtpCodec[] {
  return [...codecs].sort((one, other) => efficiencyRank(one) - efficiencyRank(other))
}

function efficiencyRank(codec: RTCRtpCodec): number {
  const rank = MOST_EFFICIENT.indexOf(codec.mimeType.toLowerCase())
  return rank === -1 ? MOST_EFFICIENT.length : rank
}
