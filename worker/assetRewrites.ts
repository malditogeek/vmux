import { ROOM_PAGE } from '../server/pages.ts'
import { ROOMS_PATH } from '../shared/roomName.ts'

const WITHOUT_A_REDIRECT = 200

export function assetRewritesFile(): string {
  return `${ROOMS_PATH}/* /${ROOM_PAGE.replace('.html', '')} ${WITHOUT_A_REDIRECT}\n`
}
