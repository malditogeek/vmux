import { beforeEach, describe, expect, it } from 'vitest'
import { Presence, type Delivery } from './presence.ts'
import type { SignalPayload } from '../shared/messages.ts'

const ana = '0000000001'
const bob = '0000000002'
const cat = '0000000003'

function idsInOrder(): () => string {
  let handedOut = 0
  return () => String((handedOut += 1)).padStart(10, '0')
}

const offer: SignalPayload = { kind: 'description', description: { type: 'offer', sdp: 'v=0' } }

const alreadyThere = (to: string, peerId: string): Delivery<string> => ({ to, message: { type: 'peerPresent', peerId, justArrived: false } })
const arrived = (to: string, peerId: string): Delivery<string> => ({ to, message: { type: 'peerPresent', peerId, justArrived: true } })
const left = (to: string, peerId: string): Delivery<string> => ({ to, message: { type: 'peerLeft', peerId } })

describe('presence', () => {
  let presence: Presence<string>

  beforeEach(() => {
    presence = new Presence<string>({}, idsInOrder())
    presence.hello('ana', 'ana-secret')
    presence.hello('bob', 'bob-secret')
  })

  it('gives each connection an id of its own', () => {
    expect([presence.personOf('ana'), presence.personOf('bob')]).toEqual([ana, bob])
  })

  it('draws again when the id it drew belongs to someone online', () => {
    const drawn = [ana, ana, bob]
    const careful = new Presence<string>({}, () => drawn.shift() ?? cat)
    careful.hello('first', 'first-secret')
    careful.hello('second', 'second-secret')
    expect(careful.personOf('second')).toBe(bob)
  })

  it('makes ids nobody can guess when left to itself', () => {
    const real = new Presence<string>()
    real.hello('first', 'first-secret')
    real.hello('second', 'second-secret')
    expect(real.personOf('first')).toMatch(/^[0-9a-f]{10}$/)
    expect(real.personOf('first')).not.toBe(real.personOf('second'))
  })

  it('introduces nobody to the first person in a room', () => {
    expect(presence.enter('ana', 'x')).toEqual([])
  })

  it('introduces everyone in a room to each other once', () => {
    presence.hello('cat', 'cat-secret')
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    const deliveries = presence.enter('cat', 'x')
    expect(deliveries).toEqual(expect.arrayContaining([alreadyThere('cat', ana), arrived('ana', cat), alreadyThere('cat', bob), arrived('bob', cat)]))
    expect(deliveries).toHaveLength(4)
  })

  it('keeps people in different rooms apart', () => {
    presence.enter('ana', 'x')
    expect(presence.enter('bob', 'y')).toEqual([])
  })

  it('tells both sides when someone moves to another room', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    expect(presence.enter('ana', 'y')).toEqual(expect.arrayContaining([left('bob', ana), left('ana', bob)]))
  })

  it('tells both sides when someone leaves', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    expect(presence.leave('bob')).toEqual(expect.arrayContaining([left('ana', bob), left('bob', ana)]))
    expect(presence.signal('ana', bob, offer)).toEqual([])
  })

  it('has nothing to say when someone who is nowhere leaves', () => {
    expect(presence.leave('bob')).toEqual([])
  })

  it('turns away a thirteenth person from a full room', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      presence.hello(`p${n}`, `secret-${n}`)
      expect(presence.enter(`p${n}`, 'x')).not.toContainEqual({ to: `p${n}`, message: { type: 'roomFull' } })
    }
    presence.hello('late', 'late-secret')
    expect(presence.enter('late', 'x')).toEqual([{ to: 'late', message: { type: 'roomFull' } }])
    expect(presence.signal('late', ana, offer)).toEqual([])
  })

  it('relays signals between people who are together', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    expect(presence.signal('bob', ana, offer)).toEqual([{ to: 'ana', message: { type: 'signal', from: bob, payload: offer } }])
  })

  it('drops signals to someone you are not together with', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'y')
    expect(presence.signal('bob', ana, offer)).toEqual([])
  })

  it('drops signals to someone who is not online', () => {
    presence.enter('bob', 'x')
    expect(presence.signal('bob', cat, offer)).toEqual([])
  })

  it('lets a new tab with the same secret replace the old one, under a new id', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    const deliveries = presence.hello('ana-tab-2', 'ana-secret')
    expect(deliveries).toEqual([left('bob', ana), { to: 'ana', message: { type: 'replaced' } }, { close: 'ana' }])
    expect(presence.personOf('ana')).toBeUndefined()
    expect(presence.personOf('ana-tab-2')).toBe(cat)
  })

  it('ignores the replaced connection closing afterwards', () => {
    presence.hello('ana-tab-2', 'ana-secret')
    presence.enter('ana-tab-2', 'x')
    presence.enter('bob', 'x')
    expect(presence.disconnect('ana')).toEqual([])
  })

  it('lets connections with different secrets coexist, whatever they know about each other', () => {
    expect(presence.hello('mallory', 'guess')).toEqual([])
    expect(presence.personOf('mallory')).toBe(cat)
    expect(presence.personOf('ana')).toBe(ana)
  })

  it('gives someone who comes back a new id, so the old one cannot be recognised or taken', () => {
    presence.disconnect('ana')
    presence.hello('ana-again', 'ana-secret')
    expect(presence.personOf('ana-again')).toBe(cat)
  })

  it('ignores a second hello on the same connection', () => {
    expect(presence.hello('ana', 'another-secret')).toEqual([])
    expect(presence.personOf('ana')).toBe(ana)
  })

  it('ignores entering, leaving and signalling before hello', () => {
    expect(presence.enter('stranger', 'x')).toEqual([])
    expect(presence.leave('stranger')).toEqual([])
    expect(presence.signal('stranger', ana, offer)).toEqual([])
  })

  it('tells companions when someone disconnects', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    expect(presence.disconnect('bob')).toEqual([left('ana', bob)])
    expect(presence.signal('ana', bob, offer)).toEqual([])
  })

  it('does not reintroduce people who stay together when re-entering the same room', () => {
    presence.enter('ana', 'x')
    presence.enter('bob', 'x')
    expect(presence.enter('bob', 'x')).toEqual([])
  })
})

describe('conversations starting', () => {
  let presence: Presence<string>
  let started: number

  beforeEach(() => {
    started = 0
    presence = new Presence<string>({ onConversationStarted: () => (started += 1) })
    presence.hello('ana', 'ana-secret')
    presence.hello('bob', 'bob-secret')
    presence.hello('cat', 'cat-secret')
  })

  it('starts one when a second person joins a room', () => {
    presence.enter('ana', 'friends')
    expect(started).toBe(0)
    presence.enter('bob', 'friends')
    expect(started).toBe(1)
  })

  it('does not start another when a third person joins the room', () => {
    presence.enter('ana', 'friends')
    presence.enter('bob', 'friends')
    presence.enter('cat', 'friends')
    expect(started).toBe(1)
  })

  it('does not start one when someone re-enters the room they are already in', () => {
    presence.enter('ana', 'friends')
    presence.enter('bob', 'friends')
    presence.enter('bob', 'friends')
    expect(started).toBe(1)
  })

  it('starts another when a room empties and fills again', () => {
    presence.enter('ana', 'friends')
    presence.enter('bob', 'friends')
    presence.leave('ana')
    presence.enter('ana', 'friends')
    expect(started).toBe(2)
  })
})
