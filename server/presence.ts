import { createHash, randomBytes } from 'node:crypto'
import type { ServerMessage, SignalPayload } from '../shared/messages.ts'
import { createPersonId, type PersonId } from '../shared/personId.ts'
import { ROOM_CAPACITY } from '../shared/roomName.ts'

export type Delivery<C> = { to: C; message: ServerMessage } | { close: C }

export type PresenceObserver = { onConversationStarted?(): void }

type OnlinePerson<C> = {
  id: PersonId
  secretHash: string
  connection: C
  room: string | null
}

export class Presence<C> {
  private readonly people = new Map<PersonId, OnlinePerson<C>>()
  private readonly personByConnection = new Map<C, PersonId>()
  private readonly observer: PresenceObserver
  private readonly drawId: () => PersonId

  constructor(observer: PresenceObserver = {}, drawId: () => PersonId = () => createPersonId(randomBytes)) {
    this.observer = observer
    this.drawId = drawId
  }

  hello(connection: C, secret: string): Delivery<C>[] {
    if (this.personByConnection.has(connection)) return []
    const secretHash = hashSecret(secret)
    const olderTab = [...this.people.values()].find((person) => person.secretHash === secretHash)
    const deliveries = olderTab ? this.replace(olderTab) : []
    const id = this.unusedId()
    this.people.set(id, { id, secretHash, connection, room: null })
    this.personByConnection.set(connection, id)
    return deliveries
  }

  enter(connection: C, room: string): Delivery<C>[] {
    const person = this.personAt(connection)
    if (!person) return []
    if (this.isRoomFullFor(person, room)) return [{ to: connection, message: { type: 'roomFull' } }]
    const before = this.companionsOf(person)
    person.room = room
    const after = this.companionsOf(person)
    const joined = after.filter((companion) => !before.includes(companion))
    if (joined.length > 0 && this.isNewConversation(person, after)) this.observer.onConversationStarted?.()
    return [
      ...before.filter((companion) => !after.includes(companion)).flatMap((companion) => partWays(person, companion)),
      ...joined.flatMap((companion) => welcomeInto(person, companion)),
    ]
  }

  leave(connection: C): Delivery<C>[] {
    const person = this.personAt(connection)
    if (!person) return []
    const companions = this.companionsOf(person)
    person.room = null
    return companions.flatMap((companion) => partWays(person, companion))
  }

  signal(connection: C, to: PersonId, payload: SignalPayload): Delivery<C>[] {
    const sender = this.personAt(connection)
    const recipient = this.people.get(to)
    if (!sender || !recipient || !areTogether(sender, recipient)) return []
    return [{ to: recipient.connection, message: { type: 'signal', from: sender.id, payload } }]
  }

  disconnect(connection: C): Delivery<C>[] {
    const person = this.personAt(connection)
    this.personByConnection.delete(connection)
    if (!person) return []
    this.people.delete(person.id)
    return this.tellCompanionsAbout(person)
  }

  personOf(connection: C): PersonId | undefined {
    return this.personAt(connection)?.id
  }

  private unusedId(): PersonId {
    for (;;) {
      const id = this.drawId()
      if (!this.people.has(id)) return id
    }
  }

  private replace(previous: OnlinePerson<C>): Delivery<C>[] {
    this.personByConnection.delete(previous.connection)
    this.people.delete(previous.id)
    return [
      ...this.tellCompanionsAbout(previous),
      { to: previous.connection, message: { type: 'replaced' } },
      { close: previous.connection },
    ]
  }

  private tellCompanionsAbout(departed: OnlinePerson<C>): Delivery<C>[] {
    return this.companionsOf(departed).map((companion) => leftMessage(companion, departed))
  }

  private personAt(connection: C): OnlinePerson<C> | undefined {
    const id = this.personByConnection.get(connection)
    const person = id === undefined ? undefined : this.people.get(id)
    return person?.connection === connection ? person : undefined
  }

  private companionsOf(person: OnlinePerson<C>): OnlinePerson<C>[] {
    return [...this.people.values()].filter((other) => other.id !== person.id && areTogether(person, other))
  }

  private isNewConversation(arrival: OnlinePerson<C>, companions: OnlinePerson<C>[]): boolean {
    return companions.every((companion) => this.companionsOf(companion).every((other) => other === arrival))
  }

  private isRoomFullFor(person: OnlinePerson<C>, roomName: string): boolean {
    const others = [...this.people.values()].filter((other) => other.id !== person.id && other.room === roomName)
    return others.length >= ROOM_CAPACITY
  }
}

function areTogether<C>(a: OnlinePerson<C>, b: OnlinePerson<C>): boolean {
  return a.room !== null && a.room === b.room
}

function welcomeInto<C>(arrival: OnlinePerson<C>, alreadyThere: OnlinePerson<C>): Delivery<C>[] {
  return [presentMessage(arrival, alreadyThere, false), presentMessage(alreadyThere, arrival, true)]
}

function partWays<C>(a: OnlinePerson<C>, b: OnlinePerson<C>): Delivery<C>[] {
  return [leftMessage(a, b), leftMessage(b, a)]
}

function presentMessage<C>(to: OnlinePerson<C>, peer: OnlinePerson<C>, justArrived: boolean): Delivery<C> {
  return { to: to.connection, message: { type: 'peerPresent', peerId: peer.id, justArrived } }
}

function leftMessage<C>(to: OnlinePerson<C>, departed: OnlinePerson<C>): Delivery<C> {
  return { to: to.connection, message: { type: 'peerLeft', peerId: departed.id } }
}

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex')
}
