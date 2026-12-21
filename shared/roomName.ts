import { readableCode, UNAMBIGUOUS_CHARACTERS } from './readableCode.ts'

export const ROOM_CAPACITY = 12

const GROUPS = 3
const GROUP_LENGTH = 4
const GROUP = `[${UNAMBIGUOUS_CHARACTERS}]{${GROUP_LENGTH}}`
export const ROOMS_PATH = '/room'
export const NEW_ROOM_PATH = '/new'
const ROOM_NAME_PATTERN = new RegExp(`^${GROUP}(-${GROUP}){${GROUPS - 1}}$`)

export function normalizeRoomName(input: string): string | null {
  const name = input.trim().toLowerCase()
  return ROOM_NAME_PATTERN.test(name) ? name : null
}

export function createRoomName(randomBytes: (count: number) => Uint8Array): string {
  const code = readableCode(randomBytes, GROUPS * GROUP_LENGTH)
  return Array.from({ length: GROUPS }, (_, group) => code.slice(group * GROUP_LENGTH, (group + 1) * GROUP_LENGTH)).join('-')
}

export function roomNameFrom(idOrLink: string): string | null {
  const path = idOrLink.trim().split(/[?#]/)[0] ?? ''
  const lastSegment = path.replace(/\/+$/, '').split('/').at(-1) ?? ''
  return path.endsWith('/room/') ? null : normalizeRoomName(lastSegment)
}

export function roomPath(roomName: string): string {
  return `${ROOMS_PATH}/${roomName}`
}

export function isRoomPath(path: string): boolean {
  return path.startsWith(`${ROOMS_PATH}/`)
}
