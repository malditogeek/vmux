import type { InstallOffer } from '../install/installOffer.ts'
import { Icon } from './Icon.tsx'

export function InstallPanel({ offer }: { offer: InstallOffer }) {
  return (
    <aside class="install-offer" aria-label="Install vmux">
      <div class="install-offer-words">
        <p>Start a call from your home screen.</p>
        {offer.kind === 'steps' && (
          <p class="install-steps">
            Tap{' '}
            <span class="unbroken">
              Share
              <Icon name="share" />,
            </span>{' '}
            then Add to Home Screen.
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
