export type MicMeter = (stream: MediaStream, onLevel: (level: number) => void) => () => void

const SILENCE = 128

export function loudness(samples: Uint8Array): number {
  const loudest = samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample - SILENCE)), 0)
  return loudest / SILENCE
}
