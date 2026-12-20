import type { PostReply, PostRequest } from '../../shared/postSignaling.ts'
import type { Post } from '../signaling/postSocket.ts'

type Waiting = { request: PostRequest; answer: (reply: PostReply | null) => void }

export class FakePost {
  readonly requests: PostRequest[] = []
  private readonly waiting: Waiting[] = []

  readonly post: Post = (request) =>
    new Promise((answer) => {
      this.requests.push(request)
      this.waiting.push({ request, answer })
    })

  waitingFor(type: PostRequest['type']): PostRequest[] {
    return this.waiting.filter((waiting) => waiting.request.type === type).map((waiting) => waiting.request)
  }

  answer(type: PostRequest['type'], reply: PostReply | null): void {
    const index = this.waiting.findIndex((waiting) => waiting.request.type === type)
    const [waiting] = this.waiting.splice(index, 1)
    if (!waiting) throw new Error(`nobody is waiting for an answer to ${type}`)
    waiting.answer(reply)
  }
}
