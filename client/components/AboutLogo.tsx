import { useState } from 'preact/hooks'
import type { Session } from '../session/session.ts'
import { AboutDialog } from './AboutDialog.tsx'
import { Logo } from './Logo.tsx'

const LABEL = 'About vmux'

export function AboutLogo({ session }: { session: Session }) {
  const [aboutOpen, setAboutOpen] = useState(false)

  return (
    <>
      <button type="button" class="brand" aria-label={LABEL} data-tip={LABEL} onClick={() => setAboutOpen(true)}>
        <Logo />
      </button>
      {aboutOpen && <AboutDialog session={session} onClose={() => setAboutOpen(false)} />}
    </>
  )
}
