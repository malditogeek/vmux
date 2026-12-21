import { isOneOf } from '../../shared/untrustedJson.ts'

export const VIDEO_QUALITIES = ['stills', 'low', 'standard', 'high'] as const

export type VideoQuality = (typeof VIDEO_QUALITIES)[number]

export const DEFAULT_VIDEO_QUALITY: VideoQuality = 'high'

export type QualityHold = 'none' | 'standard' | 'low' | 'stills'

export const STANDARD_CROWD_SIZE = 4

export const LOW_CROWD_SIZE = 6

export const STILLS_CROWD_SIZE = 9

export const VIDEO_SIZES: Record<VideoQuality, { width: number; height: number; frameRate: number }> = {
  stills: { width: 640, height: 360, frameRate: 15 },
  low: { width: 640, height: 360, frameRate: 15 },
  standard: { width: 1280, height: 720, frameRate: 30 },
  high: { width: 1920, height: 1080, frameRate: 30 },
}

const STORAGE_KEY = 'vmux.videoQuality'

export function videoConstraints(quality: VideoQuality): MediaTrackConstraints {
  const { width, height, frameRate } = VIDEO_SIZES[quality]
  return { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: frameRate } }
}

export function holdFor(peopleInRoom: number): QualityHold {
  if (peopleInRoom >= STILLS_CROWD_SIZE) return 'stills'
  if (peopleInRoom >= LOW_CROWD_SIZE) return 'low'
  return peopleInRoom >= STANDARD_CROWD_SIZE ? 'standard' : 'none'
}

export function qualityInUse(chosen: VideoQuality, hold: QualityHold): VideoQuality {
  if (hold === 'none') return chosen
  return lightness(chosen) <= lightness(hold) ? chosen : hold
}

export function canPickUnder(choice: VideoQuality, hold: QualityHold): boolean {
  if (hold === 'none') return true
  return hold !== 'stills' && lightness(choice) <= lightness(hold)
}

function lightness(quality: VideoQuality): number {
  return VIDEO_QUALITIES.indexOf(quality)
}

export function loadVideoQuality(storage: Storage): VideoQuality {
  const stored = storage.getItem(STORAGE_KEY)
  return isOneOf(stored, VIDEO_QUALITIES) ? stored : DEFAULT_VIDEO_QUALITY
}

export function saveVideoQuality(storage: Storage, quality: VideoQuality): void {
  storage.setItem(STORAGE_KEY, quality)
}
