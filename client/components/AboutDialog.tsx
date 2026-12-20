import { Dialog } from './Dialog.tsx'
import { Logo } from './Logo.tsx'

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="About" onClose={onClose}>
      <Logo />
      <p>Video, sound and chat go straight from browser to browser, encrypted. The server only introduces you.</p>
      <p>Read the safety code out loud. If both screens match, nobody is listening in.</p>
      <p>
        <a href="https://github.com/malditogeek/vmux">Open source</a>
      </p>
    </Dialog>
  )
}
