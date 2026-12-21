import { useEffect, useState } from 'preact/hooks'
import type { MicMeter } from '../rtc/micLevel.ts'
import type { Session } from '../session/session.ts'
import { Lobby } from './Lobby.tsx'
import { Room } from './Room.tsx'

type RoomScreenProps = {
  session: Session
  roomName: string
  link: string
  copyText: (text: string) => Promise<void>
  meter: MicMeter
  started: boolean
  onLeave: () => void
}

export function RoomScreen({ session, roomName, link, copyText, meter, started, onLeave }: RoomScreenProps) {
  const [joined, setJoined] = useState(started)

  useEffect(() => {
    session.connect()
    void session.startMedia()
    if (started) session.join(roomName)
    return () => session.leave()
  }, [session, roomName])

  const join = () => {
    session.join(roomName)
    setJoined(true)
  }

  if (session.status.value === 'roomFull') {
    return (
      <main class="notice">
        <p>Room's full.</p>
        <a href="/">Home</a>
      </main>
    )
  }

  if (!joined) return <Lobby session={session} roomName={roomName} meter={meter} onJoin={join} />
  return <Room session={session} roomName={roomName} link={link} copyText={copyText} onLeave={onLeave} />
}
