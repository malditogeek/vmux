import type { ComponentChild } from 'preact'
import { useState } from 'preact/hooks'
import { AboutLogo } from '../components/AboutLogo.tsx'
import { AddressNotHidden } from '../components/AddressNotHidden.tsx'
import { CallControls } from '../components/CallControls.tsx'
import { ChatPanel } from '../components/ChatPanel.tsx'
import { CopyButton } from '../components/CopyButton.tsx'
import { HideAddressSwitch } from '../components/HideAddressSwitch.tsx'
import { IconButton } from '../components/IconButton.tsx'
import { OwnTile } from '../components/OwnTile.tsx'
import { QualityPicker } from '../components/QualityPicker.tsx'
import { ScreenTile } from '../components/ScreenTile.tsx'
import { useSpotlight, type Enlarge } from '../components/spotlight.ts'
import { ShareScreenButton } from '../components/ShareScreenButton.tsx'
import { VideoTile } from '../components/VideoTile.tsx'
import { NAME_NOT_KNOWN_YET, type Person, type SafetyCheck } from '../session/person.ts'
import type { Session } from '../session/session.ts'
import { placeTiles, type TilePlace } from '../components/tilePlaces.ts'

type RoomProps = { session: Session; roomName: string; link: string; copyText: (text: string) => Promise<void>; onLeave: () => void }

type OpenPanel = 'none' | 'chat' | 'quality'

export function Room({ session, roomName, link, copyText, onLeave }: RoomProps) {
  const [open, setOpen] = useState<OpenPanel>('none')
  const [linesSeen, setLinesSeen] = useState(0)
  const lines = session.roomChat.value
  const linesSoFar = session.chatLinesSoFar.value
  const others = tilesOfOthers(session)
  const tiles = [MY_TILE, ...others.map((tile) => tile.name)]
  const spotlight = useSpotlight(tiles, others.filter((tile) => tile.isScreen).map((tile) => tile.name))
  const places = placeTiles(others.length, spotlight.lit === null ? null : tiles.indexOf(spotlight.lit))
  const alone = session.people.value.length === 0
  const arrival = session.latestArrival.value
  const blocked = session.mediaBlocked.value
  const toggle = (panel: OpenPanel) => setOpen(open === panel ? 'none' : panel)

  return (
    <main class="room" data-chat={open === 'chat' ? 'open' : 'closed'}>
      <div class="tiles">
        <OwnTile session={session} place={places.mine} enlarge={spotlight.enlarge(MY_TILE)} />
        {others.map((tile, index) => tile.show(places.theirs[index], spotlight.enlarge(tile.name)))}
        <div class="room-notes">
          {blocked && <p>Camera and mic blocked. Chat still works.</p>}
          <AddressNotHidden session={session} />
        </div>
      </div>
      {open === 'chat' && <ChatPanel lines={lines} onSend={(text) => session.broadcastChat(text)} onRead={() => setLinesSeen(linesSoFar)} />}
      {open === 'quality' && (
        <div class="quality-panel">
          <QualityPicker quality={session.videoQualityInUse.value} crowded={session.crowded.value} onPick={(quality) => session.setVideoQuality(quality)} />
          {session.canHideAddress.value && <HideAddressSwitch on={session.hidesAddress.value} onSwitch={(hide) => session.setHideAddress(hide)} />}
        </div>
      )}
      <footer class="call-bar" role="group" aria-label="Room">
        <AboutLogo />
        <h1 class="value">{roomName}</h1>
        <CopyButton text={link} label="Copy link" copyText={copyText} />
        {alone && <p class="waiting">Share the link.</p>}
        {arrival && (
          <p class="arrival" role="status">
            {arrival.name.value ?? SOMEONE} joined.
          </p>
        )}
        <div class="room-actions">
          {session.localStream.value && <CallControls session={session} />}
          <ShareScreenButton session={session} />
          <IconButton icon="quality" label="Video quality" expanded={open === 'quality'} onClick={() => toggle('quality')} />
          <IconButton icon="chat" label="Chat" expanded={open === 'chat'} unread={open === 'chat' ? 0 : linesSoFar - linesSeen} onClick={() => toggle('chat')} />
          <IconButton icon="leave" label="Leave" primary onClick={onLeave} />
        </div>
      </footer>
    </main>
  )
}

type RoomTile = { name: string; isScreen: boolean; show: (place: TilePlace | undefined, enlarge: Enlarge | undefined) => ComponentChild }

function tilesOfOthers(session: Session): RoomTile[] {
  const myScreen = session.screen.value
  const mine = myScreen ? [screenTile(MY_SCREEN, session.name.value, myScreen, 'Your screen')] : []
  return [...mine, ...session.people.value.flatMap(tilesOf)]
}

function tilesOf(person: Person): RoomTile[] {
  const name = person.name.value ?? NAME_NOT_KNOWN_YET
  const screen = person.reachable.value ? person.screen.value : null
  const face: RoomTile = {
    name: person.id,
    isScreen: false,
    show: (place, enlarge) => <PersonTile key={person.id} person={person} place={place} enlarge={enlarge} />,
  }
  return screen ? [face, screenTile(`${person.id}-screen`, name, screen, `${name}'s screen`)] : [face]
}

function screenTile(name: string, owner: string, screen: MediaStream, videoLabel: string): RoomTile {
  return {
    name,
    isScreen: true,
    show: (place, enlarge) => <ScreenTile key={name} owner={owner} screen={screen} videoLabel={videoLabel} place={place} enlarge={enlarge} />,
  }
}

function PersonTile({ person, place, enlarge }: { person: Person; place: TilePlace | undefined; enlarge: Enlarge | undefined }) {
  const name = person.name.value ?? NAME_NOT_KNOWN_YET
  const reachable = person.reachable.value
  return (
    <VideoTile
      name={name}
      stream={reachable ? person.remoteStream.value : null}
      cameraOff={reachable && !person.showing.value.camera}
      trouble={reachable ? undefined : `Can't reach ${person.name.value ?? THEM}`}
      videoLabel={`${name}'s video`}
      place={place}
      enlarge={enlarge}
    >
      <span class="safety-code">
        <strong>{safetyCheckText(person.safetyCheck.value)}</strong>
      </span>
    </VideoTile>
  )
}

function safetyCheckText(check: SafetyCheck): string {
  if (check.outcome === 'agreed') return check.code
  return check.outcome === 'failed' ? 'Safety check failed' : SAFETY_CODE_NOT_KNOWN_YET
}

const SOMEONE = 'Someone'
const THEM = 'them'
const MY_TILE = 'me'
const MY_SCREEN = 'my-screen'
const SAFETY_CODE_NOT_KNOWN_YET = '···· ···· ····'
