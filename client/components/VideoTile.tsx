import type { ComponentChildren } from 'preact'
import { placeProperties, type TilePlace } from './tilePlaces.ts'
import { Icon } from './Icon.tsx'
import { MediaView } from './MediaView.tsx'
import { SlidingText } from './SlidingText.tsx'
import { StillView } from './StillView.tsx'
import type { Enlarge } from './spotlight.ts'

type VideoTileProps = {
  name: string
  stream: MediaStream | null
  muted?: boolean
  cameraOff?: boolean
  trouble?: string | undefined
  showsScreen?: boolean
  mirrored?: boolean
  stills?: { still: Blob | null; speaking: boolean } | undefined
  videoLabel: string
  place?: TilePlace | undefined
  enlarge?: Enlarge | undefined
  nameTag?: ComponentChildren
  corner?: ComponentChildren
  children?: ComponentChildren
}

export function VideoTile({ name, stream, muted = false, cameraOff = false, trouble, showsScreen = false, mirrored = false, stills, videoLabel, place, enlarge, nameTag, corner, children }: VideoTileProps) {
  return (
    <section
      class="tile ticked"
      aria-label={name}
      data-place={place && placeName(place)}
      data-showing={showsScreen ? 'screen' : undefined}
      data-mirrored={mirrored || undefined}
      data-speaking={stills?.speaking || undefined}
      style={place && placeProperties(place)}
    >
      {stills ? (
        <>
          <StillView still={stills.still} label={`${name}'s stills`} />
          <MediaView kind="audio" stream={stream} label={`${name}'s sound`} />
        </>
      ) : (
        <MediaView kind="video" stream={stream} muted={muted} label={videoLabel} />
      )}
      {cameraOff && (
        <p class="camera-off label">
          <Icon name="cameraOff" />
          Camera off
        </p>
      )}
      {trouble && (
        <p class="tile-trouble label" role="status">
          {trouble}
        </p>
      )}
      {enlarge && <button type="button" class="tile-enlarge" aria-label="Enlarge" aria-pressed={enlarge.on} onClick={enlarge.toggle} />}
      {corner && <div class="tile-corner">{corner}</div>}
      <footer>
        <span class="name">{nameTag ?? <SlidingText text={name} />}</span>
        {children}
      </footer>
    </section>
  )
}

function placeName(place: TilePlace): 'corner' | 'stage' {
  return place === 'corner' ? 'corner' : 'stage'
}
