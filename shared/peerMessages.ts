import { readPersonName } from './personName.ts'
import { isTextWithin, parseJsonRecord } from './untrustedJson.ts'

export const MAX_CHAT_LENGTH = 2000

export const MAX_STREAM_NAME_LENGTH = 64

export type Showing = { camera: boolean; stills: boolean; screen: string | null }

const SAFETY_VALUE = /^[0-9a-f]{64}$/

export type SafetyMessage =
  | { type: 'safetyCommit'; commitment: string }
  | { type: 'safetyNonce'; nonce: string }
  | { type: 'safetyReveal'; nonce: string }

export type RoomMessage = { type: 'chat'; text: string } | { type: 'name'; name: string } | ({ type: 'showing' } & Showing)

export type PeerMessage = RoomMessage | SafetyMessage

export function parsePeerMessage(raw: string): PeerMessage | null {
  const message = parseJsonRecord(raw)
  if (!message) return null
  switch (message.type) {
    case 'chat':
      return isTextWithin(message.text, MAX_CHAT_LENGTH) ? { type: 'chat', text: message.text } : null
    case 'name': {
      const name = readPersonName(message.name)
      return name ? { type: 'name', name } : null
    }
    case 'showing': {
      const { camera, screen, stills = false } = message
      return typeof camera === 'boolean' && typeof stills === 'boolean' && isScreenOrNone(screen) ? { type: 'showing', camera, stills, screen } : null
    }
    case 'safetyCommit':
      return isSafetyValue(message.commitment) ? { type: 'safetyCommit', commitment: message.commitment } : null
    case 'safetyNonce':
    case 'safetyReveal':
      return isSafetyValue(message.nonce) ? { type: message.type, nonce: message.nonce } : null
    default:
      return null
  }
}

export function isSafetyMessage(message: PeerMessage): message is SafetyMessage {
  return message.type === 'safetyCommit' || message.type === 'safetyNonce' || message.type === 'safetyReveal'
}

function isScreenOrNone(value: unknown): value is string | null {
  return value === null || isTextWithin(value, MAX_STREAM_NAME_LENGTH)
}

function isSafetyValue(value: unknown): value is string {
  return typeof value === 'string' && SAFETY_VALUE.test(value)
}
