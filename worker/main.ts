import { DurableObject } from 'cloudflare:workers'
import { readConfig } from '../server/config.ts'
import { iceServerSource } from '../server/iceServers.ts'
import { answerNewRoom } from '../server/newRoom.ts'
import { answerSignaling } from '../server/postEndpoint.ts'
import { PostOffice } from '../server/postOffice.ts'
import { SIGNALING_PATH, type PostAnswer, type PostRequest } from '../shared/postSignaling.ts'
import { NEW_ROOM_PATH } from '../shared/roomName.ts'

const EVERYONE = 'everyone'
const ADDRESS_NOT_KNOWN = 'unknown'

export class Signaling extends DurableObject<Env> {
  private readonly postOffice = new PostOffice({ iceServers: iceServerSource(readConfig(this.env)) })

  answer(request: PostRequest, address: string): Promise<PostAnswer> {
    return this.postOffice.answer(request, address)
  }
}

export default {
  async fetch(request, _env, ctx): Promise<Response> {
    const asked = new URL(request.url)
    if (asked.pathname === NEW_ROOM_PATH) return newRoom(request, asked.origin)
    if (asked.pathname !== SIGNALING_PATH) return new Response(null, { status: 404 })
    const everyone = ctx.exports.Signaling.getByName(EVERYONE)
    const address = request.headers.get('cf-connecting-ip') ?? ADDRESS_NOT_KNOWN
    return answerSignaling(request, address, (asked, from) => everyone.answer(asked, from))
  },
} satisfies ExportedHandler<Env>

function newRoom(request: Request, origin: string): Response {
  const answer = answerNewRoom({ method: request.method, accept: request.headers.get('accept') ?? '', origin })
  return new Response(answer.body || null, { status: answer.status, headers: answer.headers })
}
