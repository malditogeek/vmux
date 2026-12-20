import { AddressNotHidden } from '../components/AddressNotHidden.tsx'
import { CallControls } from '../components/CallControls.tsx'
import { HideAddressSwitch } from '../components/HideAddressSwitch.tsx'
import { Icon } from '../components/Icon.tsx'
import { MicLevel } from '../components/MicLevel.tsx'
import { OwnTile } from '../components/OwnTile.tsx'
import { QualityPicker } from '../components/QualityPicker.tsx'
import type { MicMeter } from '../rtc/micLevel.ts'
import type { Session } from '../session/session.ts'

type LobbyProps = { session: Session; roomName: string; meter: MicMeter; onJoin: () => void }

export function Lobby({ session, roomName, meter, onJoin }: LobbyProps) {
  const myStream = session.localStream.value

  return (
    <main class="lobby">
      <h1 class="value">{roomName}</h1>
      <OwnTile session={session} />
      {session.mediaBlocked.value && <p class="blocked">Camera and mic blocked. You can still join and chat.</p>}
      {myStream && (
        <div class="checks">
          <CallControls session={session} />
          <MicLevel stream={myStream} meter={meter} />
        </div>
      )}
      <QualityPicker quality={session.videoQuality.value} onPick={(quality) => session.setVideoQuality(quality)} />
      {session.canHideAddress.value && <HideAddressSwitch on={session.hidesAddress.value} onSwitch={(hide) => session.setHideAddress(hide)} />}
      <AddressNotHidden session={session} />
      <button type="button" class="primary" onClick={onJoin}>
        Join
        <Icon name="send" />
      </button>
    </main>
  )
}
