export const MAX_STILL_BYTES = 64 * 1024

export const STILL_EVERY_SECONDS = 3

export type StillType = 'image/jpeg' | 'image/webp'

export type Still = { type: StillType; bytes: ArrayBuffer }

const JPEG_START = [0xff, 0xd8, 0xff]
const RIFF = [0x52, 0x49, 0x46, 0x46]
const WEBP = [0x57, 0x45, 0x42, 0x50]
const WEBP_AT = 8

export function readStill(bytes: ArrayBuffer): Still | null {
  if (bytes.byteLength > MAX_STILL_BYTES) return null
  const start = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, WEBP_AT + WEBP.length))
  if (startsWith(start, JPEG_START, 0)) return { type: 'image/jpeg', bytes }
  if (startsWith(start, RIFF, 0) && startsWith(start, WEBP, WEBP_AT)) return { type: 'image/webp', bytes }
  return null
}

function startsWith(bytes: Uint8Array, expected: number[], offset: number): boolean {
  return bytes.length >= offset + expected.length && expected.every((value, index) => bytes[offset + index] === value)
}
