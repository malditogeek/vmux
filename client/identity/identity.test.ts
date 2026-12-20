import { describe, expect, it } from 'vitest'
import { FakeStorage } from '../testing/fakeStorage.ts'
import { createIdentity, loadIdentity, rememberedIdentity, saveIdentity } from './identity.ts'

const countingBytes = (count: number) => Uint8Array.from({ length: count }, (_, index) => index)

describe('identity', () => {
  it('is missing on a first visit', () => {
    expect(loadIdentity(new FakeStorage())).toBeNull()
  })

  it('is created from random bytes with a random four character name', () => {
    expect(createIdentity(countingBytes)).toEqual({
      secret: '000102030405060708090a0b0c0d0e0f',
      name: 'ABCD',
    })
  })

  it('survives a reload', () => {
    const storage = new FakeStorage()
    const identity = createIdentity(countingBytes)
    saveIdentity(storage, identity)
    expect(loadIdentity(storage)).toEqual(identity)
  })

  it('keeps a changed name across reloads', () => {
    const storage = new FakeStorage()
    saveIdentity(storage, { ...createIdentity(countingBytes), name: 'Ana' })
    expect(loadIdentity(storage)?.name).toBe('Ana')
  })

  it('still loads when an older version stored an id with it, and leaves the id behind', () => {
    const storage = new FakeStorage()
    storage.setItem('vmux.identity', '{"id":"0001020304","secret":"s","name":"Ana"}')
    expect(loadIdentity(storage)).toEqual({ secret: 's', name: 'Ana' })
  })

  it('stores no id', () => {
    const storage = new FakeStorage()
    rememberedIdentity(storage, countingBytes)
    expect(Object.keys(JSON.parse(storage.getItem('vmux.identity') ?? '{}'))).toEqual(['secret', 'name'])
  })

  it.each([['not json'], ['{"secret":"","name":"Ana"}'], ['{"id":"0001020304","name":"Ana"}'], ['{"secret":"s","name":""}'], ['[]']])(
    'is ignored when stored as %s',
    (stored) => {
      const storage = new FakeStorage()
      storage.setItem('vmux.identity', stored)
      expect(loadIdentity(storage)).toBeNull()
    },
  )

  it('is made and remembered on a first visit', () => {
    const storage = new FakeStorage()
    const identity = rememberedIdentity(storage, countingBytes)
    expect(identity).toEqual(createIdentity(countingBytes))
    expect(loadIdentity(storage)).toEqual(identity)
  })

  it('is the same one on the next visit', () => {
    const storage = new FakeStorage()
    const first = rememberedIdentity(storage, countingBytes)
    const otherBytes = (count: number) => new Uint8Array(count).fill(7)
    expect(rememberedIdentity(storage, otherBytes)).toEqual(first)
  })
})
