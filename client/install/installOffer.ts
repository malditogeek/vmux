export type Install = () => Promise<void>

export type InstallOffer = { kind: 'prompt'; install: Install } | { kind: 'steps' }

export type Device = { phone: boolean; installed: boolean; apple: boolean }

const STORAGE_KEY = 'vmux.installOffer'
const CLOSED = 'closed'

export function offerFor(device: Device, install: Install | null): InstallOffer | null {
  if (!device.phone || device.installed) return null
  if (install) return { kind: 'prompt', install }
  if (device.apple) return { kind: 'steps' }
  return null
}

export function isAppleTouch(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1)
}

export function loadInstallOfferClosed(storage: Storage): boolean {
  return storage.getItem(STORAGE_KEY) === CLOSED
}

export function closeInstallOffer(storage: Storage): void {
  storage.setItem(STORAGE_KEY, CLOSED)
}
