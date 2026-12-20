import type { Session } from '../session/session.ts'
import { IconButton } from './IconButton.tsx'

export function ShareScreenButton({ session }: { session: Session }) {
  if (!session.canShareScreen) return null
  const sharing = session.screen.value !== null
  const toggle = () => (sharing ? session.stopSharingScreen() : void session.shareScreen())
  return <IconButton icon="screen" label="Share screen" pressed={sharing} onClick={toggle} />
}
