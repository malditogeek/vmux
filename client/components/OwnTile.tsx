import type { Enlarge } from './spotlight.ts'
import type { TilePlace } from './tilePlaces.ts'
import type { Session } from '../session/session.ts'
import { EditableName } from './EditableName.tsx'
import { VideoTile } from './VideoTile.tsx'

type OwnTileProps = { session: Session; place?: TilePlace; enlarge?: Enlarge | undefined }

export function OwnTile({ session, place, enlarge }: OwnTileProps) {
  const camera = session.localStream.value
  const cameraOff = camera ? !session.cameraOn.value : session.mediaBlocked.value
  const nameTag = <EditableName name={session.name.value} onRename={(name) => session.rename(name)} />
  return (
    <VideoTile
      name="You"
      stream={camera}
      muted
      mirrored
      cameraOff={cameraOff}
      videoLabel="Your video"
      place={place}
      enlarge={enlarge}
      nameTag={nameTag}
    />
  )
}
