import { describe, expect, it } from 'vitest'
import { asMediaStream, FakeMediaStream } from '../testing/fakeRtc.ts'
import { applyVideoQuality, requestMedia, requestScreen, stopMedia } from './media.ts'
import { videoConstraints } from './videoQuality.ts'

describe('media', () => {
  it('asks for the microphone and for the camera at the chosen quality', async () => {
    const requested: MediaStreamConstraints[] = []
    const stream = asMediaStream(new FakeMediaStream('local', ['audio']))
    const result = await requestMedia(async (asked) => {
      requested.push(asked)
      return stream
    }, 'low')
    expect(requested).toEqual([{ audio: true, video: videoConstraints('low') }])
    expect(result).toBe(stream)
  })

  it('asks for a screen, window or tab without its sound, and wants it sharp rather than smooth', async () => {
    const requested: DisplayMediaStreamOptions[] = []
    const screen = new FakeMediaStream('screen', ['video'])
    const result = await requestScreen(async (asked) => {
      requested.push(asked)
      return asMediaStream(screen)
    })
    expect(requested).toEqual([{ video: true, audio: false }])
    expect(result).toBe(screen)
    expect(screen.getVideoTracks().map((track) => track.contentHint)).toEqual(['detail'])
  })

  it('changes the quality of a camera that is already on', async () => {
    const stream = new FakeMediaStream('local', ['audio', 'video'])
    await applyVideoQuality(asMediaStream(stream), 'high')
    expect(stream.getVideoTracks().map((track) => track.constraints)).toEqual([videoConstraints('high')])
    expect(stream.getAudioTracks().map((track) => track.constraints)).toEqual([null])
  })

  it('keeps going when the camera cannot do the chosen quality', async () => {
    const stream = new FakeMediaStream('local', ['video'])
    stream.getVideoTracks().forEach((track) => (track.refusesConstraints = true))
    await expect(applyVideoQuality(asMediaStream(stream), 'high')).resolves.toBeUndefined()
  })

  it('stops every track to release the camera and microphone', () => {
    const stream = new FakeMediaStream('local', ['audio', 'video'])
    stopMedia(asMediaStream(stream))
    expect(stream.getTracks().every((track) => track.stopped)).toBe(true)
  })

  it('does nothing when there is no media', () => {
    expect(() => stopMedia(null)).not.toThrow()
  })
})
