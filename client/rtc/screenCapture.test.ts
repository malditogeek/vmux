import { describe, expect, it, vi } from 'vitest'
import { screenCaptureOf, TOUCH_FIRST } from './screenCapture.ts'

const capture = vi.fn(async () => new MediaStream())

describe('sharing a screen', () => {
  it('is offered on a computer whose browser can capture a screen', () => {
    expect(screenCaptureOf({ getDisplayMedia: capture, touchFirst: false })).toBe(capture)
  })

  it('is never offered on a phone or a tablet, even when its browser says it can capture a screen', () => {
    expect(screenCaptureOf({ getDisplayMedia: capture, touchFirst: true })).toBeUndefined()
  })

  it('is not offered where the browser cannot capture a screen', () => {
    expect(screenCaptureOf({ getDisplayMedia: undefined, touchFirst: false })).toBeUndefined()
  })

  it('takes a device whose main pointer is a finger, with no hover, as touch first', () => {
    expect(TOUCH_FIRST).toBe('(pointer: coarse) and (hover: none)')
  })
})
