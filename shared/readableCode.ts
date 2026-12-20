export const UNAMBIGUOUS_CHARACTERS = 'abcdefghijkmnpqrstuvwxyz23456789'

export function readableCode(randomBytes: (count: number) => Uint8Array, length: number): string {
  return Array.from(randomBytes(length), (byte) => UNAMBIGUOUS_CHARACTERS[byte % UNAMBIGUOUS_CHARACTERS.length]).join('')
}
