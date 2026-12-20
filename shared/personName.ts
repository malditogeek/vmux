export const MAX_NAME_LENGTH = 24

const NOT_PART_OF_A_NAME = /[^\p{L}\p{M}\p{N}\s.'’_-]/gu
const MARKS_PILED_ON_A_LETTER = /(\p{M}{2})\p{M}+/gu
const BEFORE_THE_FIRST_LETTER = /^[^\p{L}\p{N}]+/u
const SPACES = /\s+/g

export function readPersonName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return shortened(withoutOddCharacters(value)) || null
}

function withoutOddCharacters(typed: string): string {
  return typed
    .normalize('NFC')
    .replace(NOT_PART_OF_A_NAME, '')
    .replace(MARKS_PILED_ON_A_LETTER, '$1')
    .replace(SPACES, ' ')
    .replace(BEFORE_THE_FIRST_LETTER, '')
}

function shortened(name: string): string {
  return Array.from(name).slice(0, MAX_NAME_LENGTH).join('').trim()
}
