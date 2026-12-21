import type { IceServer, SignalPayload } from '../../shared/messages.ts'
import { isSafetyMessage, parsePeerMessage, type PeerMessage, type RoomMessage, type SafetyMessage } from '../../shared/peerMessages.ts'
import { readStill, type Still } from '../../shared/still.ts'
import { Emitter } from '../events/emitter.ts'
import { readLinkStats, statisticsOf, type LinkStats } from './callStats.ts'
import { certificateNamedIn, connectionFingerprints } from './fingerprint.ts'
import { withOpusDtx } from './opusDtx.ts'
import { beginSafetyExchange, continueSafetyExchange, randomNonce, SAFETY_CHECK_FAILED, type SafetyExchange, type SafetyStep } from './safetyExchange.ts'

export type RtcFactory = (config: RTCConfiguration) => RTCPeerConnection

export type PeerLinkOptions = {
  polite: boolean
  createConnection: RtcFactory
  iceServers: IceServer[]
  relayOnly: boolean
  videoCodecs: RTCRtpCodec[]
  sendSignal: (payload: SignalPayload) => void
}

type PeerLinkEvents = {
  open: []
  message: [RoomMessage]
  remoteStream: [MediaStream]
  still: [Still]
  safetyCode: [string]
  safetyCheckFailed: []
  reachable: [boolean]
  closed: []
}

const CHANNEL_LABEL = 'vmux'
const STILLS_LABEL = 'vmux-stills'
const STILLS_CHANNEL_ID = 100
const STILLS_CHANNEL: RTCDataChannelInit = { ordered: false, maxRetransmits: 0, negotiated: true, id: STILLS_CHANNEL_ID }
type MediaKind = 'audio' | 'video'

export class PeerLink {
  private readonly connection: RTCPeerConnection
  private readonly polite: boolean
  private readonly sendSignal: (payload: SignalPayload) => void
  private videoCodecs: RTCRtpCodec[]
  private readonly videoSenders = new Set<RTCRtpSender>()
  private videoCodecsToAgree = false
  private readonly events = new Emitter<PeerLinkEvents>()
  private channel: RTCDataChannel | null = null
  private stillsChannel: RTCDataChannel | null = null
  private latestRemoteStream: MediaStream | null = null
  private readonly sendersByKind = new Map<string, RTCRtpSender>()
  private localMedia: MediaStream | null = null
  private screenSender: RTCRtpSender | null = null
  private sendsCamera = true
  private makingOffer = false
  private ignoreOffer = false
  private settingRemoteAnswer = false
  private opened = false
  private ended = false
  private safetyExchange: SafetyExchange = { step: 'notBegun' }
  private theirCertificate: string | null = null
  private safetySteps: Promise<void> = Promise.resolve()

  constructor(options: PeerLinkOptions) {
    this.polite = options.polite
    this.sendSignal = options.sendSignal
    this.videoCodecs = options.videoCodecs
    this.connection = options.createConnection({
      iceServers: options.iceServers,
      iceTransportPolicy: transportPolicyFor(options.relayOnly),
      bundlePolicy: 'max-bundle',
    })
    this.connection.onnegotiationneeded = () => void this.offer()
    this.connection.onicecandidate = ({ candidate }) => this.shareCandidate(candidate)
    this.connection.ondatachannel = ({ channel }) => this.adopt(channel)
    this.connection.ontrack = ({ streams }) => this.receiveStream(streams[0])
    this.connection.onconnectionstatechange = () => this.followConnection()
    this.adoptStills(this.connection.createDataChannel(STILLS_LABEL, STILLS_CHANNEL))
    if (!this.polite) this.adopt(this.connection.createDataChannel(CHANNEL_LABEL))
  }

  on<Name extends keyof PeerLinkEvents>(name: Name, listener: (...args: PeerLinkEvents[Name]) => void): () => void {
    return this.events.on(name, listener)
  }

  async receiveSignal(payload: SignalPayload): Promise<void> {
    try {
      if (payload.kind === 'description') await this.receiveDescription(payload.description)
      else await this.receiveCandidate(payload.candidate)
    } catch (error) {
      console.warn('[vmux] negotiation failed', error)
    }
  }

  send(message: PeerMessage): void {
    if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(message))
  }

  get remoteStream(): MediaStream | null {
    return this.latestRemoteStream
  }

  sendStill(bytes: ArrayBuffer): boolean {
    const channel = this.stillsChannel
    if (channel?.readyState !== 'open' || channel.bufferedAmount > 0) return false
    channel.send(bytes)
    return true
  }

  async readStats(): Promise<LinkStats> {
    return readLinkStats(await statisticsOf(this.connection))
  }

  setLocalMedia(stream: MediaStream | null): void {
    this.localMedia = stream
    if (this.ended) return
    this.sendTrack('audio', trackOf(stream, 'audio'))
    this.sendTrack('video', trackOf(stream, 'video'))
  }

  setSendsCamera(sends: boolean): void {
    this.sendsCamera = sends
    if (this.ended) return
    this.sendTrack('video', trackOf(this.localMedia, 'video'))
  }

  setScreen(screen: MediaStream | null): void {
    if (this.ended) return
    this.stopSendingScreen()
    const track = trackOf(screen, 'video')
    if (screen && track) this.screenSender = this.startSending(track, screen)
  }

  setRelayOnly(relayOnly: boolean): void {
    const settings = this.connection.getConfiguration()
    const iceTransportPolicy = transportPolicyFor(relayOnly)
    if (this.ended || settings.iceTransportPolicy === iceTransportPolicy) return
    this.connection.setConfiguration({ ...settings, iceTransportPolicy })
    this.connection.restartIce()
  }

  close(): void {
    this.stillsChannel?.close()
    this.channel?.close()
    this.connection.close()
    this.end()
  }

  private sendTrack(kind: MediaKind, available: MediaStreamTrack | null): void {
    const track = kind === 'video' && !this.sendsCamera ? null : available
    const sender = this.sendersByKind.get(kind)
    if (sender) {
      void sender.replaceTrack(track)
      return
    }
    if (track && this.localMedia) this.sendersByKind.set(kind, this.startSending(track, this.localMedia))
  }

  private stopSendingScreen(): void {
    if (this.screenSender) this.connection.removeTrack(this.screenSender)
    this.screenSender = null
  }

  preferVideoCodecs(codecs: RTCRtpCodec[]): void {
    if (sameCodecs(codecs, this.videoCodecs)) return
    this.videoCodecs = codecs
    this.videoSenders.forEach((sender) => this.applyVideoCodecs(sender))
    this.videoCodecsToAgree = this.videoSenders.size > 0
    this.agreeVideoCodecs()
  }

  private agreeVideoCodecs(): void {
    if (!this.videoCodecsToAgree || this.makingOffer || this.connection.signalingState !== 'stable') return
    this.videoCodecsToAgree = false
    void this.offer()
  }

  private startSending(track: MediaStreamTrack, stream: MediaStream): RTCRtpSender {
    const sender = this.connection.addTrack(track, stream)
    if (track.kind === 'video') {
      this.videoSenders.add(sender)
      this.applyVideoCodecs(sender)
    }
    return sender
  }

  private applyVideoCodecs(sender: RTCRtpSender): void {
    if (this.videoCodecs.length === 0) return
    try {
      this.connection
        .getTransceivers()
        .find((transceiver) => transceiver.sender === sender)
        ?.setCodecPreferences(this.videoCodecs)
    } catch (error) {
      console.warn('[vmux] the browser keeps its own video codecs', error)
    }
  }

  private async offer(): Promise<void> {
    if (this.waitingForFirstOffer()) return
    try {
      this.makingOffer = true
      await this.connection.setLocalDescription()
      this.shareLocalDescription()
    } catch (error) {
      console.warn('[vmux] offer failed', error)
    } finally {
      this.makingOffer = false
    }
  }

  private waitingForFirstOffer(): boolean {
    return this.polite && this.connection.remoteDescription === null
  }

  private async receiveDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (!this.keepsTheirCertificate(description)) return this.failSafetyCheck()
    const readyForOffer = !this.makingOffer && (this.connection.signalingState === 'stable' || this.settingRemoteAnswer)
    const offerCollision = description.type === 'offer' && !readyForOffer
    this.ignoreOffer = !this.polite && offerCollision
    if (this.ignoreOffer) return
    this.settingRemoteAnswer = description.type === 'answer'
    await this.connection.setRemoteDescription({ type: description.type, sdp: withOpusDtx(description.sdp ?? '') })
    this.settingRemoteAnswer = false
    if (description.type === 'offer') {
      await this.connection.setLocalDescription()
      this.shareLocalDescription()
    }
    this.agreeVideoCodecs()
  }

  private keepsTheirCertificate(description: RTCSessionDescriptionInit): boolean {
    const named = certificateNamedIn(description.sdp ?? '')
    this.theirCertificate ??= named
    return named !== null && named === this.theirCertificate
  }

  private failSafetyCheck(): void {
    this.takeSafetyStep(async () => SAFETY_CHECK_FAILED)
  }

  private async receiveCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    try {
      await this.connection.addIceCandidate(candidate)
    } catch (error) {
      if (!this.ignoreOffer) throw error
    }
  }

  private shareLocalDescription(): void {
    const description = this.connection.localDescription
    if (!description) return
    const type = description.type
    this.sendSignal({ kind: 'description', description: { type, sdp: description.sdp } })
  }

  private shareCandidate(candidate: RTCIceCandidate | null): void {
    if (!candidate) return
    const { sdpMid, sdpMLineIndex } = candidate
    this.sendSignal({ kind: 'candidate', candidate: { candidate: candidate.candidate, sdpMid, sdpMLineIndex } })
  }

  private adoptStills(channel: RTCDataChannel): void {
    this.stillsChannel = channel
    channel.binaryType = 'arraybuffer'
    channel.onmessage = ({ data }) => this.receiveStill(data)
  }

  private receiveStill(data: unknown): void {
    const still = data instanceof ArrayBuffer ? readStill(data) : null
    if (still) this.events.emit('still', still)
  }

  private adopt(channel: RTCDataChannel): void {
    this.channel = channel
    channel.onopen = () => this.announceOpen()
    channel.onmessage = ({ data }) => this.receiveMessage(data)
    channel.onclose = () => this.end()
    if (channel.readyState === 'open') this.announceOpen()
  }

  private announceOpen(): void {
    if (this.opened) return
    this.opened = true
    this.events.emit('open')
    this.takeSafetyStep(() => beginSafetyExchange(this.safetyExchange, this.polite ? 'answers' : 'commits', randomNonce))
  }

  private receiveMessage(data: unknown): void {
    const message = typeof data === 'string' ? parsePeerMessage(data) : null
    if (!message) return
    if (isSafetyMessage(message)) this.takeSafetyStep(() => this.continueSafetyExchange(message))
    else this.events.emit('message', message)
  }

  private async continueSafetyExchange(message: SafetyMessage): Promise<SafetyStep> {
    return continueSafetyExchange(this.safetyExchange, message, await connectionFingerprints(this.connection), randomNonce)
  }

  private takeSafetyStep(step: () => Promise<SafetyStep>): void {
    this.safetySteps = this.safetySteps
      .then(step)
      .catch(() => SAFETY_CHECK_FAILED)
      .then((taken) => this.settleSafetyStep(taken))
  }

  private settleSafetyStep({ exchange, send }: SafetyStep): void {
    const failedBefore = this.safetyExchange.step === 'failed'
    this.safetyExchange = exchange
    send.forEach((message) => this.send(message))
    if (exchange.step === 'agreed') this.events.emit('safetyCode', exchange.code)
    if (exchange.step === 'failed' && !failedBefore) this.events.emit('safetyCheckFailed')
  }

  private receiveStream(stream: MediaStream | undefined): void {
    if (!stream) return
    this.latestRemoteStream = stream
    this.events.emit('remoteStream', stream)
  }

  private followConnection(): void {
    const state = this.connection.connectionState
    if (state === 'closed') this.end()
    if (state === 'connected') this.events.emit('reachable', true)
    if (state === 'failed') this.events.emit('reachable', false)
  }

  private end(): void {
    if (this.ended) return
    this.ended = true
    this.events.emit('closed')
  }
}

function trackOf(stream: MediaStream | null, kind: MediaKind): MediaStreamTrack | null {
  return stream?.getTracks().find((track) => track.kind === kind) ?? null
}

function transportPolicyFor(relayOnly: boolean): RTCIceTransportPolicy {
  return relayOnly ? 'relay' : 'all'
}

function sameCodecs(one: RTCRtpCodec[], other: RTCRtpCodec[]): boolean {
  const named = (codecs: RTCRtpCodec[]) => codecs.map((codec) => `${codec.mimeType} ${codec.sdpFmtpLine ?? ''}`).join(',')
  return named(one) === named(other)
}
