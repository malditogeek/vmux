export type PersonId = string

const PERSON_ID_PATTERN = /^[0-9a-f]{10}$/
const PERSON_ID_BYTES = 5

export function isPersonId(value: unknown): value is PersonId {
  return typeof value === 'string' && PERSON_ID_PATTERN.test(value)
}

export function createPersonId(randomBytes: (count: number) => Uint8Array): PersonId {
  return toHex(randomBytes(PERSON_ID_BYTES))
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
