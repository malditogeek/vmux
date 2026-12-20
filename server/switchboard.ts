import type { ClientMessage, ServerMessage } from '../shared/messages.ts'
import type { PersonId } from '../shared/personId.ts'
import type { IceServerSource } from './iceServers.ts'
import { Presence, type Delivery } from './presence.ts'

export type Line<C> = {
  send(connection: C, message: ServerMessage): void
  close(connection: C): void
}

export type SwitchboardOptions<C> = {
  iceServers: IceServerSource
  line: Line<C>
  log?: (line: string) => void
}

export class Switchboard<C extends object> {
  private readonly presence: Presence<C>
  private readonly greeted = new WeakSet<C>()
  private readonly turns = new WeakMap<C, Promise<void>>()
  private readonly iceServers: IceServerSource
  private readonly line: Line<C>

  constructor(options: SwitchboardOptions<C>) {
    const log = options.log ?? console.log
    this.iceServers = options.iceServers
    this.line = options.line
    this.presence = new Presence<C>({ onConversationStarted: () => log('conversation started') })
  }

  receive(connection: C, message: ClientMessage): Promise<void> {
    const turn = (this.turns.get(connection) ?? Promise.resolve()).then(() => this.handle(connection, message))
    this.turns.set(
      connection,
      turn.catch(() => {}),
    )
    return turn
  }

  disconnect(connection: C): void {
    this.deliver(this.presence.disconnect(connection))
  }

  hasGreeted(connection: C): boolean {
    return this.greeted.has(connection)
  }

  private async handle(connection: C, message: ClientMessage): Promise<void> {
    switch (message.type) {
      case 'hello':
        return this.greet(connection, message.secret)
      case 'enter':
        return this.deliver(this.presence.enter(connection, message.room))
      case 'leave':
        return this.deliver(this.presence.leave(connection))
      case 'signal':
        return this.deliver(this.presence.signal(connection, message.to, message.payload))
    }
  }

  private async greet(connection: C, secret: string): Promise<void> {
    if (this.greeted.has(connection)) return
    this.deliver(this.presence.hello(connection, secret))
    const you = this.presence.personOf(connection)
    if (you === undefined) return
    this.greeted.add(connection)
    await this.welcome(connection, you)
  }

  private async welcome(connection: C, you: PersonId): Promise<void> {
    this.line.send(connection, { type: 'welcome', you, iceServers: await this.iceServers() })
  }

  private deliver(deliveries: Delivery<C>[]): void {
    for (const delivery of deliveries) {
      if ('close' in delivery) this.line.close(delivery.close)
      else this.line.send(delivery.to, delivery.message)
    }
  }
}
