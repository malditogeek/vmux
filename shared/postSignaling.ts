import { isTextWithin, parseJsonRecord, type JsonRecord } from './untrustedJson.ts'

export const SIGNALING_PATH = '/signaling'
export const MAX_REQUEST_BYTES = 64 * 1024
const MAX_MAILBOX_LENGTH = 64

export type PostRequest =
  | { type: 'open' }
  | { type: 'send'; mailbox: string; frames: string[] }
  | { type: 'collect'; mailbox: string }
  | { type: 'close'; mailbox: string }

export type PostAnswer =
  | { outcome: 'opened'; mailbox: string }
  | { outcome: 'collected'; frames: string[] }
  | { outcome: 'done' }
  | { outcome: 'gone' }
  | { outcome: 'addressFull' }
  | { outcome: 'serverFull' }

export type PostReply = { mailbox?: string; frames?: string[] }

export function parsePostRequest(raw: string): PostRequest | null {
  const request = parseJsonRecord(raw)
  if (!request) return null
  if (request.type === 'open') return { type: 'open' }
  if (!isTextWithin(request.mailbox, MAX_MAILBOX_LENGTH)) return null
  switch (request.type) {
    case 'send':
      return isAllText(request.frames) ? { type: 'send', mailbox: request.mailbox, frames: request.frames } : null
    case 'collect':
    case 'close':
      return { type: request.type, mailbox: request.mailbox }
    default:
      return null
  }
}

export function parsePostReply(raw: string): PostReply | null {
  const reply = parseJsonRecord(raw)
  return reply && isReply(reply) ? pick(reply) : null
}

function isReply(reply: JsonRecord): reply is PostReply {
  return (reply.mailbox === undefined || typeof reply.mailbox === 'string') && (reply.frames === undefined || isAllText(reply.frames))
}

function pick(reply: PostReply): PostReply {
  return { ...(reply.mailbox !== undefined && { mailbox: reply.mailbox }), ...(reply.frames !== undefined && { frames: reply.frames }) }
}

function isAllText(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}
