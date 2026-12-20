import { useState } from 'preact/hooks'
import { AboutDialog } from './AboutDialog.tsx'
import { Logo } from './Logo.tsx'

const LABEL = 'About vmux'

export function AboutLogo() {
  const [aboutOpen, setAboutOpen] = useState(false)

  return (
    <>
      <button type="button" class="brand" aria-label={LABEL} data-tip={LABEL} onClick={() => setAboutOpen(true)}>
        <Logo />
      </button>
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
    </>
  )
}
