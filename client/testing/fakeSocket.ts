import type { ClientMessage, ServerMessage } from '../../shared/messages.ts'
import type { SocketLike } from '../signaling/signalingClient.ts'

const CONNECTING = 0
const OPEN = 1
const CLOSED = 3

export class FakeSocket implements SocketLike {
  readyState = CONNECTING
  readonly sent: ClientMessage[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onSent: ((message: ClientMessage) => void) | null = null

  send(data: string): void {
    const message = JSON.parse(data) as ClientMessage
    this.sent.push(message)
    this.onSent?.(message)
  }

  close(): void {
    this.drop()
  }

  open(): void {
    this.readyState = OPEN
    this.onopen?.()
  }

  receive(message: ServerMessage): void {
    this.receiveRaw(JSON.stringify(message))
  }

  receiveRaw(data: string): void {
    this.onmessage?.({ data })
  }

  drop(): void {
    if (this.readyState === CLOSED) return
    this.readyState = CLOSED
    this.onclose?.()
  }
}

export class FakeScheduler {
  readonly delays: number[] = []
  private readonly pending: Array<() => void> = []

  readonly schedule = (task: () => void, delayMs: number): void => {
    this.delays.push(delayMs)
    this.pending.push(task)
  }

  runPending(): void {
    this.takePending().forEach((task) => task())
  }

  takePending(): Array<() => void> {
    return this.pending.splice(0)
  }
}
