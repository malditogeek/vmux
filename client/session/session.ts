import { computed, effect, signal } from '@preact/signals'
import type { IceServer, ServerMessage } from '../../shared/messages.ts'
import type { RoomMessage, Showing } from '../../shared/peerMessages.ts'
import type { PersonId } from '../../shared/personId.ts'
import { readPersonName } from '../../shared/personName.ts'
import type { Identity } from '../identity/identity.ts'
import {
  applyVideoQuality,
  facingOf,
  isNoCameraFacing,
  oppositeFacing,
  requestCameraFacing,
  requestMedia,
  requestScreen,
  stopMedia,
  type CameraFacing,
  type CountCameras,
  type GetDisplayMedia,
  type GetUserMedia,
  type OpenedCamera,
} from '../rtc/media.ts'
import { PeerLink, type RtcFactory } from '../rtc/peerLink.ts'
import { CROWD_VIDEO_QUALITY, DEFAULT_VIDEO_QUALITY, isCrowd, type VideoQuality } from '../rtc/videoQuality.ts'
import type { SignalingClient } from '../signaling/signalingClient.ts'
import { MessageBudget } from '../../shared/messageBudget.ts'
import { createPerson, learnWhatTheyShow, NAME_NOT_KNOWN_YET, receiveStream, type ChatLine, type Person } from './person.ts'

export type SessionStatus = 'connecting' | 'reconnecting' | 'online' | 'roomFull' | 'replaced'

export type SessionOptions = {
  identity: Identity
  signaling: SignalingClient
  createConnection: RtcFactory
  getUserMedia: GetUserMedia
  getDisplayMedia?: GetDisplayMedia | undefined
  countCameras?: CountCameras | undefined
  videoCodecs?: RTCRtpCodec[] | undefined
  relayOnly: boolean
  hideAddress?: boolean | undefined
  videoQuality?: VideoQuality | undefined
  schedule: (task: () => void, delayMs: number) => void
  now: () => number
}

const CHAT_LINES_KEPT = 500
const CHAT_LINES_PER_SECOND = 5
const ARRIVAL_POINTED_OUT_MS = 6000
const RELAY_URL = /^turns?:/i
const MYSELF = 1

export class Session {
  readonly identity: Identity
  readonly name
  readonly videoQuality
  readonly people = signal<Person[]>([])
  readonly crowded = computed(() => isCrowd(this.people.value.length + MYSELF))
  readonly videoQualityInUse = computed<VideoQuality>(() => (this.crowded.value ? CROWD_VIDEO_QUALITY : this.videoQuality.value))
  readonly roomChat = signal<ChatLine[]>([])
  readonly chatLinesSoFar = signal(0)
  readonly latestArrival = signal<Person | null>(null)
  readonly localStream = signal<MediaStream | null>(null)
  readonly screen = signal<MediaStream | null>(null)
  readonly canShareScreen: boolean
  readonly status = signal<SessionStatus>('connecting')
  readonly micOn = signal(true)
  readonly cameraOn = signal(true)
  readonly cameraFacing = signal<CameraFacing | null>(null)
  readonly canSwitchCamera = signal(false)
  readonly showing = computed<Showing>(() => ({
    camera: this.localStream.value !== null && this.cameraOn.value,
    screen: this.screen.value?.id ?? null,
  }))
  readonly mediaBlocked = signal(false)
  readonly canHideAddress = signal(false)
  readonly hidesAddress
  readonly cannotHideAddress = computed(() => this.status.value === 'online' && this.hidesAddress.value && !this.canHideAddress.value)
  private readonly links = new Map<PersonId, PeerLink>()
  private readonly options: SessionOptions
  private mediaWanted = false
  private mediaOnItsWay: Promise<MediaStream | null> | null = null
  private switchingCamera = false
  private screenWanted = false
  private pickingScreen = false
  private readonly stopTellingWhatIShow: () => void
  private readonly stopFollowingTheCrowd: () => void

  constructor(options: SessionOptions) {
    this.options = options
    this.identity = options.identity
    this.name = signal(options.identity.name)
    this.videoQuality = signal(options.videoQuality ?? DEFAULT_VIDEO_QUALITY)
    this.hidesAddress = signal(options.hideAddress ?? false)
    this.canShareScreen = options.getDisplayMedia !== undefined
    this.stopTellingWhatIShow = effect(() => this.tellEveryone({ type: 'showing', ...this.showing.value }))
    this.stopFollowingTheCrowd = this.crowded.subscribe(() => this.sendVideoAtQualityInUse())
    options.signaling.onMessage((message) => this.receive(message))
    options.signaling.onDisconnect(() => this.signalingLost())
    options.signaling.connect()
  }

  join(roomName: string): void {
    this.recoverFromFullRoom()
    this.forgetChat()
    this.options.signaling.enter(roomName)
  }

  leave(): void {
    this.recoverFromFullRoom()
    this.options.signaling.leave()
    this.forgetEveryone()
    this.forgetChat()
    this.mediaBlocked.value = false
    this.stopWantingMedia()
  }

  async startMedia(): Promise<void> {
    this.mediaWanted = true
    this.mediaBlocked.value = false
    const stream = await this.acquireMedia()
    if (!this.mediaWanted) return this.releaseMedia()
    if (!stream) {
      this.mediaBlocked.value = true
      return
    }
    this.links.forEach((link) => link.setLocalMedia(stream))
  }

  async switchCamera(): Promise<void> {
    const stream = this.localStream.value
    const facing = this.cameraFacing.value
    if (!stream || !facing || !this.canSwitchCamera.value || this.switchingCamera) return
    this.switchingCamera = true
    try {
      stream.getVideoTracks().forEach((track) => track.stop())
      const camera = (await this.openCamera(oppositeFacing(facing))) ?? (await this.openCamera(facing))
      if (camera && this.localStream.value !== stream) return stopMedia(camera.stream)
      if (camera) this.useCamera(camera, stream)
      else this.loseCamera()
    } finally {
      this.switchingCamera = false
    }
  }

  async shareScreen(): Promise<void> {
    const getDisplayMedia = this.options.getDisplayMedia
    if (!getDisplayMedia || this.pickingScreen || this.screen.value) return
    this.screenWanted = true
    const screen = await this.pickScreen(getDisplayMedia)
    if (!screen) return
    if (!this.screenWanted) return stopMedia(screen)
    screen.getVideoTracks().forEach((track) => (track.onended = () => this.stopSharingScreen()))
    this.showScreen(screen)
  }

  stopSharingScreen(): void {
    this.screenWanted = false
    stopMedia(this.screen.value)
    this.showScreen(null)
  }

  rename(name: string): void {
    const newName = readPersonName(name)
    if (!newName) return
    this.name.value = newName
    this.tellEveryone({ type: 'name', name: newName })
  }

  setVideoQuality(quality: VideoQuality): void {
    this.videoQuality.value = quality
    this.sendVideoAtQualityInUse()
  }

  setHideAddress(hide: boolean): void {
    this.hidesAddress.value = hide
    this.links.forEach((link) => link.setRelayOnly(this.relaysEverything()))
  }

  broadcastChat(text: string): void {
    this.tellEveryone({ type: 'chat', text })
    this.appendChatLine({ mine: true, author: this.name.value, text })
  }

  toggleMic(): void {
    this.micOn.value = !this.micOn.value
    this.localStream.value?.getAudioTracks().forEach((track) => (track.enabled = this.micOn.value))
  }

  toggleCamera(): void {
    this.cameraOn.value = !this.cameraOn.value
    this.localStream.value?.getVideoTracks().forEach((track) => (track.enabled = this.cameraOn.value))
  }

  dispose(): void {
    this.stopTellingWhatIShow()
    this.stopFollowingTheCrowd()
    this.options.signaling.close()
    this.forgetEveryone()
    this.stopWantingMedia()
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'welcome':
        this.canHideAddress.value = message.iceServers.some(isRelay)
        this.status.value = 'online'
        return
      case 'peerPresent':
        return this.addPerson(message.peerId, message.justArrived)
      case 'peerLeft':
        return this.removePerson(message.peerId)
      case 'signal':
        void this.links.get(message.from)?.receiveSignal(message.payload)
        return
      case 'roomFull':
        this.status.value = 'roomFull'
        this.stopWantingMedia()
        return
      case 'replaced':
        this.status.value = 'replaced'
        this.forgetEveryone()
        this.stopWantingMedia()
        return
    }
  }

  private addPerson(personId: PersonId, justArrived: boolean): void {
    const myId = this.options.signaling.personId
    if (myId === null) return
    this.removePerson(personId)
    const person = createPerson(personId)
    const link = new PeerLink({
      polite: myId < personId,
      createConnection: this.options.createConnection,
      iceServers: this.options.signaling.iceServers,
      relayOnly: this.relaysEverything(),
      videoCodecs: this.options.videoCodecs ?? [],
      sendSignal: (payload) => this.options.signaling.signal(personId, payload),
    })
    link.on('open', () => {
      person.connected.value = true
      link.send({ type: 'name', name: this.name.value })
      link.send({ type: 'showing', ...this.showing.value })
    })
    const chatBudget = new MessageBudget(CHAT_LINES_PER_SECOND, this.options.now)
    link.on('message', (message) => this.receivePeerMessage(person, message, chatBudget))
    link.on('remoteStream', (stream) => receiveStream(person, stream))
    link.on('safetyCode', (code) => (person.safetyCheck.value = { outcome: 'agreed', code }))
    link.on('safetyCheckFailed', () => (person.safetyCheck.value = { outcome: 'failed' }))
    link.on('reachable', (reachable) => (person.reachable.value = reachable))
    link.on('closed', () => this.removePerson(personId))
    if (this.localStream.value) link.setLocalMedia(this.localStream.value)
    if (this.screen.value) link.setScreen(this.screen.value)
    this.links.set(personId, link)
    this.people.value = [...this.people.value, person]
    if (justArrived) this.pointOutArrival(person)
  }

  private pointOutArrival(person: Person): void {
    this.latestArrival.value = person
    this.options.schedule(() => {
      if (this.latestArrival.value === person) this.latestArrival.value = null
    }, ARRIVAL_POINTED_OUT_MS)
  }

  private sendVideoAtQualityInUse(): void {
    if (this.localStream.value) void applyVideoQuality(this.localStream.value, this.videoQualityInUse.value)
  }

  private relaysEverything(): boolean {
    return this.options.relayOnly || this.hidesAddress.value
  }

  private removePerson(personId: PersonId): void {
    const link = this.links.get(personId)
    this.links.delete(personId)
    link?.close()
    this.people.value = this.people.value.filter((person) => person.id !== personId)
    if (this.latestArrival.value?.id === personId) this.latestArrival.value = null
  }

  private receivePeerMessage(person: Person, message: RoomMessage, chatBudget: MessageBudget): void {
    switch (message.type) {
      case 'chat':
        if (chatBudget.spend()) this.appendChatLine({ mine: false, author: person.name.value ?? NAME_NOT_KNOWN_YET, text: message.text })
        return
      case 'name':
        person.name.value = message.name
        return
      case 'showing':
        learnWhatTheyShow(person, { camera: message.camera, screen: message.screen })
        return
    }
  }

  private tellEveryone(message: RoomMessage): void {
    this.links.forEach((link) => link.send(message))
  }

  private async pickScreen(getDisplayMedia: GetDisplayMedia): Promise<MediaStream | null> {
    this.pickingScreen = true
    try {
      return await requestScreen(getDisplayMedia)
    } catch {
      return null
    } finally {
      this.pickingScreen = false
    }
  }

  private showScreen(screen: MediaStream | null): void {
    this.screen.value = screen
    this.links.forEach((link) => link.setScreen(screen))
  }

  private appendChatLine(line: ChatLine): void {
    this.roomChat.value = [...this.roomChat.value, line].slice(-CHAT_LINES_KEPT)
    this.chatLinesSoFar.value += 1
  }

  private forgetChat(): void {
    this.roomChat.value = []
    this.chatLinesSoFar.value = 0
  }

  private acquireMedia(): Promise<MediaStream | null> {
    if (this.localStream.value) return Promise.resolve(this.localStream.value)
    this.mediaOnItsWay ??= this.turnOnMedia().finally(() => (this.mediaOnItsWay = null))
    return this.mediaOnItsWay
  }

  private async turnOnMedia(): Promise<MediaStream | null> {
    try {
      const stream = await requestMedia(this.options.getUserMedia, this.videoQualityInUse.value)
      this.localStream.value = stream
      this.micOn.value = true
      this.cameraOn.value = true
      await this.learnCamera(stream)
      return stream
    } catch {
      return null
    }
  }

  private stopWantingMedia(): void {
    this.mediaWanted = false
    this.releaseMedia()
    this.stopSharingScreen()
  }

  private async openCamera(facing: CameraFacing): Promise<OpenedCamera | null> {
    try {
      return { stream: await requestCameraFacing(this.options.getUserMedia, this.videoQualityInUse.value, facing), facing }
    } catch (error) {
      if (isNoCameraFacing(error)) this.canSwitchCamera.value = false
      return null
    }
  }

  private useCamera(camera: OpenedCamera, keepingMicrophoneOf: MediaStream): void {
    keepingMicrophoneOf.getAudioTracks().forEach((track) => camera.stream.addTrack(track))
    camera.stream.getVideoTracks().forEach((track) => (track.enabled = this.cameraOn.value))
    this.localStream.value = camera.stream
    this.cameraFacing.value = camera.facing
    this.links.forEach((link) => link.setLocalMedia(camera.stream))
  }

  private loseCamera(): void {
    this.cameraOn.value = false
    this.canSwitchCamera.value = false
  }

  private async learnCamera(stream: MediaStream): Promise<void> {
    this.cameraFacing.value = facingOf(stream)
    this.canSwitchCamera.value = this.cameraFacing.value !== null && (await this.anotherCameraIsThere())
  }

  private async anotherCameraIsThere(): Promise<boolean> {
    try {
      return ((await this.options.countCameras?.()) ?? 0) > 1
    } catch {
      return false
    }
  }

  private releaseMedia(): void {
    stopMedia(this.localStream.value)
    this.localStream.value = null
    this.cameraFacing.value = null
    this.canSwitchCamera.value = false
  }

  private recoverFromFullRoom(): void {
    if (this.status.value === 'roomFull') this.status.value = 'online'
  }

  private signalingLost(): void {
    if (this.status.value === 'replaced') return
    this.status.value = 'reconnecting'
    this.forgetEveryone()
  }

  private forgetEveryone(): void {
    this.people.value.forEach((person) => this.removePerson(person.id))
  }
}

function isRelay(server: IceServer): boolean {
  return server.urls.some((url) => RELAY_URL.test(url))
}
