import type { Session } from '../session/session.ts'
import { IconButton } from './IconButton.tsx'

export function CallControls({ session }: { session: Session }) {
  return (
    <>
      <IconButton icon="mic" offIcon="micOff" label="Microphone" pressed={session.micOn.value} onClick={() => session.toggleMic()} />
      <IconButton icon="camera" offIcon="cameraOff" label="Camera" pressed={session.cameraOn.value} onClick={() => session.toggleCamera()} />
    </>
  )
}
