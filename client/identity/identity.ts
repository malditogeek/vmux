import { readPersonName } from '../../shared/personName.ts'
import { toHex } from '../../shared/personId.ts'
import { readableCode } from '../../shared/readableCode.ts'
import { isRecord } from '../../shared/untrustedJson.ts'

export type Identity = { secret: string; name: string }

export type RandomBytes = (count: number) => Uint8Array

const STORAGE_KEY = 'vmux.identity'
const SECRET_BYTES = 16
const RANDOM_NAME_LENGTH = 4

export function createIdentity(randomBytes: RandomBytes): Identity {
  return { secret: toHex(randomBytes(SECRET_BYTES)), name: randomName(randomBytes) }
}

export function rememberedIdentity(storage: Storage, randomBytes: RandomBytes): Identity {
  const remembered = loadIdentity(storage)
  if (remembered) return remembered
  const identity = createIdentity(randomBytes)
  saveIdentity(storage, identity)
  return identity
}

export function loadIdentity(storage: Storage): Identity | null {
  const stored = parseStored(storage.getItem(STORAGE_KEY))
  if (!isRecord(stored) || typeof stored.secret !== 'string' || stored.secret === '') return null
  const name = readPersonName(stored.name)
  return name ? { secret: stored.secret, name } : null
}

export function saveIdentity(storage: Storage, identity: Identity): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(identity))
}

export function browserRandomBytes(count: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(count))
}

function randomName(randomBytes: RandomBytes): string {
  return readableCode(randomBytes, RANDOM_NAME_LENGTH).toUpperCase()
}

function parseStored(stored: string | null): unknown {
  if (stored === null) return null
  try {
    return JSON.parse(stored)
  } catch {
    return null
  }
}
