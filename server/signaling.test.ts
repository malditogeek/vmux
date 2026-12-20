import { createServer, type Server } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IceServer } from '../shared/messages.ts'
import { attachSignaling } from './signaling.ts'
import { TestClock } from './testing/testClock.ts'
import { TestSocket } from './testing/testSocket.ts'
import { openConnectionsOf, upgradeByHand, type HandmadeUpgrade } from './testing/upgradeByHand.ts'

const stun: IceServer[] = [{ urls: ['stun:localhost:3478'] }]
const ana = { secret: 'ana-secret' }
const bob = { secret: 'bob-secret' }
const cleo = { secret: 'cleo-secret' }
const room = 'k3fp-9xqa-m2tc'
const limits = { helloDeadlineMs: 10_000, connections: 6, connectionsPerAddress: 3, messagesPerSecond: 20, unreadBytes: 64 * 1024 }
const from = (address: string) => ({ 'x-forwarded-for': address })

describe('signaling over WebSocket', () => {
  let server: Server
  let signaling: { close(): Promise<void> }
  const sockets: TestSocket[] = []
  const handmadeUpgrades: HandmadeUpgrade[] = []
  let iceServers: () => Promise<IceServer[]>
  let logLines: string[]
  let clock: TestClock

  const connect = async (headers: Record<string, string> = {}) => {
    const socket = await TestSocket.connect(server, headers)
    sockets.push(socket)
    return socket
  }

  const upgrade = async (path: string, origin?: string) => {
    const handmade = await upgradeByHand(server, path, origin)
    handmadeUpgrades.push(handmade)
    return handmade.status
  }

  const connectMany = (count: number, headers: Record<string, string>) => Promise.all(Array.from({ length: count }, () => connect(headers)))

  const assignedIds = new WeakMap<TestSocket, string>()

  const connectAs = async (person: typeof ana) => {
    const socket = await connect()
    socket.send({ type: 'hello', ...person })
    assignedIds.set(socket, (await socket.next('welcome')).you)
    return socket
  }

  const idOf = (socket: TestSocket) => assignedIds.get(socket) ?? 'never welcomed'

  beforeEach(async () => {
    server = createServer()
    iceServers = async () => stun
    logLines = []
    clock = new TestClock()
    signaling = attachSignaling(server, {
      iceServers: () => iceServers(),
      log: (line) => logLines.push(line),
      limits,
      answersEveryUpgrade: true,
      now: clock.now,
      schedule: clock.schedule,
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  })

  afterEach(async () => {
    sockets.splice(0).forEach((socket) => socket.close())
    handmadeUpgrades.splice(0).forEach((handmade) => handmade.hangUp())
    await signaling.close()
    await new Promise((resolve) => server.close(resolve))
  })

  it('welcomes a person with an id for this connection and ice servers', async () => {
    const socket = await connect()
    socket.send({ type: 'hello', ...ana })
    expect(await socket.next('welcome')).toEqual({
      type: 'welcome',
      you: expect.stringMatching(/^[0-9a-f]{10}$/),
      iceServers: [{ urls: ['stun:localhost:3478'] }],
    })
  })

  it('gives the same person a different id on every connection', async () => {
    const first = await connectAs(ana)
    first.close()
    await first.closed
    const second = await connectAs(ana)
    expect(idOf(second)).not.toBe(idOf(first))
  })

  it('welcomes a socket once and asks for ice servers once, however often it says hello', async () => {
    let requests = 0
    iceServers = async () => {
      requests += 1
      return stun
    }
    const bobSocket = await connectAs(bob)
    bobSocket.send({ type: 'enter', room })
    const anaSocket = await connectAs(ana)
    const requestsAfterBothWelcomes = requests
    anaSocket.send({ type: 'hello', ...ana })
    anaSocket.send({ type: 'hello', ...ana })
    anaSocket.send({ type: 'enter', room })
    expect((await anaSocket.first()).type).toBe('peerPresent')
    expect(requests).toBe(requestsAfterBothWelcomes)
  })

  it('introduces two people in a room and relays their signals', async () => {
    const anaSocket = await connectAs(ana)
    const bobSocket = await connectAs(bob)
    anaSocket.send({ type: 'enter', room })
    bobSocket.send({ type: 'enter', room })
    expect(await anaSocket.next('peerPresent')).toEqual({ type: 'peerPresent', peerId: idOf(bobSocket), justArrived: true })
    expect(await bobSocket.next('peerPresent')).toEqual({ type: 'peerPresent', peerId: idOf(anaSocket), justArrived: false })

    const payload = { kind: 'candidate', candidate: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 } } as const
    bobSocket.send({ type: 'signal', to: idOf(anaSocket), payload })
    expect(await anaSocket.next('signal')).toEqual({ type: 'signal', from: idOf(bobSocket), payload })
  })

  it('ignores garbage and unknown messages without dropping the connection', async () => {
    const socket = await connect()
    socket.sendRaw('garbage')
    socket.sendRaw('{"type":"nope"}')
    socket.send({ type: 'hello', ...ana })
    expect((await socket.next('welcome')).type).toBe('welcome')
  })

  it('closes only the socket that sends an oversized frame', async () => {
    const anaSocket = await connectAs(ana)
    const bobSocket = await connectAs(bob)
    anaSocket.send({ type: 'enter', room })
    bobSocket.send({ type: 'enter', room })
    await anaSocket.next('peerPresent')

    bobSocket.sendRaw('x'.repeat(100 * 1024))
    expect(await bobSocket.closed).toBe(1009)
    expect(await anaSocket.next('peerLeft')).toEqual({ type: 'peerLeft', peerId: idOf(bobSocket) })
  })

  it('tells the companion when someone closes their tab', async () => {
    const anaSocket = await connectAs(ana)
    const bobSocket = await connectAs(bob)
    anaSocket.send({ type: 'enter', room })
    bobSocket.send({ type: 'enter', room })
    await anaSocket.next('peerPresent')
    bobSocket.close()
    expect(await anaSocket.next('peerLeft')).toEqual({ type: 'peerLeft', peerId: idOf(bobSocket) })
  })

  it('tells and closes the old tab when the same person opens a new one', async () => {
    const firstTab = await connectAs(ana)
    await connectAs(ana)
    expect(await firstTab.next('replaced')).toEqual({ type: 'replaced' })
    await firstTab.closed
  })

  it('welcomes before introducing anyone, even while ice servers are slow to arrive', async () => {
    const anaSocket = await connectAs(ana)
    anaSocket.send({ type: 'enter', room })
    let handOutIceServers = () => {}
    let requests = 0
    iceServers = () =>
      new Promise((resolve) => {
        requests += 1
        handOutIceServers = () => resolve(stun)
      })

    const bobSocket = await connect()
    bobSocket.send({ type: 'hello', ...bob })
    bobSocket.send({ type: 'enter', room })
    await vi.waitFor(() => expect(requests).toBe(1))
    handOutIceServers()

    expect((await bobSocket.first()).type).toBe('welcome')
    expect((await bobSocket.first()).type).toBe('peerPresent')
  })

  it('logs one line when a conversation starts, and nothing else', async () => {
    const anaSocket = await connectAs(ana)
    const bobSocket = await connectAs(bob)
    anaSocket.send({ type: 'enter', room })
    bobSocket.send({ type: 'enter', room })
    await anaSocket.next('peerPresent')
    bobSocket.close()
    await anaSocket.next('peerLeft')
    expect(logLines).toEqual(['conversation started'])
  })

  it('tells the others when someone leaves the room', async () => {
    const anaSocket = await connectAs(ana)
    const bobSocket = await connectAs(bob)
    anaSocket.send({ type: 'enter', room })
    bobSocket.send({ type: 'enter', room })
    await anaSocket.next('peerPresent')
    bobSocket.send({ type: 'leave' })
    expect(await anaSocket.next('peerLeft')).toEqual({ type: 'peerLeft', peerId: idOf(bobSocket) })
  })

  it('closes a socket that has not said hello by the deadline', async () => {
    const silent = await connect()
    clock.advance(limits.helloDeadlineMs)
    await silent.closed
  })

  it('keeps a socket that said hello before the deadline', async () => {
    const bobSocket = await connectAs(bob)
    bobSocket.send({ type: 'enter', room })
    const anaSocket = await connectAs(ana)
    clock.advance(limits.helloDeadlineMs * 6)
    anaSocket.send({ type: 'enter', room })
    expect((await anaSocket.next('peerPresent')).peerId).toBe(idOf(bobSocket))
  })

  it('closes a socket that sends more messages in a second than its budget, understood or not', async () => {
    const flooding = await connect()
    for (let sent = 0; sent <= limits.messagesPerSecond; sent += 1) flooding.sendRaw('garbage')
    await flooding.closed
  })

  it('keeps a socket that spends its whole budget second after second', async () => {
    const bobSocket = await connectAs(bob)
    bobSocket.send({ type: 'enter', room })
    const anaSocket = await connectAs(ana)
    const spendTheRestOfTheBudget = (alreadySpent: number) => {
      for (let sent = alreadySpent; sent < limits.messagesPerSecond - 1; sent += 1) anaSocket.send({ type: 'leave' })
      anaSocket.send({ type: 'enter', room })
    }
    spendTheRestOfTheBudget(1)
    await anaSocket.next('peerPresent')
    clock.advance(1000)
    spendTheRestOfTheBudget(0)
    await anaSocket.next('peerPresent')
  })

  it('refuses a socket from an address that already has its share, and takes it once one of them left', async () => {
    const [first] = await connectMany(limits.connectionsPerAddress, from('203.0.113.1'))
    expect(await TestSocket.refusal(server, from('203.0.113.1'))).toBe(429)
    await connect(from('203.0.113.2'))
    first?.close()
    await vi.waitFor(() => connect(from('203.0.113.1')))
  })

  it('refuses every socket once the server is full, and takes one again once someone left', async () => {
    const [first] = await connectMany(limits.connectionsPerAddress, from('203.0.113.1'))
    await connectMany(limits.connections - limits.connectionsPerAddress, from('203.0.113.2'))
    expect(await TestSocket.refusal(server, from('203.0.113.3'))).toBe(503)
    first?.close()
    await vi.waitFor(() => connect(from('203.0.113.3')))
  })

  it('refuses a socket opened by a page from another site', async () => {
    expect(await TestSocket.refusal(server, { origin: 'https://evil.example' })).toBe(403)
  })

  it('refuses a socket that names an empty origin', async () => {
    expect(await TestSocket.refusal(server, { origin: '' })).toBe(403)
  })

  it('refuses a socket that names no origin', async () => {
    expect(await upgrade('/ws')).toBe(403)
  })

  it('lets go of a connection it refused, even if the other end keeps it open', async () => {
    expect(await upgrade('/ws', 'https://evil.example')).toBe(403)
    await vi.waitFor(async () => expect(await openConnectionsOf(server)).toBe(0))
  })

  it('turns away an upgrade for any other path and lets go of it', async () => {
    expect(await upgrade('/status')).toBe(404)
    await vi.waitFor(async () => expect(await openConnectionsOf(server)).toBe(0))
  })

  it('leaves upgrades for other paths alone when it shares the server', async () => {
    const shared = createServer()
    const sharing = attachSignaling(shared, { iceServers: () => iceServers() })
    shared.on('upgrade', (_request, stream) => stream.end('HTTP/1.1 418 Someone Else Answered\r\n\r\n'))
    await new Promise<void>((resolve) => shared.listen(0, '127.0.0.1', resolve))
    const handmade = await upgradeByHand(shared, '/hot-reload')
    handmade.hangUp()
    await sharing.close()
    await new Promise((resolve) => shared.close(resolve))
    expect(handmade.status).toBe(418)
  })

  it('drops a person who does not read what is relayed to them', async () => {
    const notReading = await connectAs(bob)
    notReading.send({ type: 'enter', room })
    const reading = await connectAs(cleo)
    reading.send({ type: 'enter', room })
    const sender = await connectAs(ana)
    sender.send({ type: 'enter', room })
    await reading.next('peerPresent')
    await reading.next('peerPresent')
    notReading.stopReading()
    let dropped = false
    const left = reading.next('peerLeft').then(() => {
      dropped = true
    })
    const description = (sdp: string) => ({ kind: 'description', description: { type: 'offer', sdp } }) as const
    while (!dropped) {
      clock.advance(1000)
      for (let sent = 1; sent < limits.messagesPerSecond; sent += 1) sender.send({ type: 'signal', to: idOf(notReading), payload: description('v'.repeat(30_000)) })
      sender.send({ type: 'signal', to: idOf(reading), payload: description('v=0') })
      await Promise.race([reading.next('signal'), left])
    }
  })

  it('accepts a socket whose origin is the host it asked for, over https too', async () => {
    const socket = await connect({ host: 'vmux.example', origin: 'https://vmux.example' })
    socket.send({ type: 'hello', ...ana })
    expect((await socket.next('welcome')).type).toBe('welcome')
  })

  it('drops only the connection whose welcome fails', async () => {
    iceServers = async () => {
      throw new Error('no ice servers today')
    }
    const failing = await connect()
    failing.send({ type: 'hello', ...ana })
    await failing.closed
    iceServers = async () => stun
    const bobSocket = await connect()
    bobSocket.send({ type: 'hello', ...bob })
    expect((await bobSocket.next('welcome')).iceServers).toEqual(stun)
  })
})
