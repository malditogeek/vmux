import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Identity } from '../identity/identity.ts'
import { videoConstraints, type VideoQuality } from '../rtc/videoQuality.ts'
import type { CameraFacing, GetDisplayMedia } from '../rtc/media.ts'
import { fakeDisplay, pendingDisplay, stopFromTheBrowser, type FakeDisplay } from '../testing/fakeDisplay.ts'
import { FakeMediaStream, FakeRtcNetwork, asMediaStream, facingAskedFor, fakeCameraStream } from '../testing/fakeRtc.ts'
import { FakeSignalingHub } from '../testing/fakeSignalingHub.ts'
import { Session } from './session.ts'
import type { Person, SafetyCheck } from './person.ts'

const room = 'k3fp-9xqa-m2tc'
const ana: Identity = { secret: 'a', name: 'Ana' }
const bob: Identity = { secret: 'b', name: 'Bob' }

type Camera = {
  streams: FakeMediaStream[]
  requests: MediaStreamConstraints[]
  blocked: boolean
  facing: CameraFacing | null
  count: number
  refuses: CameraFacing | null
  busy: CameraFacing | null
  liveCamerasWhenAsked: number[]
  holdsNextRequest: boolean
  releaseRequest: () => void
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  countCameras: () => Promise<number>
}

const A_STILL = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 7]).buffer
const stillsCaptured: string[] = []

const liveCameras = (streams: FakeMediaStream[]) => streams.flatMap((stream) => stream.getVideoTracks()).filter((track) => !track.stopped).length

function camera(): Camera {
  const device: Camera = {
    streams: [],
    requests: [],
    blocked: false,
    facing: 'user',
    count: 2,
    refuses: null,
    busy: null,
    liveCamerasWhenAsked: [],
    holdsNextRequest: false,
    releaseRequest: () => {},
    getUserMedia: async (constraints) => {
      device.requests.push(constraints)
      device.liveCamerasWhenAsked.push(liveCameras(device.streams))
      if (device.holdsNextRequest) {
        device.holdsNextRequest = false
        await new Promise<void>((release) => (device.releaseRequest = release))
      }
      if (device.blocked) throw new DOMException('Permission denied', 'NotAllowedError')
      if (device.refuses && facingAskedFor(constraints) === device.refuses) throw new DOMException('No such camera', 'OverconstrainedError')
      if (device.busy && facingAskedFor(constraints) === device.busy) throw new DOMException('Camera in use', 'NotReadableError')
      const stream = fakeCameraStream(`cam-${device.streams.length}`, constraints, device.facing ?? undefined)
      device.streams.push(stream)
      return asMediaStream(stream)
    },
    countCameras: async () => device.count,
  }
  return device
}

type PendingCamera = { requests: number; getUserMedia: () => Promise<MediaStream>; grant(): FakeMediaStream }

function pendingCamera(): PendingCamera {
  let resolve: ((stream: MediaStream) => void) | null = null
  const device: PendingCamera = {
    requests: 0,
    getUserMedia: () => {
      device.requests += 1
      return new Promise<MediaStream>((done) => (resolve = done))
    },
    grant() {
      const stream = new FakeMediaStream('late-cam', ['audio', 'video'])
      resolve?.(asMediaStream(stream))
      return stream
    },
  }
  return device
}

describe('session', () => {
  let hub: FakeSignalingHub
  let network: FakeRtcNetwork
  let clockMs = 0
  const cameras = new Map<string, Camera>()
  const displays = new Map<string, FakeDisplay>()
  let screenCapture: GetDisplayMedia | 'eachOnTheirOwnDisplay' | 'notInThisBrowser' = 'eachOnTheirOwnDisplay'

  const offline = (
    identity: Identity,
    videoQuality?: VideoQuality,
    getUserMedia?: () => Promise<MediaStream>,
    choices: { relayOnly?: boolean; hideAddress?: boolean; countsCameras?: boolean; videoCodecs?: RTCRtpCodec[] } = {},
  ) => {
    const device = camera()
    cameras.set(identity.secret, device)
    const display = fakeDisplay()
    displays.set(identity.secret, display)
    const getDisplayMedia = screenCapture === 'eachOnTheirOwnDisplay' ? display.getDisplayMedia : screenCapture
    return new Session({
      identity,
      signaling: hub.join(identity),
      createConnection: network.createConnection,
      getUserMedia: getUserMedia ?? device.getUserMedia,
      getDisplayMedia: getDisplayMedia === 'notInThisBrowser' ? undefined : getDisplayMedia,
      relayOnly: choices.relayOnly ?? false,
      hideAddress: choices.hideAddress,
      countCameras: choices.countsCameras === false ? undefined : () => device.countCameras(),
      videoCodecs: choices.videoCodecs,
      videoQuality,
      captureStill: async (stream) => {
        stillsCaptured.push(stream.id)
        return A_STILL
      },
      schedule: hub.scheduler.schedule,
      now: () => clockMs,
    })
  }

  const start = (...made: Parameters<typeof offline>) => {
    const session = offline(...made)
    session.connect()
    return session
  }

  const startChoosing = async (identity: Identity, addressChoice: { relayOnly?: boolean; hideAddress?: boolean }) => {
    const session = start(identity, undefined, undefined, addressChoice)
    await vi.waitFor(() => expect(session.status.value).toBe('online'))
    return session
  }

  const transportPolicies = () => network.connections.map((connection) => connection.config.iceTransportPolicy)

  const startOnline = async (identity: Identity, videoQuality?: VideoQuality, getUserMedia?: () => Promise<MediaStream>) => {
    const session = start(identity, videoQuality, getUserMedia)
    await vi.waitFor(() => expect(session.status.value).toBe('online'))
    return session
  }

  const personIn = (session: Session, identity: Identity): Person => {
    const person = session.people.value.find((candidate) => candidate.id === hub.idOf(identity))
    if (!person) throw new Error(`${identity.name} is not present`)
    return person
  }

  const meet = async (a: Session, aIdentity: Identity, b: Session, bIdentity: Identity) => {
    hub.introduce(aIdentity, bIdentity)
    await vi.waitFor(() => {
      expect(personIn(a, bIdentity).connected.value).toBe(true)
      expect(personIn(b, aIdentity).connected.value).toBe(true)
    })
  }

  const firstDescriptionSentBy = (identity: Identity) =>
    hub
      .sentBy(identity)
      .flatMap((message) => (message.type === 'signal' && message.payload.kind === 'description' ? [message.payload.description.type] : []))
      .at(0)

  const sendingTracks = () => network.connections.flatMap((connection) => connection.getSenders()).filter((sender) => sender.track !== null)

  beforeEach(() => {
    hub = new FakeSignalingHub()
    network = new FakeRtcNetwork()
    clockMs = 0
    cameras.clear()
    displays.clear()
    screenCapture = 'eachOnTheirOwnDisplay'
  })

  it('stays off the server until a call needs it, so a page without a call never pushes a call out of another tab', () => {
    const session = offline(ana)
    expect(session.status.value).toBe('offline')
    expect(hub.isConnected(ana)).toBe(false)
  })

  it('connects once, however often it is asked', async () => {
    const session = offline(ana)
    session.connect()
    session.connect()
    await vi.waitFor(() => expect(session.status.value).toBe('online'))
    expect(hub.socketsOpenedFor(ana)).toBe(1)
  })

  it('is connecting until welcomed, then online', async () => {
    const session = start(ana)
    expect(session.status.value).toBe('connecting')
    await vi.waitFor(() => expect(session.status.value).toBe('online'))
  })

  it('enters the room it joins', async () => {
    const anaSession = await startOnline(ana)
    anaSession.join(room)
    expect(hub.roomOf(ana)).toBe(room)
  })

  it('lists people as they arrive and shows the safety code both sides agreed on', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await meet(anaSession, ana, bobSession, bob)
    await vi.waitFor(() => {
      expect(personIn(anaSession, bob).safetyCheck.value).toEqual({ outcome: 'agreed', code: expect.stringMatching(/^\d{4} \d{4} \d{4}$/) })
      expect(personIn(bobSession, ana).safetyCheck.value).toEqual(personIn(anaSession, bob).safetyCheck.value)
    })
  })

  it('shows no safety code when the connection opens, before both sides finished the exchange', async () => {
    const anaSession = await startOnline(ana)
    await startOnline(bob)
    hub.introduce(ana, bob)
    const bobAtAna = personIn(anaSession, bob)
    const checkWhenConnected: SafetyCheck[] = []
    bobAtAna.connected.subscribe((connected) => {
      if (connected) checkWhenConnected.push(bobAtAna.safetyCheck.value)
    })
    await vi.waitFor(() => expect(checkWhenConnected).toEqual([{ outcome: 'pending' }]))
  })

  it('says the safety check failed when the other side breaks the exchange', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await meet(anaSession, ana, bobSession, bob)
    await vi.waitFor(() => expect(personIn(anaSession, bob).safetyCheck.value.outcome).toBe('agreed'))
    network.connections[1]?.pairedChannels[0]?.send(JSON.stringify({ type: 'safetyNonce', nonce: 'b2'.repeat(32) }))
    await vi.waitFor(() => expect(personIn(anaSession, bob).safetyCheck.value).toEqual({ outcome: 'failed' }))
  })

  it('lets the id the server gave it decide who makes the first offer', async () => {
    const bobSession = await startOnline(bob)
    const anaSession = await startOnline(ana)
    await meet(anaSession, ana, bobSession, bob)
    expect(hub.idOf(bob) < hub.idOf(ana)).toBe(true)
    expect([firstDescriptionSentBy(ana), firstDescriptionSentBy(bob)]).toEqual(['offer', 'answer'])
  })

  it('points out someone who just arrived, and nobody who was already there', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    hub.introduce(ana, bob)
    expect(anaSession.latestArrival.value).toBe(personIn(anaSession, bob))
    expect(bobSession.latestArrival.value).toBeNull()
  })

  it('stops pointing out an arrival after they have been there a while', async () => {
    const anaSession = await startOnline(ana)
    await startOnline(bob)
    hub.introduce(ana, bob)
    hub.scheduler.runPending()
    expect(anaSession.latestArrival.value).toBeNull()
    expect(hub.scheduler.delays).toEqual([6000])
  })

  it('stops pointing out an arrival who leaves again', async () => {
    const anaSession = await startOnline(ana)
    await startOnline(bob)
    hub.introduce(ana, bob)
    hub.separate(ana, bob)
    expect(anaSession.latestArrival.value).toBeNull()
  })

  it('keeps pointing out the latest arrival for its whole while, whoever arrived before', async () => {
    const cleo: Identity = { secret: 'c', name: 'Cleo' }
    const anaSession = await startOnline(ana)
    await startOnline(bob)
    await startOnline(cleo)
    hub.introduce(ana, bob)
    const bobHasBeenThereAWhile = hub.scheduler.takePending()
    hub.introduce(ana, cleo)
    bobHasBeenThereAWhile.forEach((task) => task())
    expect(anaSession.latestArrival.value).toBe(personIn(anaSession, cleo))
  })

  describe('chat lines', () => {
    const cleo: Identity = { secret: 'c', name: 'Cleo' }
    const textsAt = (session: Session) => session.roomChat.value.map((line) => `${line.author}: ${line.text}`)

    it('keeps only the most recent five hundred, in order, and still counts every one', async () => {
      const anaSession = await startOnline(ana)
      for (let line = 1; line <= 503; line += 1) anaSession.broadcastChat(`line ${line}`)
      expect(anaSession.roomChat.value).toHaveLength(500)
      expect([anaSession.roomChat.value.at(0)?.text, anaSession.roomChat.value.at(-1)?.text]).toEqual(['line 4', 'line 503'])
      expect(anaSession.chatLinesSoFar.value).toBe(503)
    })

    it('starts counting again in the next room', async () => {
      const anaSession = await startOnline(ana)
      anaSession.join(room)
      anaSession.broadcastChat('hello')
      anaSession.join(room)
      expect(anaSession.chatLinesSoFar.value).toBe(0)
    })

    it('drops what one person sends beyond five lines a second, and still takes lines from the others', async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      const cleoSession = await startOnline(cleo)
      await meet(anaSession, ana, bobSession, bob)
      await meet(anaSession, ana, cleoSession, cleo)
      await vi.waitFor(() => expect(anaSession.people.value.map((person) => person.name.value)).toEqual(['Bob', 'Cleo']))
      for (let line = 1; line <= 8; line += 1) bobSession.broadcastChat(`flood ${line}`)
      cleoSession.broadcastChat('still here')
      await vi.waitFor(() => expect(textsAt(anaSession)).toContain('Cleo: still here'))
      expect(textsAt(anaSession).filter((text) => text.startsWith('Bob'))).toEqual([1, 2, 3, 4, 5].map((line) => `Bob: flood ${line}`))
    })

    it('takes lines from that person again a second later', async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      for (let line = 1; line <= 8; line += 1) bobSession.broadcastChat(`flood ${line}`)
      await vi.waitFor(() => expect(anaSession.roomChat.value).toHaveLength(5))
      clockMs += 1000
      bobSession.broadcastChat('sorry about that')
      await vi.waitFor(() => expect(anaSession.roomChat.value.at(-1)?.text).toBe('sorry about that'))
    })
  })

  describe('hiding my address', () => {
    const relay = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }]

    it('is possible when the server offers a relay', async () => {
      hub.iceServers = relay
      expect((await startOnline(ana)).canHideAddress.value).toBe(true)
    })

    it('is not possible when the server offers no relay', async () => {
      hub.iceServers = [{ urls: ['stun:stun.example:3478'] }]
      expect((await startOnline(ana)).canHideAddress.value).toBe(false)
    })

    it('sends everything of mine through the relay, while the others connect as they chose', async () => {
      hub.iceServers = relay
      const anaSession = await startChoosing(ana, { hideAddress: true })
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      expect(transportPolicies()).toEqual(['relay', 'all'])
    })

    const waitUntilNegotiated = () =>
      vi.waitFor(() =>
        expect(network.connections.map((connection) => [connection.signalingState, connection.remoteDescription !== null])).toEqual([
          ['stable', true],
          ['stable', true],
        ]),
      )

    it('connects to nobody while the server offers no relay to hide behind', async () => {
      await startChoosing(ana, { hideAddress: true })
      await startOnline(bob)
      hub.introduce(ana, bob)
      await waitUntilNegotiated()
      expect(transportPolicies()).toEqual(['relay', 'all'])
      expect(network.connections.map((connection) => connection.connectionState)).toEqual(['new', 'new'])
    })

    it('connects directly once I stop hiding', async () => {
      const anaSession = await startChoosing(ana, { hideAddress: true })
      const bobSession = await startOnline(bob)
      hub.introduce(ana, bob)
      await waitUntilNegotiated()
      anaSession.setHideAddress(false)
      await vi.waitFor(() => {
        expect(personIn(anaSession, bob).connected.value).toBe(true)
        expect(personIn(bobSession, ana).connected.value).toBe(true)
      })
      expect(transportPolicies()).toEqual(['all', 'all'])
    })

    it('tells me when it cannot hide my address, until I stop asking', async () => {
      const anaSession = await startChoosing(ana, { hideAddress: true })
      expect(anaSession.cannotHideAddress.value).toBe(true)
      anaSession.setHideAddress(false)
      expect(anaSession.cannotHideAddress.value).toBe(false)
    })

    it('has nothing to tell me while it can hide my address', async () => {
      hub.iceServers = relay
      expect((await startChoosing(ana, { hideAddress: true })).cannotHideAddress.value).toBe(false)
    })

    it('has nothing to tell me when I did not ask to hide my address', async () => {
      expect((await startOnline(ana)).cannotHideAddress.value).toBe(false)
    })

    it('does not say it cannot hide my address before the server has answered', () => {
      expect(start(ana, undefined, undefined, { hideAddress: true }).cannotHideAddress.value).toBe(false)
    })

    it('moves a running call onto the relay when I choose it, and back when I stop', async () => {
      hub.iceServers = relay
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      anaSession.setHideAddress(true)
      expect(anaSession.hidesAddress.value).toBe(true)
      expect(transportPolicies()).toEqual(['relay', 'all'])
      expect(network.connections.map((connection) => connection.iceRestarts)).toEqual([1, 0])
      await vi.waitFor(() => expect(network.connections.map((connection) => connection.signalingState)).toEqual(['stable', 'stable']))
      anaSession.setHideAddress(false)
      expect(transportPolicies()).toEqual(['all', 'all'])
      expect(network.connections.map((connection) => connection.iceRestarts)).toEqual([2, 0])
    })

    it('leaves a running call alone when I choose what I already had', async () => {
      hub.iceServers = relay
      const anaSession = await startChoosing(ana, { hideAddress: true })
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      anaSession.setHideAddress(true)
      expect(network.connections.map((connection) => connection.iceRestarts)).toEqual([0, 0])
    })

    it('stays on the relay whatever I choose when the address bar forces it', async () => {
      const anaSession = await startChoosing(ana, { relayOnly: true })
      const bobSession = await startOnline(bob)
      hub.introduce(ana, bob)
      await vi.waitFor(() => expect(network.connections).toHaveLength(2))
      anaSession.setHideAddress(false)
      expect(transportPolicies()).toEqual(['relay', 'all'])
      expect(bobSession.hidesAddress.value).toBe(false)
    })
  })

  it('starts with the name it was given', async () => {
    const anaSession = await startOnline(ana)
    expect(anaSession.name.value).toBe('Ana')
  })

  it('does not know a person by name until they connect, then learns it from them', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    hub.introduce(ana, bob)
    expect(personIn(anaSession, bob).name.value).toBeNull()
    await vi.waitFor(() => {
      expect(personIn(anaSession, bob).name.value).toBe('Bob')
      expect(personIn(bobSession, ana).name.value).toBe('Ana')
    })
  })

  it('tells everyone when someone changes their name', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await meet(anaSession, ana, bobSession, bob)
    anaSession.rename('  Ana Lopez ')
    expect(anaSession.name.value).toBe('Ana Lopez')
    await vi.waitFor(() => expect(personIn(bobSession, ana).name.value).toBe('Ana Lopez'))
  })

  it('takes a new name without the characters a name cannot have, and no longer than a name may be', async () => {
    const anaSession = await startOnline(ana)
    anaSession.rename(`<Ana>\u202E ${'a'.repeat(40)}`)
    expect(anaSession.name.value).toBe(`Ana ${'a'.repeat(20)}`)
  })

  it.each([[''], ['   '], ['\u{1F389}']])('keeps the old name when asked to change it to %j', async (name) => {
    const anaSession = await startOnline(ana)
    anaSession.rename(name)
    expect(anaSession.name.value).toBe('Ana')
  })

  it('previews the camera without entering a room', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    expect(anaSession.localStream.value).not.toBeNull()
    expect(hub.roomOf(ana)).toBeNull()
  })

  it('shares media with everyone in the room', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    anaSession.join(room)
    bobSession.join(room)
    await meet(anaSession, ana, bobSession, bob)
    await anaSession.startMedia()
    await bobSession.startMedia()
    await vi.waitFor(() => {
      expect(personIn(anaSession, bob).remoteStream.value).not.toBeNull()
      expect(personIn(bobSession, ana).remoteStream.value).not.toBeNull()
    })
  })

  it('shares media that was already on before joining', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await anaSession.startMedia()
    anaSession.join(room)
    bobSession.join(room)
    await meet(anaSession, ana, bobSession, bob)
    await vi.waitFor(() => expect(personIn(bobSession, ana).remoteStream.value?.getTracks()).toHaveLength(2))
  })

  it('keeps chat working when the camera is blocked', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    anaSession.join(room)
    bobSession.join(room)
    await meet(anaSession, ana, bobSession, bob)
    const anaCamera = cameras.get(ana.secret) as Camera
    anaCamera.blocked = true
    await anaSession.startMedia()
    expect(anaSession.mediaBlocked.value).toBe(true)
    expect(anaSession.status.value).toBe('online')
    anaSession.broadcastChat('no camera here')
    await vi.waitFor(() => expect(bobSession.roomChat.value).toEqual([{ mine: false, author: 'Ana', text: 'no camera here' }]))
    expect(anaSession.roomChat.value).toEqual([{ mine: true, author: 'Ana', text: 'no camera here' }])
  })

  it('signs chat with the new name after a rename', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await meet(anaSession, ana, bobSession, bob)
    anaSession.rename('Ana Lopez')
    anaSession.broadcastChat('hi')
    await vi.waitFor(() => expect(bobSession.roomChat.value).toEqual([{ mine: false, author: 'Ana Lopez', text: 'hi' }]))
    expect(anaSession.roomChat.value).toEqual([{ mine: true, author: 'Ana Lopez', text: 'hi' }])
  })

  describe('switching camera', () => {
    const anasCamera = () => cameras.get(ana.secret) as Camera

    const startCamera = async (session: Session, device: Partial<Pick<Camera, 'facing' | 'count'>> = {}) => {
      Object.assign(anasCamera(), device)
      await session.startMedia()
    }

    it('knows which way the camera faces once it is on', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      expect(anaSession.cameraFacing.value).toBe('user')
    })

    it('can switch on a device with a facing camera and another one', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      expect(anaSession.canSwitchCamera.value).toBe(true)
    })

    it('cannot switch when the only camera there is', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession, { count: 1 })
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })

    it('cannot switch a camera that does not say which way it faces, like a laptop', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession, { facing: null })
      expect(anaSession.cameraFacing.value).toBeNull()
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })

    it('cannot switch without a way to count cameras', async () => {
      const anaSession = start(ana, undefined, undefined, { countsCameras: false })
      await vi.waitFor(() => expect(anaSession.status.value).toBe('online'))
      await startCamera(anaSession)
      expect(anaSession.cameraFacing.value).toBe('user')
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })

    const askedForFacing = (quality: VideoQuality, facing: CameraFacing) => ({ audio: false, video: { ...videoConstraints(quality), facingMode: { exact: facing } } })
    const videoTrackOf = (stream: MediaStream | null | undefined) => (stream as FakeMediaStream | null | undefined)?.getVideoTracks()[0]
    const audioTrackOf = (stream: MediaStream | null | undefined) => (stream as FakeMediaStream | null | undefined)?.getAudioTracks()[0]
    const sendingVideoIds = () => sendingTracks().flatMap((sender) => (sender.track?.kind === 'video' ? [sender.track.id] : []))

    it('opens the camera on the other side at the quality in use', async () => {
      const anaSession = await startOnline(ana, 'standard')
      await startCamera(anaSession)
      await anaSession.switchCamera()
      expect(anasCamera().requests.at(-1)).toEqual(askedForFacing('standard', 'environment'))
      expect(anaSession.cameraFacing.value).toBe('environment')
      expect(videoTrackOf(anaSession.localStream.value)?.id).toBe(videoTrackOf(asMediaStream(anasCamera().streams[1]!))?.id)
    })

    it('stops the camera it switches away from before opening the other', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      await anaSession.switchCamera()
      expect(videoTrackOf(asMediaStream(anasCamera().streams[0]!))?.stopped).toBe(true)
      expect(anasCamera().liveCamerasWhenAsked.at(-1)).toBe(0)
    })

    it('keeps the same microphone', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      const microphone = audioTrackOf(anaSession.localStream.value)
      await anaSession.switchCamera()
      expect(audioTrackOf(anaSession.localStream.value)).toBe(microphone)
      expect(microphone?.stopped).toBe(false)
    })

    it('shows the other camera to everyone already in the call', async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      await startCamera(anaSession)
      await vi.waitFor(() => expect(sendingVideoIds()).toHaveLength(1))
      await anaSession.switchCamera()
      await vi.waitFor(() => expect(sendingVideoIds()).toEqual([videoTrackOf(anaSession.localStream.value)?.id]))
    })

    it('gives people who arrive after a switch the camera now in use', async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      await startCamera(anaSession)
      await anaSession.switchCamera()
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      await vi.waitFor(() => expect(sendingVideoIds()).toEqual([videoTrackOf(anaSession.localStream.value)?.id]))
    })

    it('keeps the camera off when it was off', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anaSession.toggleCamera()
      await anaSession.switchCamera()
      expect(anaSession.cameraOn.value).toBe(false)
      expect(videoTrackOf(anaSession.localStream.value)?.enabled).toBe(false)
    })

    it('switches back to the front', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      await anaSession.switchCamera()
      await anaSession.switchCamera()
      expect(anasCamera().requests.at(-1)).toEqual(askedForFacing('high', 'user'))
      expect(anaSession.cameraFacing.value).toBe('user')
    })

    it('reopens the camera it had when the other one will not open', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().refuses = 'environment'
      await anaSession.switchCamera()
      expect(anasCamera().requests.at(-1)).toEqual(askedForFacing('high', 'user'))
      expect(anaSession.cameraFacing.value).toBe('user')
      expect(videoTrackOf(anaSession.localStream.value)?.stopped).toBe(false)
    })

    it('stops offering the switch when there is no camera on the other side, like a laptop with a second camera', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().refuses = 'environment'
      await anaSession.switchCamera()
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })

    it('keeps offering the switch when the other camera is only busy', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().busy = 'environment'
      await anaSession.switchCamera()
      expect(anaSession.cameraFacing.value).toBe('user')
      expect(anaSession.canSwitchCamera.value).toBe(true)
    })

    it('turns the camera off for everyone when neither camera will open', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().blocked = true
      await anaSession.switchCamera()
      expect(anaSession.cameraOn.value).toBe(false)
      expect(anaSession.showing.value.camera).toBe(false)
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })

    it('ignores a switch while one is already under way', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().holdsNextRequest = true
      const first = anaSession.switchCamera()
      const second = anaSession.switchCamera()
      anasCamera().releaseRequest()
      await Promise.all([first, second])
      expect(anasCamera().requests).toHaveLength(2)
    })

    it('stops the other camera when media is no longer wanted by the time it opens', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      anasCamera().holdsNextRequest = true
      const switching = anaSession.switchCamera()
      anaSession.leave()
      anasCamera().releaseRequest()
      await switching
      expect(anaSession.localStream.value).toBeNull()
      expect(liveCameras(anasCamera().streams)).toBe(0)
    })

    it('does nothing when it cannot switch', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession, { count: 1 })
      await anaSession.switchCamera()
      expect(anasCamera().requests).toHaveLength(1)
      expect(videoTrackOf(anaSession.localStream.value)?.stopped).toBe(false)
    })

    it('forgets the camera when leaving', async () => {
      const anaSession = await startOnline(ana)
      await startCamera(anaSession)
      await vi.waitFor(() => expect(anaSession.canSwitchCamera.value).toBe(true))
      anaSession.leave()
      expect(anaSession.cameraFacing.value).toBeNull()
      expect(anaSession.canSwitchCamera.value).toBe(false)
    })
  })

  it('mutes and unmutes the microphone and camera', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    anaSession.toggleMic()
    anaSession.toggleCamera()
    const stream = cameras.get(ana.secret)?.streams[0] as FakeMediaStream
    expect(anaSession.micOn.value).toBe(false)
    expect(anaSession.cameraOn.value).toBe(false)
    expect(stream.getAudioTracks()[0]?.enabled).toBe(false)
    expect(stream.getVideoTracks()[0]?.enabled).toBe(false)
    anaSession.toggleMic()
    expect(stream.getAudioTracks()[0]?.enabled).toBe(true)
  })

  it('asks the camera for high quality unless told otherwise', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    expect(anaSession.videoQuality.value).toBe('high')
    expect(cameras.get(ana.secret)?.requests).toEqual([{ audio: true, video: videoConstraints('high') }])
  })

  it('asks the camera for the quality it was started with', async () => {
    const anaSession = await startOnline(ana, 'low')
    await anaSession.startMedia()
    expect(cameras.get(ana.secret)?.requests).toEqual([{ audio: true, video: videoConstraints('low') }])
  })

  it('changes the quality of the camera while it is on', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    anaSession.setVideoQuality('high')
    const stream = cameras.get(ana.secret)?.streams[0] as FakeMediaStream
    expect(anaSession.videoQuality.value).toBe('high')
    await vi.waitFor(() => expect(stream.getVideoTracks()[0]?.constraints).toEqual(videoConstraints('high')))
  })

  describe('in a crowd', () => {
    const cleo: Identity = { secret: 'c', name: 'Cleo' }
    const dan: Identity = { secret: 'd', name: 'Dan' }
    const anasVideoTrack = () => (cameras.get(ana.secret) as Camera).streams[0]?.getVideoTracks()[0]

    const arriveAtAnas = async (anaSession: Session, arrivals: Identity[]) => {
      const peopleBefore = anaSession.people.value.length
      for (const arrival of arrivals) {
        await startOnline(arrival)
        hub.introduce(ana, arrival)
      }
      await vi.waitFor(() => expect(anaSession.people.value).toHaveLength(peopleBefore + arrivals.length))
    }

    it('keeps the quality I chose while three people are in the room', async () => {
      const anaSession = await startOnline(ana)
      await anaSession.startMedia()
      await arriveAtAnas(anaSession, [bob, cleo])
      expect(anaSession.qualityHold.value).toBe('none')
      expect(anaSession.videoQualityInUse.value).toBe('high')
      expect(anasVideoTrack()?.constraints).toBeNull()
    })

    it('sends standard video once a fourth person is in the room, and low video once a sixth is', async () => {
      const anaSession = await startOnline(ana)
      await anaSession.startMedia()
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      expect(anaSession.qualityHold.value).toBe('standard')
      expect(anaSession.videoQualityInUse.value).toBe('standard')
      await vi.waitFor(() => expect(anasVideoTrack()?.constraints).toEqual(videoConstraints('standard')))
      await arriveAtAnas(anaSession, [{ secret: 'e', name: 'E' }])
      expect(anaSession.qualityHold.value).toBe('standard')
      await arriveAtAnas(anaSession, [{ secret: 'f', name: 'F' }])
      expect(anaSession.qualityHold.value).toBe('low')
      await vi.waitFor(() => expect(anasVideoTrack()?.constraints).toEqual(videoConstraints('low')))
    })

    it('prefers H.264 once a fourth person is in the room, as browsers usually encode it in hardware, once for each connection', async () => {
      const vp9: RTCRtpCodec = { mimeType: 'video/VP9', clockRate: 90000 }
      const h264: RTCRtpCodec = { mimeType: 'video/H264', clockRate: 90000 }
      const anaSession = start(ana, undefined, undefined, { videoCodecs: [h264, vp9] })
      await vi.waitFor(() => expect(anaSession.status.value).toBe('online'))
      await anaSession.startMedia()
      const anasFirstChoices = () =>
        network.connections.flatMap((connection) => connection.getTransceivers().flatMap((transceiver) => transceiver.codecPreferences?.[0]?.mimeType ?? []))
      await arriveAtAnas(anaSession, [bob, cleo])
      await vi.waitFor(() => expect(anasFirstChoices()).toHaveLength(2))
      expect(new Set(anasFirstChoices())).toEqual(new Set(['video/VP9']))
      await arriveAtAnas(anaSession, [dan])
      await vi.waitFor(() => expect(anasFirstChoices()).toHaveLength(3))
      expect(new Set(anasFirstChoices())).toEqual(new Set(['video/H264']))
    })

    it('keeps sending stills when I chose them, as they weigh less than low video', async () => {
      const anaSession = await startOnline(ana, 'stills')
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      expect(anaSession.videoQualityInUse.value).toBe('stills')
    })

    it('sends stills once a ninth person is in the room', async () => {
      const anaSession = await startOnline(ana, 'high')
      const more = ['e', 'f', 'g', 'h'].map((secret) => ({ secret, name: secret.toUpperCase() }))
      await arriveAtAnas(anaSession, [bob, cleo, dan, ...more])
      expect(anaSession.qualityHold.value).toBe('low')
      await arriveAtAnas(anaSession, [{ secret: 'i', name: 'I' }])
      expect(anaSession.qualityHold.value).toBe('stills')
      expect(anaSession.videoQualityInUse.value).toBe('stills')
    })

    it('remembers the quality I chose', async () => {
      const anaSession = await startOnline(ana, 'standard')
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      expect(anaSession.videoQuality.value).toBe('standard')
    })

    it('goes back to the quality I chose when the room is no longer crowded', async () => {
      const anaSession = await startOnline(ana, 'high')
      await anaSession.startMedia()
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      expect(anaSession.videoQualityInUse.value).toBe('standard')
      hub.separate(ana, dan)
      await vi.waitFor(() => expect(anaSession.videoQualityInUse.value).toBe('high'))
    })

    it('turns the camera on at the quality the crowd holds', async () => {
      const anaSession = await startOnline(ana)
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      await anaSession.startMedia()
      expect(cameras.get(ana.secret)?.requests).toEqual([{ audio: true, video: videoConstraints('standard') }])
    })

    it('opens the camera on the other side at the quality the crowd holds', async () => {
      const anaSession = await startOnline(ana)
      await anaSession.startMedia()
      await arriveAtAnas(anaSession, [bob, cleo, dan])
      await anaSession.switchCamera()
      expect(cameras.get(ana.secret)?.requests.at(-1)).toEqual({ audio: false, video: { ...videoConstraints('standard'), facingMode: { exact: 'environment' } } })
    })
  })

  it('uses a quality chosen before the camera is on', async () => {
    const anaSession = await startOnline(ana)
    anaSession.setVideoQuality('low')
    await anaSession.startMedia()
    expect(cameras.get(ana.secret)?.requests).toEqual([{ audio: true, video: videoConstraints('low') }])
  })

  it('leaves the room, forgets everyone and releases the camera', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    anaSession.join(room)
    bobSession.join(room)
    await meet(anaSession, ana, bobSession, bob)
    await anaSession.startMedia()
    anaSession.broadcastChat('bye')
    anaSession.leave()
    const stream = cameras.get(ana.secret)?.streams[0] as FakeMediaStream
    expect(hub.roomOf(ana)).toBeNull()
    expect(anaSession.people.value).toEqual([])
    expect(anaSession.roomChat.value).toEqual([])
    expect(anaSession.localStream.value).toBeNull()
    expect(stream.getTracks().every((track) => track.stopped)).toBe(true)
  })

  it('starts with the camera and microphone on again after leaving with them off', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    anaSession.toggleMic()
    anaSession.toggleCamera()
    anaSession.leave()
    await anaSession.startMedia()
    expect([anaSession.micOn.value, anaSession.cameraOn.value]).toEqual([true, true])
  })

  it('reports a full room, releases the camera and recovers after leaving', async () => {
    const anaSession = await startOnline(ana)
    await anaSession.startMedia()
    anaSession.join(room)
    hub.send(ana, { type: 'roomFull' })
    const stream = cameras.get(ana.secret)?.streams[0] as FakeMediaStream
    expect(anaSession.status.value).toBe('roomFull')
    expect(anaSession.localStream.value).toBeNull()
    expect(stream.getTracks().every((track) => track.stopped)).toBe(true)
    anaSession.leave()
    expect(anaSession.status.value).toBe('online')
  })

  it('forgets everyone and reconnects while signaling is down', async () => {
    const anaSession = await startOnline(ana)
    const bobSession = await startOnline(bob)
    await meet(anaSession, ana, bobSession, bob)
    hub.drop(ana)
    expect(anaSession.status.value).toBe('reconnecting')
    expect(anaSession.people.value).toEqual([])
  })

  it('stops when the same person opens vmux in another tab', async () => {
    const anaSession = await startOnline(ana)
    hub.send(ana, { type: 'replaced' })
    expect(anaSession.status.value).toBe('replaced')
  })

  describe('what I am showing', () => {
    const together = async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      return { anaSession, bobSession }
    }
    const bobIsToldAnaShowsHerCamera = (bobSession: Session) => personIn(bobSession, ana).showing.value.camera

    it('is no camera until my camera is on, then my camera', async () => {
      const { anaSession, bobSession } = await together()
      await vi.waitFor(() => expect(bobIsToldAnaShowsHerCamera(bobSession)).toBe(false))
      await anaSession.startMedia()
      await vi.waitFor(() => expect(bobIsToldAnaShowsHerCamera(bobSession)).toBe(true))
    })

    it('is stills, with no camera video sent, while I send stills', async () => {
      const { anaSession, bobSession } = await together()
      await anaSession.startMedia()
      anaSession.setVideoQuality('stills')
      await vi.waitFor(() => expect(personIn(bobSession, ana).showing.value).toMatchObject({ camera: true, stills: true }))
      const anasMic = cameras.get(ana.secret)?.streams[0]?.getAudioTracks()[0]
      const anasConnection = network.connections.find((connection) => connection.getSenders().some((sender) => sender.track === anasMic))
      const anasVideoSenders = () => anasConnection?.getSenders().filter((sender) => sender.track?.kind !== 'audio') ?? []
      expect(anasVideoSenders().map((sender) => sender.track)).toEqual([null])
      anaSession.setVideoQuality('low')
      await vi.waitFor(() => expect(personIn(bobSession, ana).showing.value.stills).toBe(false))
      expect(anasVideoSenders().map((sender) => sender.track?.kind)).toEqual(['video'])
    })

    it('is no camera while my camera is switched off', async () => {
      const { anaSession, bobSession } = await together()
      await anaSession.startMedia()
      anaSession.toggleCamera()
      await vi.waitFor(() => expect(bobIsToldAnaShowsHerCamera(bobSession)).toBe(false))
      anaSession.toggleCamera()
      await vi.waitFor(() => expect(bobIsToldAnaShowsHerCamera(bobSession)).toBe(true))
    })

    it('is told to someone who arrives later', async () => {
      const anaSession = await startOnline(ana)
      await anaSession.startMedia()
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      await vi.waitFor(() => expect(personIn(bobSession, ana).remoteStream.value?.id).toBe('cam-0'))
      expect(bobIsToldAnaShowsHerCamera(bobSession)).toBe(true)
    })
  })

  describe('sharing my screen', () => {
    const together = async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      return { anaSession, bobSession }
    }
    const anasScreen = () => displays.get(ana.secret)?.screens.at(-1) as FakeMediaStream
    const whatBobGetsFromAna = (bobSession: Session) => {
      const { remoteStream, screen } = personIn(bobSession, ana)
      return { camera: remoteStream.value?.id ?? null, screen: screen.value?.id ?? null }
    }
    const videoSentByAna = () =>
      sendingTracks()
        .filter((sender) => sender.track?.kind === 'video')
        .map((sender) => sender.track?.id)

    it('is possible where the browser can capture a screen', async () => {
      expect((await startOnline(ana)).canShareScreen).toBe(true)
      screenCapture = 'notInThisBrowser'
      const bobSession = await startOnline(bob)
      expect(bobSession.canShareScreen).toBe(false)
      await bobSession.shareScreen()
      expect(bobSession.screen.value).toBeNull()
    })

    it('shows everyone my screen next to my camera, and only my camera again when I stop', async () => {
      const { anaSession, bobSession } = await together()
      await anaSession.startMedia()
      await anaSession.shareScreen()
      expect(anaSession.screen.value).toBe(anasScreen())
      expect(videoSentByAna()).toEqual(['cam-0-video-1', 'screen-0-video-0'])
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: 'cam-0', screen: 'screen-0' }))
      anaSession.stopSharingScreen()
      expect(anaSession.screen.value).toBeNull()
      expect(anasScreen().getTracks().every((track) => track.stopped)).toBe(true)
      expect(videoSentByAna()).toEqual(['cam-0-video-1'])
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: 'cam-0', screen: null }))
    })

    it('keeps my microphone and camera running while I share', async () => {
      const { anaSession } = await together()
      await anaSession.startMedia()
      await anaSession.shareScreen()
      const mine = cameras.get(ana.secret)?.streams[0] as FakeMediaStream
      expect(anaSession.localStream.value).toBe(mine)
      expect(mine.getTracks().some((track) => track.stopped)).toBe(false)
    })

    it('works with my camera blocked, and shows nothing once I stop', async () => {
      const { anaSession, bobSession } = await together()
      ;(cameras.get(ana.secret) as Camera).blocked = true
      await anaSession.startMedia()
      await anaSession.shareScreen()
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: null, screen: 'screen-0' }))
      anaSession.stopSharingScreen()
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: null, screen: null }))
      expect(personIn(bobSession, ana).showing.value.camera).toBe(false)
    })

    it('shows my screen to someone who arrives while I am sharing', async () => {
      const anaSession = await startOnline(ana)
      await anaSession.startMedia()
      await anaSession.shareScreen()
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: 'cam-0', screen: 'screen-0' }))
    })

    it('shows the next screen I share too', async () => {
      const { anaSession, bobSession } = await together()
      await anaSession.startMedia()
      await anaSession.shareScreen()
      anaSession.stopSharingScreen()
      await anaSession.shareScreen()
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: 'cam-0', screen: 'screen-1' }))
    })

    it('stops when the browser stops the capture', async () => {
      const { anaSession, bobSession } = await together()
      await anaSession.startMedia()
      await anaSession.shareScreen()
      stopFromTheBrowser(anasScreen())
      expect(anaSession.screen.value).toBeNull()
      expect(videoSentByAna()).toEqual(['cam-0-video-1'])
      await vi.waitFor(() => expect(whatBobGetsFromAna(bobSession)).toEqual({ camera: 'cam-0', screen: null }))
    })

    it('shares nothing when I dismiss the picker, and lets me try again', async () => {
      const { anaSession } = await together()
      const display = displays.get(ana.secret) as FakeDisplay
      display.pickerDismissed = true
      await anaSession.shareScreen()
      expect(anaSession.screen.value).toBeNull()
      display.pickerDismissed = false
      await anaSession.shareScreen()
      expect(anaSession.screen.value).toBe(anasScreen())
    })

    it('opens one picker at a time', async () => {
      const picker = pendingDisplay()
      screenCapture = picker.getDisplayMedia
      const anaSession = await startOnline(ana)
      const first = anaSession.shareScreen()
      const second = anaSession.shareScreen()
      picker.pick()
      await Promise.all([first, second])
      expect(picker.pickers).toBe(1)
    })

    it('does not share a screen picked after I left', async () => {
      const picker = pendingDisplay()
      screenCapture = picker.getDisplayMedia
      const anaSession = await startOnline(ana)
      const sharing = anaSession.shareScreen()
      anaSession.leave()
      const screen = picker.pick()
      await sharing
      expect(anaSession.screen.value).toBeNull()
      expect(screen.getTracks().every((track) => track.stopped)).toBe(true)
    })

    it.each([
      ['I leave the room', (session: Session) => session.leave()],
      ['the same person opens vmux in another tab', () => hub.send(ana, { type: 'replaced' })],
      ['the session ends', (session: Session) => session.dispose()],
    ])('stops when %s', async (_reason, end) => {
      const { anaSession } = await together()
      await anaSession.shareScreen()
      end(anaSession)
      expect(anaSession.screen.value).toBeNull()
      expect(anasScreen().getTracks().every((track) => track.stopped)).toBe(true)
    })

    it('keeps sharing through a signaling reconnect', async () => {
      const { anaSession } = await together()
      await anaSession.shareScreen()
      hub.drop(ana)
      expect(anaSession.screen.value).toBe(anasScreen())
    })
  })

  describe('stills', () => {
    beforeEach(() => stillsCaptured.splice(0))

    const together = async (anasQuality: VideoQuality) => {
      const anaSession = await startOnline(ana, anasQuality)
      const bobSession = await startOnline(bob)
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      await anaSession.startMedia()
      return { anaSession, bobSession }
    }

    const timeForAStill = async () => {
      const capturedBefore = stillsCaptured.length
      hub.scheduler.runPending()
      await vi.waitFor(() => expect(stillsCaptured.length).toBeGreaterThan(capturedBefore))
    }

    it('sends a still of my camera every 3 seconds while I send stills', async () => {
      const { bobSession } = await together('stills')
      await timeForAStill()
      await vi.waitFor(() => expect(personIn(bobSession, ana).still.value?.type).toBe('image/jpeg'))
      expect(hub.scheduler.delays).toContain(3000)
    })

    it('sends a still to someone as soon as they connect, without waiting for the next one', async () => {
      const anaSession = await startOnline(ana, 'stills')
      await anaSession.startMedia()
      anaSession.join(room)
      const bobSession = await startOnline(bob)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      await vi.waitFor(() => expect(personIn(bobSession, ana).still.value).not.toBeNull())
    })

    it('captures one still for everyone', async () => {
      const { anaSession } = await together('stills')
      const cleoSession = await startOnline({ secret: 'c', name: 'Cleo' })
      cleoSession.join(room)
      await meet(anaSession, ana, cleoSession, { secret: 'c', name: 'Cleo' })
      await vi.waitFor(() => expect(personIn(cleoSession, ana).still.value).not.toBeNull())
      const capturedOnArrival = stillsCaptured.length
      await timeForAStill()
      expect(stillsCaptured).toHaveLength(capturedOnArrival + 1)
    })

    it('sends none while my camera is off', async () => {
      const { anaSession } = await together('stills')
      anaSession.toggleCamera()
      hub.scheduler.runPending()
      await Promise.resolve()
      expect(stillsCaptured).toEqual([])
    })

    it('tells who is speaking among those who send stills', async () => {
      const { bobSession } = await together('stills')
      await vi.waitFor(() => expect(personIn(bobSession, ana).showing.value.stills).toBe(true))
      await vi.waitFor(() => expect(personIn(bobSession, ana).remoteStream.value).not.toBeNull())
      network.connections.forEach((connection) => (connection.incomingAudioLevel = 0.3))
      hub.scheduler.runPending()
      await vi.waitFor(() => expect(personIn(bobSession, ana).speaking.value).toBe(true))
      network.connections.forEach((connection) => (connection.incomingAudioLevel = 0))
      hub.scheduler.runPending()
      await vi.waitFor(() => expect(personIn(bobSession, ana).speaking.value).toBe(false))
      expect(hub.scheduler.delays).toContain(500)
    })

    it('sends none while I send video', async () => {
      await together('high')
      hub.scheduler.runPending()
      await Promise.resolve()
      expect(stillsCaptured).toEqual([])
    })
  })

  describe('statistics of the call', () => {
    it('reads each connection: its route, its media, its data channel and how it is encrypted', async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      await anaSession.startMedia()
      await bobSession.startMedia()
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      await vi.waitFor(() => expect(personIn(anaSession, bob).remoteStream.value).not.toBeNull())

      const [bobsLink, ...nobodyElse] = await anaSession.callStats()
      expect(nobodyElse).toEqual([])
      expect(bobsLink?.person.id).toBe(hub.idOf(bob))
      expect(bobsLink?.stats.route).toMatchObject({ relayed: false })
      expect(bobsLink?.stats.encryption?.dtls).toBe('DTLS 1.2')
      expect(bobsLink?.stats.channels.map((channel) => channel.label)).toEqual(['vmux', 'vmux-stills'])
      expect(bobsLink?.stats.media.map(({ direction, kind }) => `${direction} ${kind}`).sort()).toEqual([
        'receiving audio',
        'receiving video',
        'sending audio',
        'sending video',
      ])
    })

    it('has nothing to read while I am alone', async () => {
      const anaSession = await startOnline(ana)
      expect(await anaSession.callStats()).toEqual([])
    })
  })

  describe('someone I cannot reach', () => {
    const together = async () => {
      const anaSession = await startOnline(ana)
      const bobSession = await startOnline(bob)
      anaSession.join(room)
      bobSession.join(room)
      await meet(anaSession, ana, bobSession, bob)
      return { anaSession, bobSession }
    }

    it('stays in the room, marked as out of reach', async () => {
      const { anaSession } = await together()
      network.connections.forEach((connection) => connection.fail())
      expect(personIn(anaSession, bob).reachable.value).toBe(false)
      expect(personIn(anaSession, bob).name.value).toBe('Bob')
    })

    it('is within reach again once the connection recovers', async () => {
      const { anaSession } = await together()
      network.connections.forEach((connection) => connection.fail())
      network.connections.forEach((connection) => connection.recover())
      expect(personIn(anaSession, bob).reachable.value).toBe(true)
    })

    it('is forgotten when they leave', async () => {
      const { anaSession } = await together()
      network.connections.forEach((connection) => connection.fail())
      hub.send(ana, { type: 'peerLeft', peerId: hub.idOf(bob) })
      expect(anaSession.people.value).toEqual([])
    })
  })

  describe('while the camera prompt is open', () => {
    it('asks only once', async () => {
      const prompt = pendingCamera()
      const anaSession = await startOnline(ana, undefined, prompt.getUserMedia)
      const first = anaSession.startMedia()
      const second = anaSession.startMedia()
      prompt.grant()
      await Promise.all([first, second])
      expect(prompt.requests).toBe(1)
    })

    it('keeps the camera off when the room turns out to be full', async () => {
      const prompt = pendingCamera()
      const anaSession = await startOnline(ana, undefined, prompt.getUserMedia)
      const bobSession = await startOnline(bob)
      await meet(anaSession, ana, bobSession, bob)
      const starting = anaSession.startMedia()
      hub.send(ana, { type: 'roomFull' })
      const stream = prompt.grant()
      await starting
      expect(sendingTracks()).toEqual([])
      expect(anaSession.localStream.value).toBeNull()
      expect(stream.getTracks().every((track) => track.stopped)).toBe(true)
    })

    it('keeps the camera off when leaving before allowing it', async () => {
      const prompt = pendingCamera()
      const anaSession = await startOnline(ana, undefined, prompt.getUserMedia)
      const starting = anaSession.startMedia()
      anaSession.leave()
      const stream = prompt.grant()
      await starting
      expect(anaSession.localStream.value).toBeNull()
      expect(anaSession.mediaBlocked.value).toBe(false)
      expect(stream.getTracks().every((track) => track.stopped)).toBe(true)
    })
  })
})
