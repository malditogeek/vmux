import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SignalPayload } from '../../shared/messages.ts'
import type { PeerMessage } from '../../shared/peerMessages.ts'
import { asMediaStream, FakeMediaStream, FakeRtcNetwork, type FakePeerConnection } from '../testing/fakeRtc.ts'
import type { Still } from '../../shared/still.ts'
import { PeerLink } from './peerLink.ts'

function linkPair(network: FakeRtcNetwork, relayOnly = false, sentByAna: SignalPayload[] = [], videoCodecs: RTCRtpCodec[] = []) {
  const links: { ana?: PeerLink; bob?: PeerLink } = {}
  const deliver = (to: 'ana' | 'bob') => (payload: SignalPayload) =>
    queueMicrotask(() => void links[to]?.receiveSignal(payload))
  links.ana = new PeerLink({
    polite: true,
    createConnection: network.createConnection,
    iceServers: [{ urls: ['stun:localhost:3478'] }],
    relayOnly,
    videoCodecs,
    sendSignal: (payload) => {
      sentByAna.push(payload)
      deliver('bob')(payload)
    },
  })
  links.bob = new PeerLink({
    polite: false,
    createConnection: network.createConnection,
    iceServers: [],
    relayOnly,
    videoCodecs,
    sendSignal: deliver('ana'),
  })
  return links as { ana: PeerLink; bob: PeerLink }
}

async function safetyCodesOf(links: { ana: PeerLink; bob: PeerLink }): Promise<{ ana: string; bob: string }> {
  const codeOf = (link: PeerLink) => new Promise<string>((resolve) => link.on('safetyCode', resolve))
  const [anaCode, bobCode] = await Promise.all([codeOf(links.ana), codeOf(links.bob)])
  return { ana: anaCode, bob: bobCode }
}

function sdpNaming(...fingerprints: string[]): string {
  return ['v=0', ...fingerprints.map((fingerprint) => `a=fingerprint:${fingerprint}`), ''].join('\r\n')
}

function opened(link: PeerLink): Promise<void> {
  return new Promise((resolve) => link.on('open', resolve))
}

describe('peer link', () => {
  let network: FakeRtcNetwork

  beforeEach(() => {
    network = new FakeRtcNetwork()
  })

  it('opens a data channel between both people', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
  })

  it('carries peer messages both ways', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const toAna: PeerMessage[] = []
    const toBob: PeerMessage[] = []
    anaLink.on('message', (message) => toAna.push(message))
    bobLink.on('message', (message) => toBob.push(message))
    anaLink.send({ type: 'chat', text: 'hi Bob' })
    bobLink.send({ type: 'name', name: 'Bob' })
    await vi.waitFor(() => {
      expect(toBob).toEqual([{ type: 'chat', text: 'hi Bob' }])
      expect(toAna).toEqual([{ type: 'name', name: 'Bob' }])
    })
  })

  it('shows both people the same safety code', async () => {
    const codes = await safetyCodesOf(linkPair(network))
    expect(codes.ana).toMatch(/^\d{4} \d{4} \d{4}$/)
    expect(codes.ana).toBe(codes.bob)
  })

  it('shows a fresh safety code for every call, even between the same certificates', async () => {
    const firstCall = await safetyCodesOf(linkPair(network))
    const secondCall = await safetyCodesOf(linkPair(new FakeRtcNetwork()))
    expect(secondCall.ana).not.toBe(firstCall.ana)
  })

  it('shows different safety codes when a connection used a certificate that is not the other person\'s', async () => {
    const links = linkPair(network)
    const anaConnection = network.connections[0] as FakePeerConnection
    anaConnection.certificateSeen = 'EE:EE'
    const codes = await safetyCodesOf(links)
    expect(codes.ana).not.toBe(codes.bob)
  })

  it('keeps the safety exchange out of the messages it hands on', async () => {
    const links = linkPair(network)
    const handedOn: PeerMessage[] = []
    links.ana.on('message', (message) => handedOn.push(message))
    links.bob.on('message', (message) => handedOn.push(message))
    await safetyCodesOf(links)
    expect(handedOn).toEqual([])
  })

  it('says the safety check failed when the other side repeats a step', async () => {
    const links = linkPair(network)
    const failed = new Promise<void>((resolve) => links.ana.on('safetyCheckFailed', resolve))
    await safetyCodesOf(links)
    network.connections[1]?.pairedChannels[0]?.send(JSON.stringify({ type: 'safetyReveal', nonce: 'a1'.repeat(32) }))
    await failed
  })

  it('refuses a later description that names another certificate, and says the safety check failed', async () => {
    const links = linkPair(network)
    const failed = new Promise<void>((resolve) => links.ana.on('safetyCheckFailed', resolve))
    await safetyCodesOf(links)
    const anaConnection = network.connections[0] as FakePeerConnection
    const checkedDescription = anaConnection.remoteDescription
    await links.ana.receiveSignal({ kind: 'description', description: { type: 'offer', sdp: sdpNaming('sha-256 EE:EE') } })
    await failed
    expect(anaConnection.remoteDescription).toBe(checkedDescription)
  })

  it('asks the browser to leave silence out of the sound it sends', async () => {
    const link = new PeerLink({ polite: true, createConnection: network.createConnection, iceServers: [], relayOnly: false, videoCodecs: [], sendSignal: () => {} })
    const sdp = `${sdpNaming('sha-256 AA:AA')}a=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n`
    await link.receiveSignal({ kind: 'description', description: { type: 'offer', sdp } })
    expect((network.connections[0] as FakePeerConnection).remoteDescription?.sdp).toContain('a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1')
  })

  it('refuses a description that names two different certificates', async () => {
    const ana = new PeerLink({
      polite: true,
      createConnection: network.createConnection,
      iceServers: [],
      relayOnly: false,
      videoCodecs: [],
      sendSignal: () => {},
    })
    const failed = new Promise<void>((resolve) => ana.on('safetyCheckFailed', resolve))
    await ana.receiveSignal({ kind: 'description', description: { type: 'offer', sdp: sdpNaming('sha-256 FA:KE:01', 'sha-256 EE:EE') } })
    await failed
    expect(network.connections[0]?.remoteDescription).toBeNull()
  })

  it('keeps the safety check through a restart that names the same certificate', async () => {
    const links = linkPair(network)
    let failures = 0
    links.ana.on('safetyCheckFailed', () => failures++)
    links.bob.on('safetyCheckFailed', () => failures++)
    await safetyCodesOf(links)
    links.ana.setRelayOnly(true)
    await vi.waitFor(() => expect(network.connections.map((connection) => connection.iceRestarts + (connection.signalingState === 'stable' ? 0 : 10))).toEqual([1, 0]))
    await vi.waitFor(() => expect(network.connections[1]?.remoteDescription?.type).toBe('offer'))
    expect(failures).toBe(0)
  })

  it('announces the open channel once, though the browser reports it twice on the receiving side', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    let anaOpened = 0
    anaLink.on('open', () => (anaOpened += 1))
    await safetyCodesOf({ ana: anaLink, bob: bobLink })
    expect(anaOpened).toBe(1)
  })

  it('carries everything over one transport, so one pair of certificates covers the whole call', () => {
    linkPair(network)
    expect(network.connections.map((connection) => connection.config.bundlePolicy)).toEqual(['max-bundle', 'max-bundle'])
  })

  it('delivers local media as a remote stream on the other side', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const remoteStreams: MediaStream[] = []
    bobLink.on('remoteStream', (stream) => remoteStreams.push(stream))
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
    await vi.waitFor(() => expect(remoteStreams.at(-1)?.getTracks()).toHaveLength(2))
  })

  it('settles when both people add media at the same moment', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const atAna: MediaStream[] = []
    const atBob: MediaStream[] = []
    anaLink.on('remoteStream', (stream) => atAna.push(stream))
    bobLink.on('remoteStream', (stream) => atBob.push(stream))
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
    bobLink.setLocalMedia(asMediaStream(new FakeMediaStream('bob-cam', ['audio', 'video'])))
    await vi.waitFor(() => {
      expect(atAna.at(-1)?.getTracks()).toHaveLength(2)
      expect(atBob.at(-1)?.getTracks()).toHaveLength(2)
    })
    expect(network.connections.map((connection) => connection.signalingState)).toEqual(['stable', 'stable'])
  })

  it('leaves the first offer to the impolite side when both people already have media', async () => {
    const sentByAna: SignalPayload[] = []
    const { ana: anaLink, bob: bobLink } = linkPair(network, false, sentByAna)
    const atAna: MediaStream[] = []
    const atBob: MediaStream[] = []
    anaLink.on('remoteStream', (stream) => atAna.push(stream))
    bobLink.on('remoteStream', (stream) => atBob.push(stream))
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
    bobLink.setLocalMedia(asMediaStream(new FakeMediaStream('bob-cam', ['audio', 'video'])))
    await Promise.all([opened(anaLink), opened(bobLink)])
    await vi.waitFor(() => {
      expect(atAna.at(-1)?.getTracks()).toHaveLength(2)
      expect(atBob.at(-1)?.getTracks()).toHaveLength(2)
    })
    const firstDescriptionFromAna = sentByAna.find((payload) => payload.kind === 'description')
    expect(firstDescriptionFromAna?.kind === 'description' && firstDescriptionFromAna.description.type).toBe('answer')
  })

  describe('video codecs', () => {
    const vp9: RTCRtpCodec = { mimeType: 'video/VP9', clockRate: 90000 }
    const vp8: RTCRtpCodec = { mimeType: 'video/VP8', clockRate: 90000 }
    const preferencesByKind = (connection: FakePeerConnection) =>
      Object.fromEntries(connection.getTransceivers().map((transceiver) => [transceiver.sender.track?.kind, transceiver.codecPreferences]))

    it('asks for video in the codecs it was given, in their order, and leaves audio to the browser', async () => {
      const { ana: anaLink } = linkPair(network, false, [], [vp9, vp8])
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      expect(preferencesByKind(network.connections[0] as FakePeerConnection)).toEqual({ audio: null, video: [vp9, vp8] })
    })

    it('leaves video to the browser when it was given no codecs', async () => {
      const { ana: anaLink } = linkPair(network)
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      expect(preferencesByKind(network.connections[0] as FakePeerConnection)).toEqual({ audio: null, video: null })
    })

    it('switches video codecs during a call, and agrees them again with the other side', async () => {
      const h264: RTCRtpCodec = { mimeType: 'video/H264', clockRate: 90000 }
      const sentByAna: SignalPayload[] = []
      const { ana: anaLink, bob: bobLink } = linkPair(network, false, sentByAna, [vp9, h264])
      await Promise.all([opened(anaLink), opened(bobLink)])
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      const anaConnection = network.connections[0] as FakePeerConnection
      await vi.waitFor(() => expect(anaConnection.signalingState).toBe('stable'))
      const descriptions = () => sentByAna.filter((payload) => payload.kind === 'description').length
      const before = descriptions()
      anaLink.preferVideoCodecs([h264, vp9])
      expect(preferencesByKind(anaConnection)).toEqual({ audio: null, video: [h264, vp9] })
      await vi.waitFor(() => expect(descriptions()).toBeGreaterThan(before))
    })

    it('waits for an agreement under way before agreeing new video codecs', async () => {
      const h264: RTCRtpCodec = { mimeType: 'video/H264', clockRate: 90000 }
      const sentByAna: SignalPayload[] = []
      const { ana: anaLink, bob: bobLink } = linkPair(network, false, sentByAna, [vp9, h264])
      await Promise.all([opened(anaLink), opened(bobLink)])
      const atBob: MediaStream[] = []
      bobLink.on('remoteStream', (stream) => atBob.push(stream))
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      await vi.waitFor(() => expect(atBob.at(-1)?.getTracks()).toHaveLength(2))
      const anaConnection = network.connections[0] as FakePeerConnection
      await vi.waitFor(() => expect(anaConnection.signalingState).toBe('stable'))
      const offersFromAna = () => sentByAna.filter((payload) => payload.kind === 'description' && payload.description.type === 'offer').length
      const offersBefore = offersFromAna()
      anaConnection.signalingState = 'have-remote-offer'
      anaLink.preferVideoCodecs([h264, vp9])
      anaConnection.signalingState = 'stable'
      await Promise.resolve()
      expect(offersFromAna()).toBe(offersBefore)
      bobLink.setLocalMedia(asMediaStream(new FakeMediaStream('bob-cam', ['audio', 'video'])))
      await vi.waitFor(() => expect(offersFromAna()).toBeGreaterThan(offersBefore))
    })

    it('leaves a call alone when the video codecs it is asked for are the ones it has', async () => {
      const { ana: anaLink, bob: bobLink } = linkPair(network, false, [], [vp9, vp8])
      await Promise.all([opened(anaLink), opened(bobLink)])
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      const anaConnection = network.connections[0] as FakePeerConnection
      const offering = vi.spyOn(anaConnection, 'setLocalDescription')
      offering.mockClear()
      anaLink.preferVideoCodecs([{ ...vp9 }, { ...vp8 }])
      expect(offering).not.toHaveBeenCalled()
      anaLink.preferVideoCodecs([vp8, vp9])
      expect(offering).toHaveBeenCalled()
    })

    it('still sends video when the browser refuses the codecs', async () => {
      const { ana: anaLink, bob: bobLink } = linkPair(network, false, [], [vp9, vp8])
      network.connections.forEach((connection) => (connection.refusesCodecPreferences = true))
      const atBob: MediaStream[] = []
      bobLink.on('remoteStream', (stream) => atBob.push(stream))
      anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
      await vi.waitFor(() => expect(atBob.at(-1)?.getTracks()).toHaveLength(2))
    })
  })

  describe('sharing a screen', () => {
    const sentBy = (connection: FakePeerConnection) => connection.getSenders().map((sender) => sender.track?.id ?? null)
    const camera = () => asMediaStream(new FakeMediaStream('cam', ['audio', 'video']))
    const screen = (name = 'screen') => asMediaStream(new FakeMediaStream(name, ['video']))
    const streamsReaching = (link: PeerLink) => {
      const streams = new Set<MediaStream>()
      link.on('remoteStream', (stream) => streams.add(stream))
      return () => Object.fromEntries([...streams].map((stream) => [stream.id, stream.getTracks().map((track) => track.id)]))
    }
    const openPair = async (videoCodecs: RTCRtpCodec[] = []) => {
      const links = linkPair(network, false, [], videoCodecs)
      await Promise.all([opened(links.ana), opened(links.bob)])
      return { anaLink: links.ana, bobLink: links.bob, anaConnection: network.connections[0] as FakePeerConnection }
    }

    it('sends the screen next to the camera and the microphone, as a stream of its own', async () => {
      const { anaLink, bobLink, anaConnection } = await openPair()
      const atBob = streamsReaching(bobLink)
      anaLink.setLocalMedia(camera())
      anaLink.setScreen(screen())
      expect(sentBy(anaConnection)).toEqual(['cam-audio-0', 'cam-video-1', 'screen-video-0'])
      await vi.waitFor(() => expect(atBob()).toEqual({ cam: ['cam-audio-0', 'cam-video-1'], screen: ['screen-video-0'] }))
    })

    it('stops sending the screen and keeps sending the camera and the microphone', async () => {
      const { anaLink, anaConnection } = await openPair()
      anaLink.setLocalMedia(camera())
      anaLink.setScreen(screen())
      anaLink.setScreen(null)
      expect(sentBy(anaConnection)).toEqual(['cam-audio-0', 'cam-video-1', null])
    })

    it('sends the screen of someone who has no camera', async () => {
      const { anaLink, bobLink } = await openPair()
      const atBob = streamsReaching(bobLink)
      anaLink.setScreen(screen())
      await vi.waitFor(() => expect(atBob()).toEqual({ screen: ['screen-video-0'] }))
    })

    it('keeps the camera apart from the screen when the camera turns on while sharing', async () => {
      const { anaLink, bobLink } = await openPair()
      const atBob = streamsReaching(bobLink)
      anaLink.setScreen(screen())
      anaLink.setLocalMedia(camera())
      await vi.waitFor(() => expect(atBob()).toEqual({ screen: ['screen-video-0'], cam: ['cam-audio-0', 'cam-video-1'] }))
    })

    it('sends the next screen as a stream of its own too', async () => {
      const { anaLink, bobLink } = await openPair()
      const atBob = streamsReaching(bobLink)
      anaLink.setScreen(screen('first'))
      anaLink.setScreen(null)
      anaLink.setScreen(screen('second'))
      await vi.waitFor(() => expect(atBob()).toMatchObject({ second: ['second-video-0'] }))
    })

    it('asks for the screen in the video codecs it was given', async () => {
      const vp9: RTCRtpCodec = { mimeType: 'video/VP9', clockRate: 90000 }
      const { anaLink, anaConnection } = await openPair([vp9])
      anaLink.setScreen(screen())
      expect(anaConnection.getTransceivers().map((transceiver) => transceiver.codecPreferences)).toEqual([[vp9]])
    })
  })

  describe('reaching the other side', () => {
    const openPair = async () => {
      const links = linkPair(network)
      await Promise.all([opened(links.ana), opened(links.bob)])
      return { anaLink: links.ana, anaConnection: network.connections[0] as FakePeerConnection }
    }

    it('says when the connection fails, and when it works again', async () => {
      const { anaLink, anaConnection } = await openPair()
      const reachable: boolean[] = []
      anaLink.on('reachable', (canReach) => reachable.push(canReach))
      anaConnection.fail()
      expect(reachable).toEqual([false])
      anaConnection.recover()
      expect(reachable).toEqual([false, true])
    })

    it('stays open through a failed connection, so it can recover', async () => {
      const { anaLink, anaConnection } = await openPair()
      const closed = vi.fn()
      anaLink.on('closed', closed)
      anaConnection.fail()
      expect(closed).not.toHaveBeenCalled()
    })
  })

  it('keeps the camera to itself while told to, and sends it again after', async () => {
    const { ana: anaLink } = linkPair(network)
    const camera = new FakeMediaStream('cam', ['audio', 'video'])
    anaLink.setSendsCamera(false)
    anaLink.setLocalMedia(asMediaStream(camera))
    const anaConnection = network.connections[0] as FakePeerConnection
    const sentKinds = () => anaConnection.getSenders().map((sender) => sender.track?.kind ?? null)
    expect(sentKinds()).toEqual(['audio'])
    anaLink.setSendsCamera(true)
    expect(sentKinds()).toEqual(['audio', 'video'])
    anaLink.setSendsCamera(false)
    await vi.waitFor(() => expect(sentKinds()).toEqual(['audio', null]))
  })

  describe('stills', () => {
    const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).buffer
    const stillsChannelOf = (connection: FakePeerConnection | undefined) => connection?.pairedChannels.find((channel) => channel.label === 'vmux-stills')
    const stillsOpen = async (links: { ana: PeerLink; bob: PeerLink }) => {
      await Promise.all([opened(links.ana), opened(links.bob)])
      await vi.waitFor(() => expect(network.connections.every((connection) => stillsChannelOf(connection)?.readyState === 'open')).toBe(true))
    }

    it('go over a channel of their own that never waits for a lost one', async () => {
      const links = linkPair(network)
      await stillsOpen(links)
      const received = new Promise<Still>((resolve) => links.bob.on('still', resolve))
      expect(links.ana.sendStill(JPEG)).toBe(true)
      expect(await received).toEqual({ type: 'image/jpeg', bytes: JPEG })
      expect(stillsChannelOf(network.connections[1])?.options).toEqual({ ordered: false, maxRetransmits: 0, negotiated: true, id: 100 })
    })

    it('are agreed on by both sides, so an older tab that knows no stills never sees their channel', async () => {
      const announced: string[] = []
      const links = linkPair(network)
      network.connections.forEach((connection) => {
        const adopt = connection.ondatachannel
        connection.ondatachannel = (event) => {
          announced.push(event.channel.label)
          adopt?.(event)
        }
      })
      await stillsOpen(links)
      expect(announced).toEqual(['vmux'])
    })

    it('leave the room messages to the first channel', async () => {
      const links = linkPair(network)
      await stillsOpen(links)
      const messages: unknown[] = []
      links.bob.on('message', (message) => messages.push(message))
      links.ana.send({ type: 'chat', text: 'hi' })
      await vi.waitFor(() => expect(messages).toEqual([{ type: 'chat', text: 'hi' }]))
    })

    it('are dropped when they are not a picture', async () => {
      const links = linkPair(network)
      await stillsOpen(links)
      const stills: Still[] = []
      links.bob.on('still', (still) => stills.push(still))
      stillsChannelOf(network.connections[0])?.send(new Uint8Array([1, 2, 3]).buffer)
      stillsChannelOf(network.connections[0])?.send('{"type":"chat","text":"hi"}')
      links.ana.sendStill(JPEG)
      await vi.waitFor(() => expect(stills).toHaveLength(1))
    })

    it('are skipped while the last one is still on its way', async () => {
      const links = linkPair(network)
      await stillsOpen(links)
      const channel = stillsChannelOf(network.connections[0])
      if (channel) channel.bufferedAmount = 4000
      expect(links.ana.sendStill(JPEG)).toBe(false)
      expect(channel?.sent).toEqual([])
    })

    it('are not sent before the channel opens', () => {
      const links = linkPair(network)
      expect(links.ana.sendStill(JPEG)).toBe(false)
    })
  })

  it('stops sending media when local media is removed', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
    anaLink.setLocalMedia(null)
    const anaConnection = network.connections[0] as FakePeerConnection
    await vi.waitFor(() => expect(anaConnection.signalingState).toBe('stable'))
    expect(anaConnection.getSenders().every((sender) => sender.track === null)).toBe(true)
  })

  it('tells the other side when one side closes', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const closed = new Promise<void>((resolve) => bobLink.on('closed', resolve))
    anaLink.close()
    await closed
  })

  it('asks for relay-only connections when told to', () => {
    linkPair(network, true)
    expect(network.connections.map((connection) => connection.config.iceTransportPolicy)).toEqual(['relay', 'relay'])
  })

  it('moves a running link onto the relay with new connection settings and an ICE restart, keeping the rest of its settings', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const anaConnection = network.connections[0] as FakePeerConnection
    anaLink.setRelayOnly(true)
    expect(anaConnection.config).toEqual({ iceServers: [{ urls: ['stun:localhost:3478'] }], iceTransportPolicy: 'relay', bundlePolicy: 'max-bundle' })
    expect(anaConnection.iceRestarts).toBe(1)
    await vi.waitFor(() => expect(network.connections.map((connection) => connection.signalingState)).toEqual(['stable', 'stable']))
  })

  it('leaves a link alone that already connects the way it is told to', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    anaLink.setRelayOnly(false)
    expect(network.connections[0]?.iceRestarts).toBe(0)
  })

  it('uses the ice servers it is given', () => {
    linkPair(network)
    expect(network.connections[0]?.config.iceServers).toEqual([{ urls: ['stun:localhost:3478'] }])
  })

  it('ignores data it cannot understand', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const received: PeerMessage[] = []
    bobLink.on('message', (message) => received.push(message))
    network.connections[0]?.pairedChannels[0]?.send('<script>')
    anaLink.send({ type: 'name', name: 'Ana' })
    await vi.waitFor(() => expect(received).toEqual([{ type: 'name', name: 'Ana' }]))
  })

  it('reuses its senders for the next call instead of adding more', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    const anaConnection = network.connections[0] as FakePeerConnection
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('first-call', ['audio', 'video'])))
    await vi.waitFor(() => expect(anaConnection.signalingState).toBe('stable'))
    anaLink.setLocalMedia(null)
    const secondCall = new FakeMediaStream('second-call', ['audio', 'video'])
    anaLink.setLocalMedia(asMediaStream(secondCall))
    await vi.waitFor(() => expect(anaConnection.getSenders().map((sender) => sender.track)).toEqual(secondCall.getTracks()))
    expect(anaConnection.getSenders()).toHaveLength(2)
  })

  it('keeps the remote stream for later calls', async () => {
    const { ana: anaLink, bob: bobLink } = linkPair(network)
    await Promise.all([opened(anaLink), opened(bobLink)])
    anaLink.setLocalMedia(asMediaStream(new FakeMediaStream('ana-cam', ['audio', 'video'])))
    await vi.waitFor(() => expect(bobLink.remoteStream?.getTracks()).toHaveLength(2))
  })
})
