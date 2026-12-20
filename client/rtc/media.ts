import { videoConstraints, type VideoQuality } from './videoQuality.ts'

export type GetUserMedia = (constraints: MediaStreamConstraints) => Promise<MediaStream>

export type GetDisplayMedia = (options: DisplayMediaStreamOptions) => Promise<MediaStream>

const SHARP_RATHER_THAN_SMOOTH = 'detail'

export function requestMedia(getUserMedia: GetUserMedia, quality: VideoQuality): Promise<MediaStream> {
  return getUserMedia({ audio: true, video: videoConstraints(quality) })
}

export async function requestScreen(getDisplayMedia: GetDisplayMedia): Promise<MediaStream> {
  const screen = await getDisplayMedia({ video: true, audio: false })
  screen.getVideoTracks().forEach((track) => (track.contentHint = SHARP_RATHER_THAN_SMOOTH))
  return screen
}

export async function applyVideoQuality(stream: MediaStream, quality: VideoQuality): Promise<void> {
  const constraints = videoConstraints(quality)
  await Promise.allSettled(stream.getVideoTracks().map((track) => track.applyConstraints(constraints)))
}

export function stopMedia(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}
