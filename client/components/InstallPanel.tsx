import type { InstallOffer } from '../install/installOffer.ts'
import { Icon } from './Icon.tsx'

export function InstallPanel({ offer }: { offer: InstallOffer }) {
  return (
    <aside class="install-offer" aria-label="Install vmux">
      <div class="install-offer-words">
        <p class="label">Install vmux</p>
        <p>Start a call from your home screen.</p>
        {offer.kind === 'steps' && (
          <p class="install-steps">
            Tap Share
            <Icon name="share" />, then Add to Home Screen.
          </p>
        )}
      </div>
      {offer.kind === 'prompt' && (
        <button type="button" onClick={() => void offer.install()}>
          <Icon name="install" />
          Install
        </button>
      )}
    </aside>
  )
}
