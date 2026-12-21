import { describe, expect, it } from 'vitest'
import { withOpusDtx } from './opusDtx.ts'

const LINES = (...lines: string[]) => `${lines.join('\r\n')}\r\n`

describe('Opus with silence left out', () => {
  it('asks for DTX on the Opus format line', () => {
    const sdp = LINES('m=audio 9 UDP/TLS/RTP/SAVPF 111 63', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111')
    expect(withOpusDtx(sdp)).toBe(
      LINES('m=audio 9 UDP/TLS/RTP/SAVPF 111 63', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1', 'a=rtpmap:63 red/48000/2', 'a=fmtp:63 111/111'),
    )
  })

  it('asks once, and turns a refusal into a request', () => {
    expect(withOpusDtx(LINES('a=rtpmap:109 opus/48000/2', 'a=fmtp:109 usedtx=1'))).toBe(LINES('a=rtpmap:109 opus/48000/2', 'a=fmtp:109 usedtx=1'))
    expect(withOpusDtx(LINES('a=rtpmap:109 opus/48000/2', 'a=fmtp:109 usedtx=0;stereo=1'))).toBe(LINES('a=rtpmap:109 opus/48000/2', 'a=fmtp:109 usedtx=1;stereo=1'))
  })

  it('leaves a description without Opus as it is', () => {
    const sdp = LINES('v=0', 'a=fingerprint:sha-256 AA:BB', 'a=rtpmap:96 VP8/90000', 'a=fmtp:96 x-google-start-bitrate=300')
    expect(withOpusDtx(sdp)).toBe(sdp)
  })
})
