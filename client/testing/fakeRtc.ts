type DescriptionInit = { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string }
type FakeTrack = {
  id: string
  kind: 'audio' | 'video'
  enabled: boolean
  stopped: boolean
  constraints: MediaTrackConstraints | null
  refusesConstraints: boolean
  contentHint: string
  facingMode: string | undefined
  onended: (() => void) | null
  stop(): void
  applyConstraints(constraints: MediaTrackConstraints): Promise<void>
  getSettings(): MediaTrackSettings
}
type FakeSender = { track: FakeTrack | null; streamId: string; replaceTrack(track: FakeTrack | null): Promise<void> }
type FakeTransceiver = { sender: FakeSender; codecPreferences: RTCRtpCodec[] | null; setCodecPreferences(codecs: RTCRtpCodec[]): void }

const tick = () => Promise.resolve()

const fingerprintIn = (sdp: string) => /^a=fingerprint:(.+)$/m.exec(sdp)?.[1]?.trim() ?? null

const EnvironmentMediaStream = (globalThis.MediaStream ?? Object) as unknown as new () => object

export class FakeMediaStream extends EnvironmentMediaStream {
  readonly id: string
  private readonly tracks: FakeTrack[] = []

  constructor(id: string, kinds: Array<'audio' | 'video'> = [], facingMode?: string) {
    super()
    this.id = id
    kinds.forEach((kind, index) => this.tracks.push(fakeTrack(`${id}-${kind}-${index}`, kind, kind === 'video' ? facingMode : undefined)))
  }

  getTracks(): FakeTrack[] {
    return [...this.tracks]
  }

  getAudioTracks(): FakeTrack[] {
    return this.tracks.filter((track) => track.kind === 'audio')
  }

  getVideoTracks(): FakeTrack[] {
    return this.tracks.filter((track) => track.kind === 'video')
  }

  addTrack(track: FakeTrack): void {
    this.tracks.push(track)
  }
}

export function fakeTrack(id: string, kind: 'audio' | 'video', facingMode?: string): FakeTrack {
  return {
    id,
    kind,
    enabled: true,
    stopped: false,
    constraints: null,
    refusesConstraints: false,
    contentHint: '',
    facingMode,
    onended: null,
    stop() {
      this.stopped = true
    },
    async applyConstraints(constraints) {
      if (this.refusesConstraints) throw new DOMException('Cannot satisfy constraints', 'OverconstrainedError')
      this.constraints = constraints
    },
    getSettings() {
      return this.facingMode === undefined ? {} : { facingMode: this.facingMode }
    },
  }
}

export class FakeDataChannel {
  readonly label: string
  readonly options: RTCDataChannelInit
  readyState: 'connecting' | 'open' | 'closed' = 'connecting'
  binaryType: BinaryType = 'blob'
  bufferedAmount = 0
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string | ArrayBuffer }) => void) | null = null
  onclose: (() => void) | null = null
  partner: FakeDataChannel | null = null
  readonly sent: Array<string | ArrayBuffer> = []

  constructor(label: string, options: RTCDataChannelInit = {}) {
    this.label = label
    this.options = options
  }

  send(data: string | ArrayBuffer): void {
    if (this.readyState !== 'open') throw new Error('InvalidStateError: channel is not open')
    this.sent.push(data)
    const partner = this.partner
    queueMicrotask(() => partner?.onmessage?.({ data }))
  }

  close(): void {
    if (this.readyState === 'closed') return
    this.readyState = 'closed'
    this.onclose?.()
    this.partner?.close()
  }
}

export class FakePeerConnection {
  config: RTCConfiguration
  iceRestarts = 0
  readonly fingerprint: string
  signalingState: 'stable' | 'have-local-offer' | 'have-remote-offer' | 'closed' = 'stable'
  connectionState: 'new' | 'connected' | 'disconnected' | 'failed' | 'closed' = 'new'
  localDescription: DescriptionInit | null = null
  remoteDescription: DescriptionInit | null = null
  onnegotiationneeded: (() => void) | null = null
  onicecandidate: ((event: { candidate: null }) => void) | null = null
  ondatachannel: ((event: { channel: FakeDataChannel }) => void) | null = null
  ontrack: ((event: { track: FakeTrack; streams: FakeMediaStream[] }) => void) | null = null
  onconnectionstatechange: (() => void) | null = null
  readonly addedCandidates: unknown[] = []
  certificateSeen: string | null = null
  refusesCodecPreferences = false
  incomingAudioLevel = 0
  private readonly network: FakeRtcNetwork
  private readonly unpairedChannels: FakeDataChannel[] = []
  private readonly agreedChannels: FakeDataChannel[] = []
  readonly pairedChannels: FakeDataChannel[] = []
  private readonly senders: FakeSender[] = []
  private readonly transceivers: FakeTransceiver[] = []
  private readonly remoteStreams = new Map<string, FakeMediaStream>()
  private readonly announcedTracks = new Set<string>()
  private stableLocalDescription: DescriptionInit | null = null
  private negotiationNeeded = false
  private negotiationQueued = false
  private partner: FakePeerConnection | null = null

  constructor(network: FakeRtcNetwork, fingerprint: string, config: RTCConfiguration) {
    this.network = network
    this.fingerprint = fingerprint
    this.config = config
  }

  createDataChannel(label: string, options?: RTCDataChannelInit): FakeDataChannel {
    const channel = new FakeDataChannel(label, options)
    if (options?.negotiated) this.agreedChannels.push(channel)
    else this.unpairedChannels.push(channel)
    this.markNegotiationNeeded()
    return channel
  }

  addTrack(track: FakeTrack, stream: FakeMediaStream): FakeSender {
    const sender: FakeSender = {
      track,
      streamId: stream.id,
      async replaceTrack(next) {
        sender.track = next
      },
    }
    this.senders.push(sender)
    this.transceivers.push(this.transceiverFor(sender))
    this.markNegotiationNeeded()
    return sender
  }

  getTransceivers(): FakeTransceiver[] {
    return [...this.transceivers]
  }

  private transceiverFor(sender: FakeSender): FakeTransceiver {
    const refuses = () => this.refusesCodecPreferences
    const transceiver: FakeTransceiver = {
      sender,
      codecPreferences: null,
      setCodecPreferences(codecs) {
        if (refuses()) throw new DOMException('Not these codecs', 'InvalidModificationError')
        transceiver.codecPreferences = codecs
      },
    }
    return transceiver
  }

  removeTrack(sender: FakeSender): void {
    sender.track = null
    this.markNegotiationNeeded()
  }

  getSenders(): FakeSender[] {
    return [...this.senders]
  }

  async setLocalDescription(description?: DescriptionInit): Promise<void> {
    await tick()
    const type = description?.type ?? (this.signalingState === 'have-remote-offer' ? 'answer' : 'offer')
    if (type === 'offer') {
      if (this.signalingState !== 'stable') throw new Error(`InvalidStateError: cannot offer in ${this.signalingState}`)
      this.signalingState = 'have-local-offer'
      this.negotiationNeeded = false
    } else {
      if (this.signalingState !== 'have-remote-offer') throw new Error(`InvalidStateError: cannot answer in ${this.signalingState}`)
      this.signalingState = 'stable'
    }
    this.localDescription = { type, sdp: this.describe() }
    if (this.signalingState === 'stable') this.settle()
  }

  async setRemoteDescription(description: DescriptionInit): Promise<void> {
    await tick()
    if (description.type === 'offer') {
      if (this.signalingState === 'have-local-offer') this.rollback()
      this.signalingState = 'have-remote-offer'
    } else if (description.type === 'answer') {
      if (this.signalingState !== 'have-local-offer') throw new Error(`InvalidStateError: unexpected answer in ${this.signalingState}`)
      this.signalingState = 'stable'
    }
    this.remoteDescription = description
    this.announceRemoteTracks(description.sdp ?? '')
    if (this.signalingState === 'stable') this.settle()
  }

  async addIceCandidate(candidate: unknown): Promise<void> {
    await tick()
    if (!this.remoteDescription) throw new Error('InvalidStateError: no remote description')
    this.addedCandidates.push(candidate)
  }

  getConfiguration(): RTCConfiguration {
    return { ...this.config }
  }

  setConfiguration(config: RTCConfiguration): void {
    this.config = config
  }

  restartIce(): void {
    this.iceRestarts += 1
    this.markNegotiationNeeded()
  }

  async getStats(): Promise<Map<string, unknown>> {
    await tick()
    const remoteFingerprint = this.certificateSeen ?? this.partner?.fingerprint
    if (!remoteFingerprint) return new Map()
    const entries: { id: string; [field: string]: unknown }[] = [
      {
        id: 'T01',
        type: 'transport',
        localCertificateId: 'CFlocal',
        remoteCertificateId: 'CFremote',
        selectedCandidatePairId: 'CP01',
        tlsVersion: 'FEFD',
        dtlsCipher: 'TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256',
        srtpCipher: 'AES_CM_128_HMAC_SHA1_80',
        dtlsRole: 'client',
      },
      { id: 'CFlocal', type: 'certificate', fingerprintAlgorithm: 'sha-256', fingerprint: this.fingerprint },
      { id: 'CFremote', type: 'certificate', fingerprintAlgorithm: 'sha-256', fingerprint: remoteFingerprint },
      ...this.routeStats(),
      ...this.pairedChannels.map((channel, index) => ({ id: `D${index}`, type: 'data-channel', label: channel.label, state: channel.readyState })),
      ...this.senders
        .filter((sender) => sender.track)
        .map((sender, index) => ({ id: `OT${index}`, type: 'outbound-rtp', kind: sender.track?.kind, active: true })),
      ...[...this.remoteStreams.values()]
        .flatMap((stream) => stream.getTracks())
        .map((track, index) => ({ id: `IT${index}`, type: 'inbound-rtp', kind: track.kind, audioLevel: track.kind === 'audio' ? this.incomingAudioLevel : undefined })),
    ]
    return new Map(entries.map((entry) => [entry.id, entry]))
  }

  private routeStats(): { id: string; [field: string]: unknown }[] {
    const candidateType = this.config.iceTransportPolicy === 'relay' ? 'relay' : 'host'
    return [
      { id: 'CP01', type: 'candidate-pair', localCandidateId: 'L01', remoteCandidateId: 'R01', state: 'succeeded', nominated: true },
      { id: 'L01', type: 'local-candidate', candidateType, protocol: 'udp' },
      { id: 'R01', type: 'remote-candidate', candidateType, protocol: 'udp' },
    ]
  }

  close(): void {
    if (this.connectionState === 'closed') return
    this.connectionState = 'closed'
    this.signalingState = 'closed'
    this.pairedChannels.forEach((channel) => channel.close())
    const partner = this.partner
    if (partner && partner.connectionState === 'connected') {
      partner.connectionState = 'disconnected'
      queueMicrotask(() => partner.onconnectionstatechange?.())
    }
  }

  fail(): void {
    this.connectionState = 'failed'
    this.onconnectionstatechange?.()
  }

  recover(): void {
    this.connectionState = 'connected'
    this.onconnectionstatechange?.()
  }

  private rollback(): void {
    this.signalingState = 'stable'
    this.localDescription = this.stableLocalDescription
    this.negotiationNeeded = true
  }

  private settle(): void {
    this.stableLocalDescription = this.localDescription
    this.network.tryToConnect(this)
    if (this.negotiationNeeded) this.queueNegotiation()
  }

  pairWith(partner: FakePeerConnection): void {
    this.partner = partner
    if (this.connectionState === 'new') {
      this.connectionState = 'connected'
      queueMicrotask(() => this.onconnectionstatechange?.())
    }
  }

  isReadyFor(partnerFingerprint: string): boolean {
    return (
      this.hasAWayOut() &&
      this.signalingState === 'stable' &&
      this.localDescription !== null &&
      fingerprintIn(this.remoteDescription?.sdp ?? '') === partnerFingerprint
    )
  }

  private hasAWayOut(): boolean {
    return this.config.iceTransportPolicy !== 'relay' || (this.config.iceServers ?? []).some(isRelay)
  }

  openAgreedChannelsWith(partner: FakePeerConnection): void {
    for (const channel of [...this.agreedChannels]) {
      const counterpart = partner.agreedChannels.find((candidate) => candidate.options.id === channel.options.id)
      if (!counterpart) continue
      this.agreedChannels.splice(this.agreedChannels.indexOf(channel), 1)
      partner.agreedChannels.splice(partner.agreedChannels.indexOf(counterpart), 1)
      channel.partner = counterpart
      counterpart.partner = channel
      this.pairedChannels.push(channel)
      partner.pairedChannels.push(counterpart)
      channel.readyState = 'open'
      counterpart.readyState = 'open'
      queueMicrotask(() => {
        channel.onopen?.()
        counterpart.onopen?.()
      })
    }
  }

  openChannelsWith(partner: FakePeerConnection): void {
    for (const channel of this.unpairedChannels.splice(0)) {
      const counterpart = new FakeDataChannel(channel.label, channel.options)
      channel.partner = counterpart
      counterpart.partner = channel
      this.pairedChannels.push(channel)
      partner.pairedChannels.push(counterpart)
      counterpart.readyState = 'open'
      channel.readyState = 'open'
      queueMicrotask(() => {
        partner.ondatachannel?.({ channel: counterpart })
        counterpart.onopen?.()
        channel.onopen?.()
      })
    }
  }

  private markNegotiationNeeded(): void {
    this.negotiationNeeded = true
    if (this.signalingState === 'stable') this.queueNegotiation()
  }

  private queueNegotiation(): void {
    if (this.negotiationQueued) return
    this.negotiationQueued = true
    queueMicrotask(() => {
      this.negotiationQueued = false
      if (this.negotiationNeeded && this.signalingState === 'stable') this.onnegotiationneeded?.()
    })
  }

  private describe(): string {
    const trackLines = this.senders
      .filter((sender) => sender.track)
      .map((sender) => `a=x-track:${sender.track?.id} ${sender.track?.kind} ${sender.streamId}`)
    return ['v=0', `a=fingerprint:sha-256 ${this.fingerprint}`, ...trackLines, ''].join('\r\n')
  }

  private announceRemoteTracks(sdp: string): void {
    for (const [, id, kind, streamId] of sdp.matchAll(/^a=x-track:(\S+) (audio|video) (\S+)$/gm)) {
      if (!id || !streamId || this.announcedTracks.has(id)) continue
      this.announcedTracks.add(id)
      const stream = this.remoteStreams.get(streamId) ?? new FakeMediaStream(streamId)
      this.remoteStreams.set(streamId, stream)
      const track = fakeTrack(id, kind as 'audio' | 'video')
      stream.addTrack(track)
      this.ontrack?.({ track, streams: [stream] })
    }
  }
}

export class FakeRtcNetwork {
  readonly connections: FakePeerConnection[] = []

  readonly createConnection = (config: RTCConfiguration): RTCPeerConnection => {
    const fingerprint = `FA:KE:${String(this.connections.length).padStart(2, '0')}`
    const connection = new FakePeerConnection(this, fingerprint, config)
    this.connections.push(connection)
    return connection as unknown as RTCPeerConnection
  }

  tryToConnect(connection: FakePeerConnection): void {
    const partnerFingerprint = fingerprintIn(connection.remoteDescription?.sdp ?? '')
    const partner = this.connections.find((candidate) => `sha-256 ${candidate.fingerprint}` === partnerFingerprint)
    if (!partner || !connection.isReadyFor(partnerFingerprint ?? '')) return
    if (!partner.isReadyFor(`sha-256 ${connection.fingerprint}`)) return
    connection.pairWith(partner)
    partner.pairWith(connection)
    connection.openChannelsWith(partner)
    partner.openChannelsWith(connection)
    connection.openAgreedChannelsWith(partner)
  }
}

function isRelay(server: RTCIceServer): boolean {
  return [server.urls].flat().some((url) => /^turns?:/i.test(url))
}

export function facingAskedFor(constraints: MediaStreamConstraints): string | undefined {
  if (typeof constraints.video !== 'object') return undefined
  const facingMode = constraints.video.facingMode
  return typeof facingMode === 'object' && !Array.isArray(facingMode) ? (facingMode.exact as string | undefined) : undefined
}

export function fakeCameraStream(id: string, constraints: MediaStreamConstraints, facingWhenNotAsked: string | undefined): FakeMediaStream {
  const kinds = [...(constraints.audio ? (['audio'] as const) : []), ...(constraints.video ? (['video'] as const) : [])]
  return new FakeMediaStream(id, kinds, facingAskedFor(constraints) ?? facingWhenNotAsked)
}

export function asMediaStream(stream: FakeMediaStream): MediaStream {
  return stream as unknown as MediaStream
}
