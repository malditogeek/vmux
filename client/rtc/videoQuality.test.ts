import { describe, expect, it } from 'vitest'
import { FakeStorage } from '../testing/fakeStorage.ts'
import { CROWD_VIDEO_QUALITY, DEFAULT_VIDEO_QUALITY, isCrowd, loadVideoQuality, saveVideoQuality, videoConstraints, type VideoQuality } from './videoQuality.ts'

describe('video quality', () => {
  it.each<[VideoQuality, number, number, number]>([
    ['low', 640, 360, 15],
    ['standard', 1280, 720, 30],
    ['high', 1920, 1080, 30],
  ])('asks the camera for %s as %i by %i at %i frames a second', (quality, width, height, frameRate) => {
    expect(videoConstraints(quality)).toEqual({ width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: frameRate } })
  })

  it('is high until someone chooses', () => {
    expect(DEFAULT_VIDEO_QUALITY).toBe('high')
    expect(loadVideoQuality(new FakeStorage())).toBe('high')
  })

  it('remembers the choice', () => {
    const storage = new FakeStorage()
    saveVideoQuality(storage, 'low')
    expect(loadVideoQuality(storage)).toBe('low')
  })

  it('ignores a stored choice it does not know', () => {
    const storage = new FakeStorage()
    storage.setItem('vmux.videoQuality', 'hologram')
    expect(loadVideoQuality(storage)).toBe('high')
  })

  it('calls four or more people a crowd', () => {
    expect([1, 2, 3, 4, 5, 6].filter(isCrowd)).toEqual([4, 5, 6])
  })

  it('is low in a crowd', () => {
    expect(CROWD_VIDEO_QUALITY).toBe('low')
  })
})
