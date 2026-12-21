import { describe, expect, it } from 'vitest'
import { FakeStorage } from '../testing/fakeStorage.ts'
import { closeInstallOffer, isAppleTouch, loadInstallOfferClosed, offerFor } from './installOffer.ts'

const androidPhone = { phone: true, installed: false, apple: false }
const iPhone = { phone: true, installed: false, apple: true }
const install = async () => {}

describe('offering to install vmux', () => {
  it('offers the install sheet on a phone whose browser has one', () => {
    expect(offerFor(androidPhone, install)).toEqual({ kind: 'prompt', install })
  })

  it('offers the steps on an iPhone, where no page can open the install sheet', () => {
    expect(offerFor(iPhone, null)).toEqual({ kind: 'steps' })
  })

  it('offers nothing on a phone that cannot install it', () => {
    expect(offerFor(androidPhone, null)).toBeNull()
  })

  it('offers nothing once vmux runs installed', () => {
    expect(offerFor({ ...androidPhone, installed: true }, install)).toBeNull()
    expect(offerFor({ ...iPhone, installed: true }, null)).toBeNull()
  })

  it('offers nothing on a computer, even when its browser could install', () => {
    expect(offerFor({ ...androidPhone, phone: false }, install)).toBeNull()
    expect(offerFor({ ...iPhone, phone: false }, null)).toBeNull()
  })
})

describe('telling Apple touch devices apart', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0, false],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36', 5, false],
  ])('%s with %i touch points', (userAgent, touchPoints, apple) => {
    expect(isAppleTouch(userAgent, touchPoints)).toBe(apple)
  })
})

describe('closing the offer', () => {
  it('is open until closed, then stays closed', () => {
    const storage = new FakeStorage()
    expect(loadInstallOfferClosed(storage)).toBe(false)
    closeInstallOffer(storage)
    expect(loadInstallOfferClosed(storage)).toBe(true)
  })
})
