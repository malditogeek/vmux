import { MAX_STILL_BYTES } from '../../shared/still.ts'
import type { CaptureStill } from '../session/session.ts'
import { stillSizeFor } from './stillSize.ts'

const QUALITY = 0.8
const PREFERRED = 'image/webp'
const EVERYWHERE = 'image/jpeg'

export function browserStillCapture(): CaptureStill {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const canvas = document.createElement('canvas')

  return async (camera) => {
    if (video.srcObject !== camera) {
      video.srcObject = camera
      await video.play().catch(() => {})
    }
    const size = stillSizeFor({ width: video.videoWidth, height: video.videoHeight })
    const drawing = canvas.getContext('2d')
    if (!size || !drawing) return null
    canvas.width = size.width
    canvas.height = size.height
    drawing.drawImage(video, 0, 0, size.width, size.height)
    const still = await encoded(canvas)
    return still && still.size <= MAX_STILL_BYTES ? still.arrayBuffer() : null
  }
}

async function encoded(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const preferred = await asBlob(canvas, PREFERRED)
  return preferred?.type === PREFERRED ? preferred : asBlob(canvas, EVERYWHERE)
}

function asBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY))
}
