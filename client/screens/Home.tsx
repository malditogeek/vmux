import { useState } from 'preact/hooks'
import { HowItWorks } from '../components/HowItWorks.tsx'
import { Icon } from '../components/Icon.tsx'
import { JoinRoomForm } from '../components/JoinRoomForm.tsx'
import { Logo } from '../components/Logo.tsx'

type HomeProps = { onStart: () => void; onJoin: (roomName: string) => void; canHideAddress: boolean }

export function Home({ onStart, onJoin, canHideAddress }: HomeProps) {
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
          </ul>
          <p class="caveat">
            Encryption helps, but don't trust any software with your life. vmux doesn't hide your IP address{canHideAddress && ' unless you tell it to'}.
          </p>
        </div>
      </div>
      <HowItWorks />
    </main>
  )
}
