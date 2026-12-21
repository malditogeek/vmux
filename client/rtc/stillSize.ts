export type Size = { width: number; height: number }

const STILL_BOX: Size = { width: 640, height: 360 }

export function stillSizeFor(camera: Size): Size | null {
  if (camera.width <= 0 || camera.height <= 0) return null
  const scale = Math.min(1, STILL_BOX.width / camera.width, STILL_BOX.height / camera.height)
  return { width: Math.round(camera.width * scale), height: Math.round(camera.height * scale) }
}
