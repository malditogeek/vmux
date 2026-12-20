import { describe, expect, it } from 'vitest'
import { createRoomName, normalizeRoomName, isRoomPath, roomNameFrom, roomPath } from './roomName.ts'

const countingBytes = (count: number) => Uint8Array.from({ length: count }, (_, index) => index)

describe('room name', () => {
  it.each([
    ['k3fp-9xqa-m2tc', 'k3fp-9xqa-m2tc'],
    ['K3FP-9XQA-M2TC', 'k3fp-9xqa-m2tc'],
    ['  K3fp-9xQA-m2tc ', 'k3fp-9xqa-m2tc'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeRoomName(input)).toBe(expected)
  })

  it.each([
    [''],
    ['test'],
    ['standup'],
    ['a'.repeat(40)],
    ['k3fp-9xqa'],
    ['k3fp-9xqa-m2tc-k3fp'],
    ['k3fp-9xqa-m2t'],
    ['k3fpx-9xqa-m2tc'],
    ['k3fp_9xqa_m2tc'],
    ['k3fp9xqam2tc'],
    ['k3fp-9xqa-m2t0'],
    ['k3fp-9xqa-m2tl'],
    ['../k3fp-9xqa-m2tc'],
  ])('rejects %j, which is not a name it could have made', (input) => {
    expect(normalizeRoomName(input)).toBeNull()
  })

  it('creates a name in three groups of four', () => {
    expect(createRoomName(countingBytes)).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
  })

  it('creates names that are valid room names', () => {
    const name = createRoomName(countingBytes)
    expect(normalizeRoomName(name)).toBe(name)
  })

  it.each([
    ['k3fp-9xqa-m2tc', 'k3fp-9xqa-m2tc'],
    [' K3FP-9XQA-M2TC ', 'k3fp-9xqa-m2tc'],
    ['https://vmux.example/room/k3fp-9xqa-m2tc', 'k3fp-9xqa-m2tc'],
    ['vmux.example/room/k3fp-9xqa-m2tc/', 'k3fp-9xqa-m2tc'],
    ['https://vmux.example/room/k3fp-9xqa-m2tc?relay', 'k3fp-9xqa-m2tc'],
  ])('finds the room in %j', (input, expected) => {
    expect(roomNameFrom(input)).toBe(expected)
  })

  it.each([[''], ['not a room'], ['https://vmux.example/room/'], ['https://vmux.example/room/standup']])('finds no room in %j', (input) => {
    expect(roomNameFrom(input)).toBeNull()
  })

  it('knows the path of a room', () => {
    expect(roomPath('k3fp-9xqa-m2tc')).toBe('/room/k3fp-9xqa-m2tc')
  })

  it.each([
    ['/room/k3fp-9xqa-m2tc', true],
    ['/room/anything', true],
    ['/room', false],
    ['/rooms/k3fp-9xqa-m2tc', false],
    ['/', false],
  ])('tells whether %j is the path of a room', (path, expected) => {
    expect(isRoomPath(path)).toBe(expected)
  })
})
