import type { MicMeter } from '../rtc/micLevel.ts'

export type FakeMicMeter = { measure: MicMeter; listeningTo: MediaStream[]; hear(level: number): void }

export function fakeMicMeter(): FakeMicMeter {
  const listeners = new Map<MediaStream, (level: number) => void>()
  const meter: FakeMicMeter = {
    listeningTo: [],
    measure: (stream, onLevel) => {
      listeners.set(stream, onLevel)
      meter.listeningTo = [...listeners.keys()]
      return () => {
        listeners.delete(stream)
        meter.listeningTo = [...listeners.keys()]
      }
    },
    hear: (level) => listeners.forEach((onLevel) => onLevel(level)),
  }
  return meter
}
