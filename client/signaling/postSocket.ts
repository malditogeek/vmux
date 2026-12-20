import { parsePostReply, SIGNALING_PATH, type PostReply, type PostRequest } from '../../shared/postSignaling.ts'
import type { SocketLike } from './signalingClient.ts'

export type Post = (request: PostRequest) => Promise<PostReply | null>

const CONNECTING = 0
const OPEN = 1
const CLOSED = 3
const MOST_CHARACTERS_IN_ONE_REQUEST = 24_000

export function openPostSocket(post: Post): SocketLike {
  const socket = new PostSocket(post)
  void socket.open()
  return socket
}

export function browserPost(fetchFromServer: typeof fetch = (url, init) => fetch(url, init)): Post {
  return async (request) => {
    try {
      const response = await fetchFromServer(SIGNALING_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
        keepalive: request.type === 'close',
      })
      return response.ok ? parsePostReply(await response.text()) : null
    } catch {
      return null
    }
  }
}

class PostSocket implements SocketLike {
  readyState = CONNECTING
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  private mailbox: string | null = null
  private readonly outbox: string[] = []
  private sending = false
  private readonly post: Post

  constructor(post: Post) {
    this.post = post
  }

  async open(): Promise<void> {
    const mailbox = (await this.post({ type: 'open' }))?.mailbox
    if (mailbox === undefined) return this.drop()
    if (this.readyState === CLOSED) return this.giveBack(mailbox)
    this.mailbox = mailbox
    this.readyState = OPEN
    this.onopen?.()
    await this.collectUntilClosed(mailbox)
  }

  send(data: string): void {
    if (this.readyState !== OPEN || this.mailbox === null) return
    this.outbox.push(data)
    void this.sendWhatPiledUp(this.mailbox)
  }

  close(): void {
    if (this.readyState === CLOSED) return
    this.drop()
    if (this.mailbox !== null) this.giveBack(this.mailbox)
  }

  private async collectUntilClosed(mailbox: string): Promise<void> {
    while (this.readyState === OPEN) {
      const reply = await this.post({ type: 'collect', mailbox })
      if (this.readyState !== OPEN) return
      if (!reply) return this.drop()
      for (const frame of reply.frames ?? []) this.onmessage?.({ data: frame })
    }
  }

  private async sendWhatPiledUp(mailbox: string): Promise<void> {
    if (this.sending) return
    this.sending = true
    while (this.outbox.length > 0 && this.readyState === OPEN) {
      if (!(await this.post({ type: 'send', mailbox, frames: this.nextBatch() }))) this.drop()
    }
    this.sending = false
  }

  private nextBatch(): string[] {
    const batch = this.outbox.splice(0, 1)
    let characters = batch[0]?.length ?? 0
    while (this.outbox[0] !== undefined && characters + this.outbox[0].length <= MOST_CHARACTERS_IN_ONE_REQUEST) {
      characters += this.outbox[0].length
      batch.push(...this.outbox.splice(0, 1))
    }
    return batch
  }

  private giveBack(mailbox: string): void {
    void this.post({ type: 'close', mailbox })
  }

  private drop(): void {
    if (this.readyState === CLOSED) return
    this.readyState = CLOSED
    this.onclose?.()
  }
}
