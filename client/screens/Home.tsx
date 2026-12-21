import { useState } from 'preact/hooks'
import { Icon } from '../components/Icon.tsx'
import { InstallPanel } from '../components/InstallPanel.tsx'
import { JoinRoomForm } from '../components/JoinRoomForm.tsx'
import { Logo } from '../components/Logo.tsx'
import type { InstallOffer } from '../install/installOffer.ts'
import { FAQ_PATH } from '../../shared/site.ts'

type HomeProps = { onStart: () => void; onJoin: (roomName: string) => void; canHideAddress: boolean; installOffer: InstallOffer | null }

export function Home({ onStart, onJoin, canHideAddress, installOffer }: HomeProps) {
  const [joining, setJoining] = useState(false)

  return (
    <main class="home">
      <div class="first-view">
        <div class="landing">
          <Logo drawsItself />
          <h1>Private video calls in one click.</h1>
          <div class="choices">
            <button type="button" class="primary" onClick={onStart}>
              <Icon name="camera" />
              Start video call
            </button>
            <button type="button" aria-expanded={joining} onClick={() => setJoining(!joining)}>
              <Icon name="enter" />
              Join video call
            </button>
          </div>
          {joining && <JoinRoomForm onJoin={onJoin} />}
          <ul class="facts label">
            <li>No account</li>
            <li>Encrypted end to end</li>
            <li>
              <a href="https://github.com/malditogeek/vmux">Open source</a>
            </li>
            <li>
              <a href={FAQ_PATH}>FAQ</a>
            </li>
          </ul>
          <p class="caveat">
            Encryption helps, but don't trust any software with your life. vmux doesn't hide your IP address{canHideAddress && ' unless you tell it to'}.
          </p>
        </div>
        {installOffer && <InstallPanel offer={installOffer} />}
      </div>
    </main>
  )
}
