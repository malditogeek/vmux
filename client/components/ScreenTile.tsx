import type { Enlarge } from './spotlight.ts'
import type { TilePlace } from './tilePlaces.ts'
import { VideoTile } from './VideoTile.tsx'

type ScreenTileProps = { owner: string; screen: MediaStream; videoLabel: string; place: TilePlace | undefined; enlarge: Enlarge | undefined }

export function ScreenTile({ owner, screen, videoLabel, place, enlarge }: ScreenTileProps) {
  return <VideoTile name={`${owner} (screen)`} stream={screen} muted showsScreen videoLabel={videoLabel} place={place} enlarge={enlarge} />
}
