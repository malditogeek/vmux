const OPUS_FORMATS = /^a=rtpmap:(\d+) opus\//gim
const DTX_SETTING = /(^|;)\s*usedtx=\d/

export function withOpusDtx(sdp: string): string {
  const formats = new Set([...sdp.matchAll(OPUS_FORMATS)].map(([, format]) => format))
  return sdp.replace(/^a=fmtp:(\d+) (.*)$/gm, (line, format: string, settings: string) =>
    formats.has(format) ? `a=fmtp:${format} ${askingForDtx(settings.trimEnd())}${line.endsWith('\r') ? '\r' : ''}` : line,
  )
}

function askingForDtx(settings: string): string {
  return DTX_SETTING.test(settings) ? settings.replace(DTX_SETTING, '$1usedtx=1') : `${settings};usedtx=1`
}
