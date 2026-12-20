import { beforeEach, describe, expect, it } from 'vitest'
import type { ServerMessage } from '../../shared/messages.ts'
import { FakeScheduler, FakeSocket } from '../testing/fakeSocket.ts'
import { SignalingClient } from './signalingClient.ts'

const identity = { secret: 'secret', name: 'Ana' }
const hello = { type: 'hello', secret: identity.secret }
const room = 'x'

describe('signaling client', () => {
  let sockets: FakeSocket[]
  let scheduler: FakeScheduler
  let client: SignalingClient
  const latest = () => sockets[sockets.length - 1] as FakeSocket

  beforeEach(() => {
    sockets = []
    scheduler = new FakeScheduler()
    client = new SignalingClient(
      identity,
      () => {
        const socket = new FakeSocket()
        sockets.push(socket)
        return socket
      },
      scheduler.schedule,
    )
    client.connect()
  })

  it('says hello and enters the remembered room once connected', () => {
    client.enter(room)
    latest().open()
    expect(latest().sent).toEqual([hello, { type: 'enter', room }])
  })

  it('enters right away when already connected', () => {
    latest().open()
    client.enter(room)
    expect(latest().sent).toEqual([hello, { type: 'enter', room }])
  })

  it('reconnects and enters the same room again after the connection drops', () => {
    latest().open()
    client.enter(room)
    latest().drop()
    scheduler.runPending()
    latest().open()
    expect(sockets).toHaveLength(2)
    expect(latest().sent).toEqual([hello, { type: 'enter', room }])
  })

  it('leaves the room', () => {
    latest().open()
    client.enter(room)
    client.leave()
    expect(latest().sent).toEqual([hello, { type: 'enter', room }, { type: 'leave' }])
  })

  it('does not go back into a room it left after reconnecting', () => {
    latest().open()
    client.enter(room)
    client.leave()
    latest().drop()
    scheduler.runPending()
    latest().open()
    expect(latest().sent).toEqual([hello])
  })

  it('backs off from half a second up to eight seconds', () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      latest().drop()
      scheduler.runPending()
    }
    expect(scheduler.delays).toEqual([500, 1000, 2000, 4000, 8000, 8000])
  })

  it('starts backing off from scratch after a successful connection', () => {
    latest().drop()
    scheduler.runPending()
    latest().open()
    latest().drop()
    expect(scheduler.delays).toEqual([500, 500])
  })

  it('stops reconnecting after another tab replaced it', () => {
    latest().open()
    latest().receive({ type: 'replaced' })
    latest().drop()
    expect(scheduler.delays).toEqual([])
  })

  it('passes server messages to listeners and keeps the ice servers and the id it was given', () => {
    const received: ServerMessage[] = []
    client.onMessage((message) => received.push(message))
    latest().open()
    const welcome: ServerMessage = { type: 'welcome', you: '0a1b2c3d4e', iceServers: [{ urls: ['stun:localhost:3478'] }] }
    latest().receive(welcome)
    expect(received).toEqual([welcome])
    expect(client.iceServers).toEqual(welcome.iceServers)
    expect(client.personId).toBe('0a1b2c3d4e')
  })

  it('has no id before the server gave it one, and takes the new one after reconnecting', () => {
    expect(client.personId).toBeNull()
    latest().open()
    latest().receive({ type: 'welcome', you: '0a1b2c3d4e', iceServers: [] })
    latest().drop()
    expect(client.personId).toBeNull()
    scheduler.runPending()
    latest().open()
    latest().receive({ type: 'welcome', you: 'b0b0b0b0b0', iceServers: [] })
    expect(client.personId).toBe('b0b0b0b0b0')
  })

  it('ignores frames it cannot understand', () => {
    const received: ServerMessage[] = []
    client.onMessage((message) => received.push(message))
    latest().open()
    latest().receiveRaw('garbage')
    expect(received).toEqual([])
  })

  it('tells listeners when the connection drops', () => {
    let drops = 0
    client.onDisconnect(() => (drops += 1))
    latest().open()
    latest().drop()
    expect(drops).toBe(1)
  })

  it('sends signals while connected and drops them while offline', () => {
    const payload = { kind: 'candidate', candidate: { candidate: 'c' } } as const
    client.signal('b0b0b0b0b0', payload)
    latest().open()
    client.signal('b0b0b0b0b0', payload)
    expect(latest().sent).toEqual([hello, { type: 'signal', to: 'b0b0b0b0b0', payload }])
  })

  it('does not reconnect after being closed', () => {
    latest().open()
    client.close()
    expect(scheduler.delays).toEqual([])
  })
})
