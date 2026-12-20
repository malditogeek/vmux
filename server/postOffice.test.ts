import { beforeEach, describe, expect, it } from 'vitest'
import type { ClientMessage, IceServer, ServerMessage, SignalPayload } from '../shared/messages.ts'
import type { PostAnswer } from '../shared/postSignaling.ts'
import { PostOffice } from './postOffice.ts'
import { TestClock } from './testing/testClock.ts'

const stun: IceServer[] = [{ urls: ['stun:localhost:3478'] }]
const ana = { secret: 'ana-secret' }
const bob = { secret: 'bob-secret' }
const room = 'k3fp-9xqa-m2tc'
const home = '10.0.0.1'
const limits = { connections: 6, connectionsPerAddress: 3, messagesPerSecond: 20, unreadBytes: 64 * 1024, holdMs: 25_000, absenceMs: 10_000 }
const description = (sdp: string): SignalPayload => ({ kind: 'description', description: { type: 'offer', sdp } })

describe('signaling over POST', () => {
  let office: PostOffice
  let clock: TestClock
  let iceServers: () => Promise<IceServer[]>
  let logLines: string[]

  const open = async (address = home) => {
    const answer = await office.answer({ type: 'open' }, address)
    if (answer.outcome !== 'opened') throw new Error(`not opened: ${answer.outcome}`)
    return answer.mailbox
  }

  const send = (mailbox: string, ...messages: ClientMessage[]) =>
    office.answer({ type: 'send', mailbox, frames: messages.map((message) => JSON.stringify(message)) }, home)

  const collection = (mailbox: string) => office.answer({ type: 'collect', mailbox }, home)

  const collect = async (mailbox: string) => messagesIn(await collection(mailbox))

  const close = (mailbox: string) => office.answer({ type: 'close', mailbox }, home)

  const arrive = async (person: typeof ana, address = home) => {
    const mailbox = await open(address)
    await send(mailbox, { type: 'hello', ...person })
    const [welcome] = await collect(mailbox)
    if (welcome?.type !== 'welcome') throw new Error('not welcomed')
    return { mailbox, id: welcome.you }
  }

  const together = async () => {
    const anaTab = await arrive(ana)
    const bobTab = await arrive(bob)
    await send(anaTab.mailbox, { type: 'enter', room })
    await send(bobTab.mailbox, { type: 'enter', room })
    await collect(anaTab.mailbox)
    await collect(bobTab.mailbox)
    return { anaTab, bobTab }
  }

  beforeEach(() => {
    clock = new TestClock()
    iceServers = async () => stun
    logLines = []
    office = new PostOffice({
      iceServers: () => iceServers(),
      log: (line) => logLines.push(line),
      limits,
      now: clock.now,
      schedule: clock.schedule,
    })
  })

  it('opens a mailbox under a key nobody could guess', async () => {
    const keys = [await open(), await open()]
    expect(keys[0]).toMatch(/^[0-9a-f]{32}$/)
    expect(keys[1]).not.toBe(keys[0])
  })

  it('welcomes a person with an id for this mailbox and ice servers', async () => {
    const mailbox = await open()
    expect(await send(mailbox, { type: 'hello', ...ana })).toEqual({ outcome: 'done' })
    expect(await collect(mailbox)).toEqual([{ type: 'welcome', you: expect.stringMatching(/^[a-z0-9-]+$/), iceServers: stun }])
  })

  it('welcomes a mailbox once and asks for ice servers once, however often it says hello', async () => {
    let asked = 0
    iceServers = async () => {
      asked += 1
      return stun
    }
    const mailbox = await open()
    await send(mailbox, { type: 'hello', ...ana }, { type: 'hello', ...ana })
    expect(await collect(mailbox)).toHaveLength(1)
    expect(asked).toBe(1)
  })

  it('introduces two people in a room and relays their signals', async () => {
    const anaTab = await arrive(ana)
    const bobTab = await arrive(bob)
    await send(anaTab.mailbox, { type: 'enter', room })
    await send(bobTab.mailbox, { type: 'enter', room })
    expect(await collect(anaTab.mailbox)).toEqual([{ type: 'peerPresent', peerId: bobTab.id, justArrived: true }])
    expect(await collect(bobTab.mailbox)).toEqual([{ type: 'peerPresent', peerId: anaTab.id, justArrived: false }])
    await send(anaTab.mailbox, { type: 'signal', to: bobTab.id, payload: description('v=0') })
    expect(await collect(bobTab.mailbox)).toEqual([{ type: 'signal', from: anaTab.id, payload: description('v=0') }])
  })

  it('holds a collection until something arrives', async () => {
    const anaTab = await arrive(ana)
    await send(anaTab.mailbox, { type: 'enter', room })
    const held = collect(anaTab.mailbox)
    const bobTab = await arrive(bob)
    await send(bobTab.mailbox, { type: 'enter', room })
    expect(await held).toEqual([{ type: 'peerPresent', peerId: bobTab.id, justArrived: true }])
  })

  it('answers a held collection with nothing once it has held it long enough', async () => {
    const anaTab = await arrive(ana)
    const held = collect(anaTab.mailbox)
    clock.advance(limits.holdMs)
    expect(await held).toEqual([])
  })

  it('answers the older collection with nothing when the same mailbox collects again', async () => {
    const { anaTab, bobTab } = await together()
    const older = collect(anaTab.mailbox)
    const newer = collect(anaTab.mailbox)
    expect(await older).toEqual([])
    await send(bobTab.mailbox, { type: 'leave' })
    expect(await newer).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
  })

  it('forgets a mailbox nobody collected from for too long, and tells the companion', async () => {
    const { anaTab, bobTab } = await together()
    const held = collect(anaTab.mailbox)
    clock.advance(limits.absenceMs)
    expect(await held).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
    expect(await collection(bobTab.mailbox)).toEqual({ outcome: 'gone' })
    expect(await send(bobTab.mailbox, { type: 'leave' })).toEqual({ outcome: 'gone' })
  })

  it('keeps a mailbox for as long as its collection is held', async () => {
    const { anaTab, bobTab } = await together()
    const anaHeld = collect(anaTab.mailbox)
    const bobHeld = collect(bobTab.mailbox)
    clock.advance(limits.holdMs - 1)
    await send(bobTab.mailbox, { type: 'leave' })
    expect(await anaHeld).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
    expect(await bobHeld).toEqual([{ type: 'peerLeft', peerId: anaTab.id }])
  })

  it('expects the next collection within the allowed absence after answering one', async () => {
    const { anaTab, bobTab } = await together()
    const held = [collect(anaTab.mailbox), collect(bobTab.mailbox)]
    clock.advance(limits.holdMs)
    expect(await Promise.all(held)).toEqual([[], []])
    const anaHeld = collect(anaTab.mailbox)
    clock.advance(limits.absenceMs)
    expect(await anaHeld).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
  })

  it('tells the companion right away when someone closes their mailbox', async () => {
    const { anaTab, bobTab } = await together()
    const anaHeld = collect(anaTab.mailbox)
    const bobHeld = collection(bobTab.mailbox)
    expect(await close(bobTab.mailbox)).toEqual({ outcome: 'done' })
    expect(await anaHeld).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
    expect(await bobHeld).toEqual({ outcome: 'gone' })
    expect(await collection(bobTab.mailbox)).toEqual({ outcome: 'gone' })
  })

  it('closes a mailbox it never opened without complaint', async () => {
    expect(await close('0'.repeat(32))).toEqual({ outcome: 'done' })
  })

  it('has nothing for a mailbox it never opened', async () => {
    expect(await collection('0'.repeat(32))).toEqual({ outcome: 'gone' })
    expect(await send('0'.repeat(32), { type: 'leave' })).toEqual({ outcome: 'gone' })
  })

  it('tells the old tab it was replaced when the same person opens a new one, then forgets it', async () => {
    const firstTab = await arrive(ana)
    const held = collect(firstTab.mailbox)
    await arrive(ana)
    expect(await held).toEqual([{ type: 'replaced' }])
    expect(await collection(firstTab.mailbox)).toEqual({ outcome: 'gone' })
  })

  it('keeps the news of being replaced for an old tab that collects later', async () => {
    const firstTab = await arrive(ana)
    await arrive(ana)
    expect(await send(firstTab.mailbox, { type: 'enter', room })).toEqual({ outcome: 'gone' })
    expect(await collect(firstTab.mailbox)).toEqual([{ type: 'replaced' }])
    expect(await collection(firstTab.mailbox)).toEqual({ outcome: 'gone' })
  })

  it('gives the place of a replaced tab back to its address', async () => {
    for (let tab = 0; tab <= limits.connectionsPerAddress; tab += 1) void collection((await arrive(ana)).mailbox)
    expect(await open()).toBeTruthy()
  })

  it('welcomes before introducing anyone, even while ice servers are slow to arrive', async () => {
    const bobTab = await arrive(bob)
    await send(bobTab.mailbox, { type: 'enter', room })
    let arriveIceServers: (servers: IceServer[]) => void = () => {}
    iceServers = () => new Promise((resolve) => (arriveIceServers = resolve))
    const mailbox = await open()
    const sent = send(mailbox, { type: 'hello', ...ana }, { type: 'enter', room })
    await Promise.resolve()
    arriveIceServers(stun)
    await sent
    expect((await collect(mailbox)).map((message) => message.type)).toEqual(['welcome', 'peerPresent'])
  })

  it('drops only the mailbox whose welcome fails', async () => {
    iceServers = async () => {
      throw new Error('no ice servers today')
    }
    const failing = await open()
    expect(await send(failing, { type: 'hello', ...ana })).toEqual({ outcome: 'gone' })
    iceServers = async () => stun
    expect((await arrive(bob)).id).toBeTruthy()
  })

  it('ignores frames it cannot understand without dropping the mailbox', async () => {
    const anaTab = await arrive(ana)
    expect(await office.answer({ type: 'send', mailbox: anaTab.mailbox, frames: ['not json', '{"type":"dance"}'] }, home)).toEqual({ outcome: 'done' })
    expect(await send(anaTab.mailbox, { type: 'enter', room })).toEqual({ outcome: 'done' })
  })

  it('drops a mailbox that sends more frames in a second than its budget, understood or not', async () => {
    const { anaTab, bobTab } = await together()
    const frames = Array.from({ length: limits.messagesPerSecond + 1 }, () => 'noise')
    expect(await office.answer({ type: 'send', mailbox: bobTab.mailbox, frames }, home)).toEqual({ outcome: 'gone' })
    expect(await collect(anaTab.mailbox)).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
  })

  it('keeps a mailbox that spends its whole budget second after second', async () => {
    const anaTab = await arrive(ana)
    const frames = Array.from({ length: limits.messagesPerSecond - 1 }, () => 'noise')
    for (let second = 0; second < 3; second += 1) {
      expect(await office.answer({ type: 'send', mailbox: anaTab.mailbox, frames }, home)).toEqual({ outcome: 'done' })
      clock.advance(1000)
    }
  })

  it('refuses a mailbox to an address that already has its share, and gives one once another closed', async () => {
    const mailboxes = await Promise.all(Array.from({ length: limits.connectionsPerAddress }, () => open('10.0.0.7')))
    expect(await office.answer({ type: 'open' }, '10.0.0.7')).toEqual({ outcome: 'addressFull' })
    expect(await open('10.0.0.8')).toBeTruthy()
    await close(mailboxes[0] ?? '')
    expect(await open('10.0.0.7')).toBeTruthy()
  })

  it('refuses every mailbox once it is full, and gives one again once someone was forgotten', async () => {
    await Promise.all(Array.from({ length: limits.connections }, (_, index) => open(`10.0.1.${index}`)))
    expect(await office.answer({ type: 'open' }, '10.0.2.1')).toEqual({ outcome: 'serverFull' })
    clock.advance(limits.absenceMs)
    expect(await open('10.0.2.1')).toBeTruthy()
  })

  it('drops a person who does not collect what is relayed to them', async () => {
    const { anaTab, bobTab } = await together()
    const big = description('v=0'.padEnd(20_000, ' '))
    for (let sent = 0; sent < 4; sent += 1) await send(anaTab.mailbox, { type: 'signal', to: bobTab.id, payload: big })
    expect(await collection(bobTab.mailbox)).toEqual({ outcome: 'gone' })
    expect(await collect(anaTab.mailbox)).toEqual([{ type: 'peerLeft', peerId: bobTab.id }])
  })

  it('logs one line when a conversation starts, and nothing else', async () => {
    await together()
    expect(logLines).toEqual(['conversation started'])
  })
})

function messagesIn(answer: PostAnswer): ServerMessage[] {
  if (answer.outcome !== 'collected') throw new Error(`not collected: ${answer.outcome}`)
  return answer.frames.map((frame) => JSON.parse(frame) as ServerMessage)
}
