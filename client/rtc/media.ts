import { videoConstraints, type VideoQuality } from './videoQuality.ts'

export type GetUserMedia = (constraints: MediaStreamConstraints) => Promise<MediaStream>

export type GetDisplayMedia = (options: DisplayMediaStreamOptions) => Promise<MediaStream>

export type CountCameras = () => Promise<number>

export type CameraFacing = 'user' | 'environment'

export type OpenedCamera = { stream: MediaStream; facing: CameraFacing }

const CAMERA_FACINGS: readonly string[] = ['user', 'environment'] satisfies CameraFacing[]

const SHARP_RATHER_THAN_SMOOTH = 'detail'

export function requestMedia(getUserMedia: GetUserMedia, quality: VideoQuality): Promise<MediaStream> {
  return getUserMedia({ audio: true, video: videoConstraints(quality) })
}

export function requestCameraFacing(getUserMedia: GetUserMedia, quality: VideoQuality, facing: CameraFacing): Promise<MediaStream> {
  return getUserMedia({ audio: false, video: { ...videoConstraints(quality), facingMode: { exact: facing } } })
}

export function isNoCameraFacing(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'OverconstrainedError'
}

export function oppositeFacing(facing: CameraFacing): CameraFacing {
  return facing === 'user' ? 'environment' : 'user'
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

export function facingOf(stream: MediaStream): CameraFacing | null {
  const facingMode = stream.getVideoTracks()[0]?.getSettings().facingMode
  return facingMode !== undefined && CAMERA_FACINGS.includes(facingMode) ? (facingMode as CameraFacing) : null
}

export function stopMedia(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}
