import { describe, expect, it } from 'vitest'
import { FakeStorage } from '../testing/fakeStorage.ts'
import { loadHideAddress, saveHideAddress } from './addressPrivacy.ts'

describe('hiding my address', () => {
  it('is off until someone chooses it', () => {
    expect(loadHideAddress(new FakeStorage())).toBe(false)
  })

  it('remembers the choice, on and off again', () => {
    const storage = new FakeStorage()
    saveHideAddress(storage, true)
    expect(loadHideAddress(storage)).toBe(true)
    saveHideAddress(storage, false)
    expect(loadHideAddress(storage)).toBe(false)
  })

  it('is off when what was stored makes no sense', () => {
    const storage = new FakeStorage()
    storage.setItem('vmux.hideAddress', 'maybe')
    expect(loadHideAddress(storage)).toBe(false)
  })
})
