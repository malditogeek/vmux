import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { PersonId } from '../../shared/personId.ts'
import { summarizeCall, withBitrates, type LinkStats } from '../rtc/callStats.ts'
import { NAME_NOT_KNOWN_YET, type SafetyCheck } from '../session/person.ts'
import type { PersonStats, Session } from '../session/session.ts'
import { FAQ_PATH, SAFETY_CODE_ANSWER } from '../../shared/site.ts'
import { CallMesh } from './CallMesh.tsx'
import { rateBetween, withReading, type Rate } from './callPictures.ts'
import { channelParts, encryptionText, routeText, sentReceivedText, streamParts, type LabelledText } from './callStatsText.ts'
import { IN_A_NEW_TAB } from './newTab.ts'
import { safetyCheckParts } from './safetyCheckText.ts'
import { TrafficChart } from './TrafficChart.tsx'

const READ_EVERY_MS = 1000

export function CallStats({ session }: { session: Session }) {
  const { readings, traffic } = useCallStats(session)

  return (
    <section class="call-stats" aria-label="This call">
      <h3 class="label">This call</h3>
      {readings && readings.length === 0 && <p>Nobody else is here yet.</p>}
      {readings && readings.length > 0 && (
        <div class="call-overview">
          <CallMesh myLinksRelayed={readings.map(({ stats }) => stats.route?.relayed ?? null)} />
          <TrafficChart readings={traffic} />
          <CallSummaryList links={readings.map(({ stats }) => stats)} />
        </div>
      )}
      {readings?.map((reading) => <PersonLink key={reading.person.id} reading={reading} />)}
    </section>
  )
}

function useCallStats(session: Session): { readings: PersonStats[] | null; traffic: Rate[] } {
  const [readings, setReadings] = useState<PersonStats[] | null>(null)
  const [traffic, setTraffic] = useState<Rate[]>([])
  const earlier = useRef(new Map<PersonId, LinkStats>())
  const readAt = useRef<number | null>(null)

  useEffect(() => {
    let showing = true
    const read = async () => {
      const latest = (await session.callStats()).map(({ person, stats }) => ({ person, stats: withBitrates(stats, earlier.current.get(person.id)) }))
      const now = performance.now()
      const rate =
        readAt.current === null
          ? null
          : rateBetween(
              earlier.current,
              latest.map(({ person, stats }) => ({ id: person.id, ...stats })),
              (now - readAt.current) / 1000,
            )
      readAt.current = now
      if (showing && rate) setTraffic((readings) => withReading(readings, rate))
      earlier.current = new Map(latest.map(({ person, stats }) => [person.id, stats]))
      if (showing) setReadings(latest)
    }
    void read()
    const reading = setInterval(() => void read(), READ_EVERY_MS)
    return () => {
      showing = false
      clearInterval(reading)
    }
  }, [session])

  return { readings, traffic }
}

function CallSummaryList({ links }: { links: LinkStats[] }) {
  const call = summarizeCall(links)
  return (
    <dl class="stats">
      <dt>Connections</dt>
      <dd>{`${call.connections} · ${call.direct} direct, ${call.relayed} relayed`}</dd>
      <dt>Audio streams</dt>
      <dd>{`${call.audio.sending} out, ${call.audio.receiving} in`}</dd>
      <dt>Video streams</dt>
      <dd>{`${call.video.sending} out, ${call.video.receiving} in`}</dd>
      <dt>Data channels</dt>
      <dd>{call.channels}</dd>
      <dt>Sent / received</dt>
      <dd>{sentReceivedText(call.bytesSent, call.bytesReceived)}</dd>
    </dl>
  )
}

function PersonLink({ reading: { person, stats } }: { reading: PersonStats }) {
  const name = person.name.value ?? NAME_NOT_KNOWN_YET
  return (
    <section class="link-stats" aria-label={name}>
      <h4 class="label">
        {name} <SafetyCode check={person.safetyCheck.value} />
      </h4>
      <dl class="stats">
        <dt>Route</dt>
        <dd>{routeText(stats.route)}</dd>
      </dl>
      <details class="link-details">
        <summary class="label">More</summary>
        <dl class="stats">
          <dt>Encryption</dt>
          <dd>{encryptionText(stats.encryption)}</dd>
          <dt>Sent / received</dt>
          <dd>{sentReceivedText(stats.bytesSent, stats.bytesReceived)}</dd>
          {[...stats.media.map(streamParts), ...stats.channels.map(channelParts)].map(({ label, text }: LabelledText) => (
            <Fragment key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
    </section>
  )
}


function SafetyCode({ check }: { check: SafetyCheck }) {
  const { named, rest } = safetyCheckParts(check)
  return (
    <span class="safety-code">
      (
      <a href={`${FAQ_PATH}#${SAFETY_CODE_ANSWER}`} {...IN_A_NEW_TAB}>
        {named}
      </a>
      {rest})
    </span>
  )
}
