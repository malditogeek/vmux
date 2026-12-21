import { describe, expect, it } from 'vitest'
import { FakeStorage } from '../testing/fakeStorage.ts'
import { canPickUnder, DEFAULT_VIDEO_QUALITY, holdFor, loadVideoQuality, qualityInUse, saveVideoQuality, videoConstraints, type VideoQuality } from './videoQuality.ts'

describe('video quality', () => {
  it.each<[VideoQuality, number, number, number]>([
    ['stills', 640, 360, 15],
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

  it('holds everyone at low from four people, and at stills from seven', () => {
    expect([1, 3, 4, 6, 7, 12].map(holdFor)).toEqual(['none', 'none', 'low', 'low', 'stills', 'stills'])
  })

  it.each<[VideoQuality, ReturnType<typeof holdFor>, VideoQuality]>([
    ['high', 'none', 'high'],
    ['stills', 'none', 'stills'],
    ['high', 'low', 'low'],
    ['stills', 'low', 'stills'],
    ['high', 'stills', 'stills'],
    ['low', 'stills', 'stills'],
  ])('uses %s, chosen while held at %s, as %s', (chosen, hold, used) => {
    expect(qualityInUse(chosen, hold)).toBe(used)
  })

  it('still lets you pick stills when held at low, and nothing when held at stills', () => {
    const pickable = (hold: ReturnType<typeof holdFor>) => (['stills', 'low', 'standard', 'high'] as const).filter((choice) => canPickUnder(choice, hold))
    expect(pickable('none')).toEqual(['stills', 'low', 'standard', 'high'])
    expect(pickable('low')).toEqual(['stills', 'low'])
    expect(pickable('stills')).toEqual([])
  })
})
