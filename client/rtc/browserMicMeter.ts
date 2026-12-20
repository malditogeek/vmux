import { loudness, type MicMeter } from './micLevel.ts'

const SAMPLES = 256

export const browserMicMeter: MicMeter = (stream, onLevel) => {
  if (stream.getAudioTracks().length === 0) return () => {}
  const context = new AudioContext()
  const analyser = context.createAnalyser()
  analyser.fftSize = SAMPLES
  context.createMediaStreamSource(stream).connect(analyser)
  const samples = new Uint8Array(analyser.fftSize)
  let nextFrame = 0

  const measure = () => {
    analyser.getByteTimeDomainData(samples)
    onLevel(loudness(samples))
    nextFrame = requestAnimationFrame(measure)
  }
  measure()

  return () => {
    cancelAnimationFrame(nextFrame)
    void context.close()
  }
}
