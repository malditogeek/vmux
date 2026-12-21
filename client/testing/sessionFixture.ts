import type { Identity } from '../identity/identity.ts'
import type { CameraFacing } from '../rtc/media.ts'
import { Session } from '../session/session.ts'
import { fakeDisplay, type FakeDisplay } from './fakeDisplay.ts'
import { asMediaStream, fakeCameraStream, FakeRtcNetwork } from './fakeRtc.ts'
import { FakeSignalingHub } from './fakeSignalingHub.ts'

export const ana: Identity = { secret: 'a', name: 'Ana Lopez' }
export const bob: Identity = { secret: 'b', name: 'Bob' }
export const cleo: Identity = { secret: 'c', name: 'Cleo' }
export const dan: Identity = { secret: 'd', name: 'Dan' }

export type Fixture = {
  hub: FakeSignalingHub
  network: FakeRtcNetwork
  cameraBlocked: { value: boolean }
  cameras: { count: number; facing: CameraFacing | null }
  display: FakeDisplay
  capturesScreens: { value: boolean }
  sessionFor(identity: Identity): Session
  offlineSessionFor(identity: Identity): Session
}

export function createFixture(): Fixture {
  const hub = new FakeSignalingHub()
  const network = new FakeRtcNetwork()
  const cameraBlocked = { value: false }
  const cameras: Fixture['cameras'] = { count: 1, facing: 'user' }
  const display = fakeDisplay()
  const capturesScreens = { value: true }
  let streams = 0
  const offlineSessionFor = (identity: Identity) =>
    new Session({
      identity,
      signaling: hub.join(identity),
      createConnection: network.createConnection,
      getUserMedia: async (constraints) => {
        if (cameraBlocked.value) throw new DOMException('Permission denied', 'NotAllowedError')
        streams += 1
        return asMediaStream(fakeCameraStream(`cam-${streams}`, constraints, cameras.facing ?? undefined))
      },
      countCameras: async () => cameras.count,
      getDisplayMedia: capturesScreens.value ? display.getDisplayMedia : undefined,
      relayOnly: false,
      schedule: hub.scheduler.schedule,
      now: () => 0,
    })
  return {
    hub,
    network,
    cameraBlocked,
    cameras,
    display,
    capturesScreens,
    offlineSessionFor,
    sessionFor: (identity) => {
      const session = offlineSessionFor(identity)
      session.connect()
      return session
    },
  }
}
