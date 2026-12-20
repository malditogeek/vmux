import { useEffect, useState } from 'preact/hooks'
import type { MicMeter } from '../rtc/micLevel.ts'

const SEGMENTS = 12

export function MicLevel({ stream, meter }: { stream: MediaStream; meter: MicMeter }) {
  const [lit, setLit] = useState(0)

  useEffect(() => meter(stream, (level) => setLit(Math.round(level * SEGMENTS))), [stream, meter])

  return (
    <div class="mic-level" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((lit / SEGMENTS) * 100)}>
      {Array.from({ length: SEGMENTS }, (_, segment) => (
        <span key={segment} class={segment < lit ? 'segment lit' : 'segment'} />
      ))}
    </div>
  )
}
