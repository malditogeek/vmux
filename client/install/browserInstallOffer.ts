import { signal, type ReadonlySignal } from '@preact/signals'
import { isAppleTouch, offerFor, type Device, type InstallOffer } from './installOffer.ts'

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> }

export function browserInstallOffer(): ReadonlySignal<InstallOffer | null> {
  const device = thisDevice()
  const offer = signal<InstallOffer | null>(offerFor(device, null))
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    const sheet = event as InstallPromptEvent
    offer.value = offerFor(device, async () => {
      await sheet.prompt()
      offer.value = null
    })
  })
  addEventListener('appinstalled', () => (offer.value = null))
  return offer
}

function thisDevice(): Device {
  return {
    phone: matchMedia('(pointer: coarse)').matches,
    installed: matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    apple: isAppleTouch(navigator.userAgent, navigator.maxTouchPoints),
  }
}
