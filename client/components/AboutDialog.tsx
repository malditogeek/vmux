import { FAQ_PATH } from '../../shared/site.ts'
import type { Session } from '../session/session.ts'
import { CallStats } from './CallStats.tsx'
import { Dialog } from './Dialog.tsx'
import { Logo } from './Logo.tsx'
import { IN_A_NEW_TAB } from './newTab.ts'

export function AboutDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  return (
    <Dialog title="About" wide onClose={onClose}>
      <div class="about-head">
        <Logo />
        <ul class="about-links label">
          <li>
            <a href={FAQ_PATH} {...IN_A_NEW_TAB}>
              FAQ
            </a>
          </li>
          <li>
            <a href="https://github.com/malditogeek/vmux" {...IN_A_NEW_TAB}>
              Open source
            </a>
          </li>
        </ul>
      </div>
      <CallStats session={session} />
    </Dialog>
  )
}
