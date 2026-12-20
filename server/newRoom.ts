import { randomBytes as secureRandomBytes } from 'node:crypto'
import { createRoomName, roomPath } from '../shared/roomName.ts'

export type NewRoomRequest = { method: string; accept: string; origin: string }
export type NewRoomAnswer = { status: number; headers: Record<string, string>; body: string }

type RandomBytes = (count: number) => Uint8Array

const NEVER_CACHED = { 'cache-control': 'no-store' }

export function answerNewRoom(asked: NewRoomRequest, randomBytes: RandomBytes = secureRandomBytes): NewRoomAnswer {
  if (asked.method !== 'GET' && asked.method !== 'HEAD') return { status: 405, headers: { allow: 'GET, HEAD' }, body: '' }
  const path = roomPath(createRoomName(randomBytes))
  return wantsAPage(asked.accept) ? redirectTo(path) : linkAsJson(`${asked.origin}${path}`)
}

function wantsAPage(accept: string): boolean {
  return accept.toLowerCase().includes('text/html')
}

function redirectTo(path: string): NewRoomAnswer {
  return { status: 302, headers: { ...NEVER_CACHED, location: path }, body: '' }
}

function linkAsJson(url: string): NewRoomAnswer {
  return {
    status: 200,
    headers: { ...NEVER_CACHED, 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    body: JSON.stringify({ url }),
  }
}
