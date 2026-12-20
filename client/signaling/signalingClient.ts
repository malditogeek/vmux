import { parseServerMessage, type ClientMessage, type IceServer, type ServerMessage, type SignalPayload } from '../../shared/messages.ts'
import type { PersonId } from '../../shared/personId.ts'
import type { Identity } from '../identity/identity.ts'

export type SocketLike = {
  readyState: number
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
}

export type Schedule = (task: () => void, delayMs: number) => void

const OPEN = 1
const FIRST_RETRY_MS = 500
const LONGEST_RETRY_MS = 8000

export class SignalingClient {
  iceServers: IceServer[] = []
  personId: PersonId | null = null
  private socket: SocketLike | null = null
  private room: string | null = null
  private failedAttempts = 0
  private stopped = false
  private readonly messageListeners = new Set<(message: ServerMessage) => void>()
  private readonly disconnectListeners = new Set<() => void>()
  private readonly identity: Identity
  private readonly openSocket: () => SocketLike
  private readonly schedule: Schedule

  constructor(identity: Identity, openSocket: () => SocketLike, schedule: Schedule) {
    this.identity = identity
    this.openSocket = openSocket
    this.schedule = schedule
  }

  connect(): void {
    const socket = this.openSocket()
    this.socket = socket
    socket.onopen = () => this.greet()
    socket.onmessage = (event) => this.receive(event.data)
    socket.onclose = () => this.reconnect()
  }

  enter(room: string): void {
    this.room = room
    this.send({ type: 'enter', room })
  }

  leave(): void {
    this.room = null
    this.send({ type: 'leave' })
  }

  signal(to: PersonId, payload: SignalPayload): void {
    this.send({ type: 'signal', to, payload })
  }

  onMessage(listener: (message: ServerMessage) => void): () => void {
    this.messageListeners.add(listener)
    return () => this.messageListeners.delete(listener)
  }

  onDisconnect(listener: () => void): () => void {
    this.disconnectListeners.add(listener)
    return () => this.disconnectListeners.delete(listener)
  }

  close(): void {
    this.stopped = true
    this.socket?.close()
  }

  private greet(): void {
    this.failedAttempts = 0
    this.send({ type: 'hello', secret: this.identity.secret })
    if (this.room) this.send({ type: 'enter', room: this.room })
  }

  private receive(data: unknown): void {
    const message = typeof data === 'string' ? parseServerMessage(data) : null
    if (!message) return
    if (message.type === 'welcome') this.beWelcomed(message.you, message.iceServers)
    if (message.type === 'replaced') this.stopped = true
    this.messageListeners.forEach((listener) => listener(message))
  }

  private beWelcomed(personId: PersonId, iceServers: IceServer[]): void {
    this.personId = personId
    this.iceServers = iceServers
  }

  private reconnect(): void {
    this.personId = null
    this.disconnectListeners.forEach((listener) => listener())
    if (this.stopped) return
    const delay = Math.min(FIRST_RETRY_MS * 2 ** this.failedAttempts, LONGEST_RETRY_MS)
    this.failedAttempts += 1
    this.schedule(() => this.connect(), delay)
  }

  private send(message: ClientMessage): void {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(message))
  }
}
