import { isPersonId, type PersonId } from './personId.ts'
import { normalizeRoomName } from './roomName.ts'
import { isOneOf, isOptionalString, isRecord, isTextWithin, parseJsonRecord, type JsonRecord } from './untrustedJson.ts'

const MAX_SECRET_LENGTH = 128
const MAX_SDP_LENGTH = 32_000
const MAX_CANDIDATE_LENGTH = 2_000

export type IceServer = { urls: string[]; username?: string; credential?: string }

const DESCRIPTION_TYPES = ['offer', 'answer', 'pranswer', 'rollback'] as const

export type SessionDescription = { type: (typeof DESCRIPTION_TYPES)[number]; sdp?: string }
export type IceCandidate = { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }

export type SignalPayload =
  | { kind: 'description'; description: SessionDescription }
  | { kind: 'candidate'; candidate: IceCandidate }

export type ClientMessage =
  | { type: 'hello'; secret: string }
  | { type: 'enter'; room: string }
  | { type: 'leave' }
  | { type: 'signal'; to: PersonId; payload: SignalPayload }

export type ServerMessage =
  | { type: 'welcome'; you: PersonId; iceServers: IceServer[] }
  | { type: 'peerPresent'; peerId: PersonId; justArrived: boolean }
  | { type: 'peerLeft'; peerId: PersonId }
  | { type: 'signal'; from: PersonId; payload: SignalPayload }
  | { type: 'roomFull' }
  | { type: 'replaced' }

export function parseClientMessage(raw: string): ClientMessage | null {
  const message = parseJsonRecord(raw)
  if (!message) return null
  switch (message.type) {
    case 'hello':
      return readHello(message)
    case 'enter': {
      const room = typeof message.room === 'string' ? normalizeRoomName(message.room) : null
      return room ? { type: 'enter', room } : null
    }
    case 'leave':
      return { type: 'leave' }
    case 'signal': {
      const payload = readSignalPayload(message.payload)
      return payload && isPersonId(message.to) ? { type: 'signal', to: message.to, payload } : null
    }
    default:
      return null
  }
}

export function parseServerMessage(raw: string): ServerMessage | null {
  const message = parseJsonRecord(raw)
  if (!message) return null
  switch (message.type) {
    case 'welcome': {
      const iceServers = readIceServers(message.iceServers)
      return iceServers && isPersonId(message.you) ? { type: 'welcome', you: message.you, iceServers } : null
    }
    case 'peerPresent':
      return isPersonId(message.peerId) ? { type: 'peerPresent', peerId: message.peerId, justArrived: message.justArrived === true } : null
    case 'peerLeft':
      return isPersonId(message.peerId) ? { type: 'peerLeft', peerId: message.peerId } : null
    case 'signal': {
      const payload = readSignalPayload(message.payload)
      return payload && isPersonId(message.from) ? { type: 'signal', from: message.from, payload } : null
    }
    case 'roomFull':
    case 'replaced':
      return { type: message.type }
    default:
      return null
  }
}

function readHello(message: JsonRecord): ClientMessage | null {
  return isTextWithin(message.secret, MAX_SECRET_LENGTH) ? { type: 'hello', secret: message.secret } : null
}

function readSignalPayload(value: unknown): SignalPayload | null {
  if (!isRecord(value)) return null
  if (value.kind === 'description') {
    const description = readDescription(value.description)
    return description ? { kind: 'description', description } : null
  }
  if (value.kind === 'candidate') {
    const candidate = readCandidate(value.candidate)
    return candidate ? { kind: 'candidate', candidate } : null
  }
  return null
}

function readDescription(value: unknown): SessionDescription | null {
  if (!isRecord(value) || !isOneOf(value.type, DESCRIPTION_TYPES)) return null
  if (!isOptionalString(value.sdp) || (value.sdp?.length ?? 0) > MAX_SDP_LENGTH) return null
  return value.sdp === undefined ? { type: value.type } : { type: value.type, sdp: value.sdp }
}

function readCandidate(value: unknown): IceCandidate | null {
  if (!isRecord(value) || typeof value.candidate !== 'string' || value.candidate.length > MAX_CANDIDATE_LENGTH) return null
  const candidate: IceCandidate = { candidate: value.candidate }
  if (typeof value.sdpMid === 'string' || value.sdpMid === null) candidate.sdpMid = value.sdpMid
  if (typeof value.sdpMLineIndex === 'number' || value.sdpMLineIndex === null) candidate.sdpMLineIndex = value.sdpMLineIndex
  return candidate
}

export function readIceServers(value: unknown): IceServer[] | null {
  if (!Array.isArray(value)) return null
  const servers = value.map(readIceServer)
  return servers.every((server) => server !== null) ? (servers as IceServer[]) : null
}

function readIceServer(value: unknown): IceServer | null {
  if (!isRecord(value) || !Array.isArray(value.urls) || !value.urls.every((url) => typeof url === 'string')) return null
  if (!isOptionalString(value.username) || !isOptionalString(value.credential)) return null
  const server: IceServer = { urls: value.urls as string[] }
  if (value.username !== undefined) server.username = value.username
  if (value.credential !== undefined) server.credential = value.credential
  return server
}
