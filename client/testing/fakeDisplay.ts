import type { GetDisplayMedia } from '../rtc/media.ts'
import { asMediaStream, FakeMediaStream } from './fakeRtc.ts'

export type FakeDisplay = {
  screens: FakeMediaStream[]
  pickerDismissed: boolean
  getDisplayMedia: GetDisplayMedia
}

export type PendingDisplay = { pickers: number; getDisplayMedia: GetDisplayMedia; pick(): FakeMediaStream }

export function fakeDisplay(): FakeDisplay {
  const display: FakeDisplay = {
    screens: [],
    pickerDismissed: false,
    getDisplayMedia: async () => {
      if (display.pickerDismissed) throw new DOMException('Permission denied', 'NotAllowedError')
      const screen = new FakeMediaStream(`screen-${display.screens.length}`, ['video'])
      display.screens.push(screen)
      return asMediaStream(screen)
    },
  }
  return display
}

export function pendingDisplay(): PendingDisplay {
  let resolve: ((screen: MediaStream) => void) | null = null
  const display: PendingDisplay = {
    pickers: 0,
    getDisplayMedia: () => {
      display.pickers += 1
      return new Promise<MediaStream>((done) => (resolve = done))
    },
    pick() {
      const screen = new FakeMediaStream('late-screen', ['video'])
      resolve?.(asMediaStream(screen))
      return screen
    },
  }
  return display
}

export function stopFromTheBrowser(screen: FakeMediaStream): void {
  screen.getVideoTracks().forEach((track) => track.onended?.())
}
