const STORAGE_KEY = 'vmux.hideAddress'
const HIDDEN = 'hidden'
const SHOWN = 'shown'

export function loadHideAddress(storage: Storage): boolean {
  return storage.getItem(STORAGE_KEY) === HIDDEN
}

export function saveHideAddress(storage: Storage, hide: boolean): void {
  storage.setItem(STORAGE_KEY, hide ? HIDDEN : SHOWN)
}
