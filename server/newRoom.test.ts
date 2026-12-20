import { describe, expect, it } from 'vitest'
import { NEW_ROOM_PATH, normalizeRoomName } from '../shared/roomName.ts'
import { answerNewRoom } from './newRoom.ts'

const sameBytes = (count: number) => new Uint8Array(count).fill(10)
const ROOM = 'kkkk-kkkk-kkkk'
const BROWSER = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'

function ask(asked: Partial<Parameters<typeof answerNewRoom>[0]> = {}) {
  return answerNewRoom({ method: 'GET', accept: '*/*', origin: 'https://vmux.example', ...asked }, sameBytes)
}

describe('a new room for whoever asks', () => {
  it('lives at /new', () => {
    expect(NEW_ROOM_PATH).toBe('/new')
  })

  it('sends a browser straight to a new room', () => {
    const answer = ask({ accept: BROWSER })
    expect(answer.status).toBe(302)
    expect(answer.headers.location).toBe(`/room/${ROOM}`)
    expect(answer.body).toBe('')
  })

  it.each([['*/*'], ['application/json'], ['']])('gives a program that accepts %j the link as JSON', (accept) => {
    const answer = ask({ accept })
    expect(answer.status).toBe(200)
    expect(answer.headers['content-type']).toBe('application/json')
    expect(JSON.parse(answer.body)).toEqual({ url: `https://vmux.example/room/${ROOM}` })
  })

  it('lets a page on any site ask for the link', () => {
    expect(ask().headers['access-control-allow-origin']).toBe('*')
  })

  it.each([['*/*'], [BROWSER]])('is never kept by a cache, so no two askers share a room (%j)', (accept) => {
    expect(ask({ accept }).headers['cache-control']).toBe('no-store')
  })

  it('answers HEAD like GET', () => {
    expect(ask({ method: 'HEAD' }).status).toBe(200)
  })

  it.each([['POST'], ['PUT'], ['DELETE']])('refuses %s', (method) => {
    const answer = ask({ method })
    expect(answer.status).toBe(405)
    expect(answer.headers.allow).toBe('GET, HEAD')
  })

  it('makes up a different room each time', () => {
    const first = answerNewRoom({ method: 'GET', accept: '*/*', origin: 'https://vmux.example' })
    const second = answerNewRoom({ method: 'GET', accept: '*/*', origin: 'https://vmux.example' })
    expect(first.body).not.toBe(second.body)
    const name = new URL(JSON.parse(first.body).url).pathname.split('/').at(-1) ?? ''
    expect(normalizeRoomName(name)).toBe(name)
  })
})
