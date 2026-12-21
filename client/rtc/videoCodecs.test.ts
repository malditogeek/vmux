import { describe, expect, it } from 'vitest'
import { mostEfficientFirst, videoCodecsFor } from './videoCodecs.ts'

const codec = (mimeType: string, sdpFmtpLine?: string): RTCRtpCodec => ({ mimeType, clockRate: 90000, ...(sdpFmtpLine && { sdpFmtpLine }) })

const names = (codecs: RTCRtpCodec[]) => codecs.map((each) => each.mimeType)

describe('video codecs', () => {
  it('puts VP9 first and AV1 second', () => {
    const browserOrder = [codec('video/VP8'), codec('video/H264'), codec('video/AV1'), codec('video/VP9')]
    expect(names(mostEfficientFirst(browserOrder))).toEqual(['video/VP9', 'video/AV1', 'video/VP8', 'video/H264'])
  })

  it('keeps the browser order among the rest, repair formats included', () => {
    const browserOrder = [codec('video/VP8'), codec('video/rtx'), codec('video/H264'), codec('video/red'), codec('video/ulpfec')]
    expect(names(mostEfficientFirst(browserOrder))).toEqual(names(browserOrder))
  })

  it('keeps the browser order among the profiles of one codec', () => {
    const browserOrder = [codec('video/VP8'), codec('video/VP9', 'profile-id=0'), codec('video/VP9', 'profile-id=2')]
    expect(mostEfficientFirst(browserOrder).map((each) => each.sdpFmtpLine)).toEqual(['profile-id=0', 'profile-id=2', undefined])
  })

  it('recognises codecs however the browser spells them', () => {
    expect(names(mostEfficientFirst([codec('video/H264'), codec('video/vp9')]))).toEqual(['video/vp9', 'video/H264'])
  })

  it('leaves the list it was given untouched', () => {
    const browserOrder = [codec('video/VP8'), codec('video/VP9')]
    mostEfficientFirst(browserOrder)
    expect(names(browserOrder)).toEqual(['video/VP8', 'video/VP9'])
  })

  it('puts H.264 first while a crowd holds the quality, as browsers usually encode it in hardware, once for each connection', () => {
    const browserOrder = [codec('video/VP8'), codec('video/H264', 'profile-level-id=42e01f'), codec('video/AV1'), codec('video/VP9'), codec('video/H264', 'profile-level-id=640c1f')]
    expect(videoCodecsFor(browserOrder, 'low').map((each) => each.sdpFmtpLine ?? each.mimeType)).toEqual([
      'profile-level-id=42e01f',
      'profile-level-id=640c1f',
      'video/VP9',
      'video/AV1',
      'video/VP8',
    ])
    expect(names(videoCodecsFor(browserOrder, 'standard'))[0]).toBe('video/H264')
    expect(names(videoCodecsFor(browserOrder, 'stills'))[0]).toBe('video/H264')
  })

  it('keeps the most efficient first while there is no crowd', () => {
    const browserOrder = [codec('video/VP8'), codec('video/H264'), codec('video/AV1'), codec('video/VP9')]
    expect(names(videoCodecsFor(browserOrder, 'none'))).toEqual(['video/VP9', 'video/AV1', 'video/VP8', 'video/H264'])
  })
})
