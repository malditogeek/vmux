import { randomBytes } from 'node:crypto'
import { MessageBudget } from '../shared/messageBudget.ts'
import { parseClientMessage, type ServerMessage } from '../shared/messages.ts'
import type { PostAnswer, PostRequest } from '../shared/postSignaling.ts'
import { Admission, type AdmissionLimits } from './admission.ts'
import type { IceServerSource } from './iceServers.ts'
import { Switchboard } from './switchboard.ts'

const MAILBOX_KEY_BYTES = 16
const GONE: PostAnswer = { outcome: 'gone' }
const DONE: PostAnswer = { outcome: 'done' }

export type PostOfficeLimits = AdmissionLimits & { messagesPerSecond: number; unreadBytes: number; holdMs: number; absenceMs: number }

export type Schedule = (task: () => void, delayMs: number) => () => void

export type PostOfficeOptions = {
  iceServers: IceServerSource
  log?: (line: string) => void
  limits?: PostOfficeLimits
  now?: () => number
  schedule?: Schedule
}

export const DEFAULT_POST_LIMITS: PostOfficeLimits = {
  connections: 200,
  connectionsPerAddress: 12,
  messagesPerSecond: 300,
  unreadBytes: 256 * 1024,
  holdMs: 25_000,
  absenceMs: 15_000,
}

type Mailbox = {
  key: string
  address: string
  budget: MessageBudget
  unread: string[]
  unreadBytes: number
  answerCollector: ((answer: PostAnswer) => void) | null
  stopTimer: () => void
  retired: boolean
}

const scheduleWithTimer: Schedule = (task, delayMs) => {
  const timer = setTimeout(task, delayMs)
  return () => clearTimeout(timer)
}

export class PostOffice {
  private readonly mailboxes = new Map<string, Mailbox>()
  private readonly limits: PostOfficeLimits
  private readonly now: () => number
  private readonly schedule: Schedule
  private readonly admission: Admission
  private readonly switchboard: Switchboard<Mailbox>

  constructor(options: PostOfficeOptions) {
    this.limits = options.limits ?? DEFAULT_POST_LIMITS
    this.now = options.now ?? Date.now
    this.schedule = options.schedule ?? scheduleWithTimer
    this.admission = new Admission(this.limits)
    this.switchboard = new Switchboard<Mailbox>({
      iceServers: options.iceServers,
      ...(options.log && { log: options.log }),
      line: { send: (mailbox, message) => this.leave(mailbox, message), close: (mailbox) => this.retire(mailbox) },
    })
  }

  async answer(request: PostRequest, address: string): Promise<PostAnswer> {
    switch (request.type) {
      case 'open':
        return this.open(address)
      case 'send':
        return this.send(request.mailbox, request.frames)
      case 'collect':
        return this.collect(request.mailbox)
      case 'close':
        return this.close(request.mailbox)
    }
  }

  private open(address: string): PostAnswer {
    const outcome = this.admission.admit(address)
    if (outcome !== 'admitted') return { outcome }
    const mailbox: Mailbox = {
      key: randomBytes(MAILBOX_KEY_BYTES).toString('hex'),
      address,
      budget: new MessageBudget(this.limits.messagesPerSecond, this.now),
      unread: [],
      unreadBytes: 0,
      answerCollector: null,
      stopTimer: () => {},
      retired: false,
    }
    this.mailboxes.set(mailbox.key, mailbox)
    this.expectACollectionSoon(mailbox)
    return { outcome: 'opened', mailbox: mailbox.key }
  }

  private async send(key: string, frames: string[]): Promise<PostAnswer> {
    const mailbox = this.mailboxes.get(key)
    if (!mailbox || mailbox.retired) return GONE
    try {
      await Promise.all(frames.map((frame) => this.receive(mailbox, frame)))
    } catch {
      this.forget(mailbox)
    }
    return this.mailboxes.has(key) ? DONE : GONE
  }

  private async receive(mailbox: Mailbox, frame: string): Promise<void> {
    if (!mailbox.budget.spend()) throw new Error('over budget')
    const message = parseClientMessage(frame)
    if (message) await this.switchboard.receive(mailbox, message)
  }

  private collect(key: string): PostAnswer | Promise<PostAnswer> {
    const mailbox = this.mailboxes.get(key)
    if (!mailbox) return GONE
    mailbox.answerCollector?.({ outcome: 'collected', frames: [] })
    mailbox.answerCollector = null
    if (mailbox.unread.length > 0) return this.handOver(mailbox)
    return this.hold(mailbox)
  }

  private close(key: string): PostAnswer {
    const mailbox = this.mailboxes.get(key)
    if (mailbox) this.forget(mailbox)
    return DONE
  }

  private hold(mailbox: Mailbox): Promise<PostAnswer> {
    mailbox.stopTimer()
    return new Promise((answer) => {
      mailbox.answerCollector = answer
      mailbox.stopTimer = this.schedule(() => this.answerWhoeverIsCollecting(mailbox), this.limits.holdMs)
    })
  }

  private leave(mailbox: Mailbox, message: ServerMessage): void {
    if (!this.mailboxes.has(mailbox.key)) return
    const frame = JSON.stringify(message)
    mailbox.unread.push(frame)
    mailbox.unreadBytes += frame.length
    if (mailbox.unreadBytes > this.limits.unreadBytes) this.forget(mailbox)
    else this.answerWhoeverIsCollecting(mailbox)
  }

  private retire(mailbox: Mailbox): void {
    mailbox.retired = true
    if (mailbox.unread.length === 0) this.forget(mailbox)
  }

  private answerWhoeverIsCollecting(mailbox: Mailbox): void {
    const answer = mailbox.answerCollector
    if (!answer) return
    mailbox.answerCollector = null
    answer(this.handOver(mailbox))
  }

  private handOver(mailbox: Mailbox): PostAnswer {
    const frames = mailbox.unread.splice(0)
    mailbox.unreadBytes = 0
    if (mailbox.retired) this.forget(mailbox)
    else this.expectACollectionSoon(mailbox)
    return { outcome: 'collected', frames }
  }

  private expectACollectionSoon(mailbox: Mailbox): void {
    mailbox.stopTimer()
    mailbox.stopTimer = this.schedule(() => this.forget(mailbox), this.limits.absenceMs)
  }

  private forget(mailbox: Mailbox): void {
    if (!this.mailboxes.delete(mailbox.key)) return
    mailbox.stopTimer()
    this.admission.release(mailbox.address)
    mailbox.answerCollector?.(GONE)
    mailbox.answerCollector = null
    this.switchboard.disconnect(mailbox)
  }
}
