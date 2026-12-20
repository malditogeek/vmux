import type { Identity } from '../identity/identity.ts'
import { Session } from '../session/session.ts'
import { fakeDisplay, type FakeDisplay } from './fakeDisplay.ts'
import { asMediaStream, FakeMediaStream, FakeRtcNetwork } from './fakeRtc.ts'
import { FakeSignalingHub } from './fakeSignalingHub.ts'

export const ana: Identity = { secret: 'a', name: 'Ana Lopez' }
export const bob: Identity = { secret: 'b', name: 'Bob' }
export const cleo: Identity = { secret: 'c', name: 'Cleo' }

export type Fixture = {
  hub: FakeSignalingHub
  network: FakeRtcNetwork
  cameraBlocked: { value: boolean }
  display: FakeDisplay
  capturesScreens: { value: boolean }
  sessionFor(identity: Identity): Session
}

export function createFixture(): Fixture {
  const hub = new FakeSignalingHub()
  const network = new FakeRtcNetwork()
  const cameraBlocked = { value: false }
  const display = fakeDisplay()
  const capturesScreens = { value: true }
  let streams = 0
  return {
    hub,
    network,
    cameraBlocked,
    display,
    capturesScreens,
    sessionFor: (identity) =>
      new Session({
        identity,
        signaling: hub.join(identity),
        createConnection: network.createConnection,
        getUserMedia: async () => {
          if (cameraBlocked.value) throw new DOMException('Permission denied', 'NotAllowedError')
          streams += 1
          return asMediaStream(new FakeMediaStream(`cam-${streams}`, ['audio', 'video']))
        },
        getDisplayMedia: capturesScreens.value ? display.getDisplayMedia : undefined,
        relayOnly: false,
        schedule: hub.scheduler.schedule,
        now: () => 0,
      }),
  }
}
