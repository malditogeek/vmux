import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PostRequest } from '../../shared/postSignaling.ts'
import { FakePost } from '../testing/fakePost.ts'
import { browserPost, openPostSocket } from './postSocket.ts'
import type { SocketLike } from './signalingClient.ts'

const CONNECTING = 0
const OPEN = 1
const CLOSED = 3
const mailbox = 'a3f09c1e5b7d4f6a8c2e0b9d1f3a5c7e'

describe('a socket made of POST requests', () => {
  let server: FakePost
  let socket: SocketLike
  let events: string[]

  const opened = async () => {
    server.answer('open', { mailbox })
    await vi.waitFor(() => expect(server.waitingFor('collect')).toHaveLength(1))
  }

  const sentFrames = () => server.requests.flatMap((request) => (request.type === 'send' ? [request.frames] : []))

  beforeEach(() => {
    server = new FakePost()
    events = []
    socket = openPostSocket(server.post)
    socket.onopen = () => events.push('open')
    socket.onmessage = (event) => events.push(`message ${String(event.data)}`)
    socket.onclose = () => events.push('close')
  })

  it('asks for a mailbox, and is open once it has one', async () => {
    expect(server.requests).toEqual([{ type: 'open' }])
    expect(socket.readyState).toBe(CONNECTING)
    await opened()
    expect(socket.readyState).toBe(OPEN)
    expect(events).toEqual(['open'])
    expect(server.waitingFor('collect')).toEqual([{ type: 'collect', mailbox }])
  })

  it('closes when it gets no mailbox', async () => {
    server.answer('open', null)
    await vi.waitFor(() => expect(events).toEqual(['close']))
    expect(socket.readyState).toBe(CLOSED)
    expect(server.requests).toHaveLength(1)
  })

  it('hands over what it collects in order, then collects again', async () => {
    await opened()
    server.answer('collect', { frames: ['first', 'second'] })
    await vi.waitFor(() => expect(events).toEqual(['open', 'message first', 'message second']))
    expect(server.waitingFor('collect')).toHaveLength(1)
  })

  it('collects again after a collection that brought nothing', async () => {
    await opened()
    server.answer('collect', { frames: [] })
    await vi.waitFor(() => expect(server.waitingFor('collect')).toHaveLength(1))
    expect(events).toEqual(['open'])
  })

  it('sends a frame right away, and what piles up meanwhile together afterwards', async () => {
    await opened()
    socket.send('one')
    socket.send('two')
    socket.send('three')
    expect(sentFrames()).toEqual([['one']])
    server.answer('send', {})
    await vi.waitFor(() => expect(sentFrames()).toEqual([['one'], ['two', 'three']]))
  })

  it('sends nothing before it is open', () => {
    socket.send('early')
    expect(sentFrames()).toEqual([])
  })

  it('never puts more into one request than the server accepts', async () => {
    await opened()
    const large = 'x'.repeat(20_000)
    socket.send('first')
    socket.send(large)
    socket.send(large)
    server.answer('send', {})
    await vi.waitFor(() => expect(sentFrames()).toEqual([['first'], [large]]))
    server.answer('send', {})
    await vi.waitFor(() => expect(sentFrames()).toEqual([['first'], [large], [large]]))
  })

  it('closes when its mailbox is gone', async () => {
    await opened()
    server.answer('collect', null)
    await vi.waitFor(() => expect(events).toEqual(['open', 'close']))
    expect(socket.readyState).toBe(CLOSED)
    expect(server.waitingFor('collect')).toEqual([])
  })

  it('closes when a frame could not be sent', async () => {
    await opened()
    socket.send('lost')
    server.answer('send', null)
    await vi.waitFor(() => expect(events).toEqual(['open', 'close']))
  })

  it('tells the server when it is closed, once', async () => {
    await opened()
    socket.close()
    socket.close()
    expect(events).toEqual(['open', 'close'])
    expect(server.requests.filter((request) => request.type === 'close')).toEqual([{ type: 'close', mailbox }])
  })

  it('ignores what a collection brings after it was closed, and stops collecting', async () => {
    await opened()
    socket.close()
    server.answer('collect', { frames: ['late'] })
    await Promise.resolve()
    expect(events).toEqual(['open', 'close'])
    expect(server.waitingFor('collect')).toEqual([])
  })

  it('gives back a mailbox that arrives after it was closed', async () => {
    socket.close()
    server.answer('open', { mailbox })
    await vi.waitFor(() => expect(server.requests.at(-1)).toEqual({ type: 'close', mailbox }))
    expect(events).toEqual(['close'])
  })
})

describe('posting from the browser', () => {
  const request: PostRequest = { type: 'collect', mailbox }

  it('posts the request as JSON to the signaling path and reads the reply', async () => {
    const calls: Array<[string, RequestInit | undefined]> = []
    const post = browserPost(async (url, init) => {
      calls.push([String(url), init])
      return new Response('{"frames":["a"]}')
    })
    expect(await post(request)).toEqual({ frames: ['a'] })
    expect(calls).toEqual([
      ['/signaling', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request), keepalive: false }],
    ])
  })

  it('lets a goodbye outlive the page', async () => {
    let keptAlive: boolean | undefined
    const post = browserPost(async (_url, init) => {
      keptAlive = init?.keepalive
      return new Response('{}')
    })
    await post({ type: 'close', mailbox })
    expect(keptAlive).toBe(true)
  })

  it('has no reply when the server refuses, cannot be reached or answers nonsense', async () => {
    expect(await browserPost(async () => new Response(null, { status: 410 }))(request)).toBeNull()
    expect(await browserPost(async () => Promise.reject(new TypeError('offline')))(request)).toBeNull()
    expect(await browserPost(async () => new Response('<html>'))(request)).toBeNull()
  })
})
