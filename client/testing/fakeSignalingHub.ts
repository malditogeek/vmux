import type { ClientMessage, IceServer, ServerMessage } from '../../shared/messages.ts'
import type { PersonId } from '../../shared/personId.ts'
import type { Identity } from '../identity/identity.ts'
import { SignalingClient } from '../signaling/signalingClient.ts'
import { FakeScheduler, FakeSocket } from './fakeSocket.ts'

type Member = { id: PersonId; socket: FakeSocket }

const NOT_CONNECTED = 'not connected'

export class FakeSignalingHub {
  private readonly members = new Map<string, Member>()
  private idsHandedOut = 0
  private readonly opened: string[] = []
  readonly scheduler = new FakeScheduler()
  iceServers: IceServer[] = []

  join(identity: Identity): SignalingClient {
    return new SignalingClient(identity, () => this.openSocketFor(identity), this.scheduler.schedule)
  }

  isConnected(identity: Identity): boolean {
    return this.members.has(identity.secret)
  }

  socketsOpenedFor(identity: Identity): number {
    return this.opened.filter((secret) => secret === identity.secret).length
  }

  idOf(identity: Identity): PersonId {
    return this.members.get(identity.secret)?.id ?? NOT_CONNECTED
  }

  introduce(alreadyThere: Identity, arrival: Identity): void {
    this.send(alreadyThere, { type: 'peerPresent', peerId: this.idOf(arrival), justArrived: true })
    this.send(arrival, { type: 'peerPresent', peerId: this.idOf(alreadyThere), justArrived: false })
  }

  separate(a: Identity, b: Identity): void {
    this.send(a, { type: 'peerLeft', peerId: this.idOf(b) })
    this.send(b, { type: 'peerLeft', peerId: this.idOf(a) })
  }

  send(to: Identity, message: ServerMessage): void {
    this.members.get(to.secret)?.socket.receive(message)
  }

  sentBy(identity: Identity): ClientMessage[] {
    return this.members.get(identity.secret)?.socket.sent ?? []
  }

  roomOf(identity: Identity): string | null {
    const latest = this.sentBy(identity)
      .filter((message) => message.type === 'enter' || message.type === 'leave')
      .at(-1)
    return latest?.type === 'enter' ? latest.room : null
  }

  drop(identity: Identity): void {
    this.members.get(identity.secret)?.socket.drop()
  }

  private openSocketFor(identity: Identity): FakeSocket {
    const socket = new FakeSocket()
    const id = this.nextId()
    this.opened.push(identity.secret)
    socket.onSent = (message) => {
      if (message.type !== 'signal') return
      const recipient = [...this.members.values()].find((member) => member.id === message.to)
      queueMicrotask(() => recipient?.socket.receive({ type: 'signal', from: id, payload: message.payload }))
    }
    this.members.set(identity.secret, { id, socket })
    queueMicrotask(() => {
      socket.open()
      socket.receive({ type: 'welcome', you: id, iceServers: this.iceServers })
    })
    return socket
  }

  private nextId(): PersonId {
    this.idsHandedOut += 1
    return String(this.idsHandedOut).padStart(10, '0')
  }
}
