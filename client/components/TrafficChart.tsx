import { bitrateText } from './callStatsText.ts'
import { TRACE_HEIGHT, TRACE_WIDTH, traceOf, type Rate } from './callPictures.ts'

export function TrafficChart({ readings }: { readings: Rate[] }) {
  const latest = readings.at(-1)
  const busiest = Math.max(0, ...readings.flatMap(({ sent, received }) => [sent, received]))
  const now = latest ? `${bitrateText(latest.sent)} sent, ${bitrateText(latest.received)} received now` : 'measuring'
  return (
    <figure class="traffic">
      <figcaption class="peak">{`Peak ${bitrateText(busiest)}`}</figcaption>
      <svg viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={`Sent and received over the last minute: ${now}`}>
        <line class="baseline" x1={0} y1={TRACE_HEIGHT} x2={TRACE_WIDTH} y2={TRACE_HEIGHT} />
        <polyline class="received" points={traceOf(readings.map(({ received }) => received), busiest)} />
        <polyline class="sent" points={traceOf(readings.map(({ sent }) => sent), busiest)} />
      </svg>
      <ul class="legend" aria-hidden="true">
        <li>
          <span class="swatch sent" />
          {`Sent ${latest ? bitrateText(latest.sent) : '…'}`}
        </li>
        <li>
          <span class="swatch received" />
          {`Received ${latest ? bitrateText(latest.received) : '…'}`}
        </li>
      </ul>
    </figure>
  )
}
