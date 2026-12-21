import type { InstallOffer } from '../install/installOffer.ts'
import { Icon } from './Icon.tsx'
import { IconButton } from './IconButton.tsx'

type InstallPanelProps = { offer: InstallOffer; onClose: () => void }

export function InstallPanel({ offer, onClose }: InstallPanelProps) {
  const install = async () => {
    if (offer.kind === 'prompt') await offer.install()
    onClose()
  }

  return (
    <aside class="install-offer ticked" aria-label="Install vmux">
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
        <button type="button" onClick={install}>
          <Icon name="install" />
          Install
        </button>
      )}
      <IconButton icon="close" label="Close" onClick={onClose} />
    </aside>
  )
}
