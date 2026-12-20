import { MAX_REQUEST_BYTES, parsePostRequest, type PostAnswer, type PostRequest } from '../shared/postSignaling.ts'

export type AskPostOffice = (request: PostRequest, address: string) => Promise<PostAnswer>

const REFUSALS: Record<Exclude<PostAnswer['outcome'], 'opened' | 'collected' | 'done'>, number> = {
  gone: 410,
  addressFull: 429,
  serverFull: 503,
}

export async function answerSignaling(request: Request, address: string, ask: AskPostOffice): Promise<Response> {
  if (request.method !== 'POST') return refuse(405)
  if (!isFromOurOwnPage(request)) return refuse(403)
  const body = await textWithin(request, MAX_REQUEST_BYTES)
  if (body === null) return refuse(413)
  const understood = parsePostRequest(body)
  if (!understood) return refuse(400)
  return respond(await ask(understood, address))
}

async function textWithin(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return ''
  const decoder = new TextDecoder()
  let text = ''
  let bytes = 0
  for await (const chunk of request.body) {
    bytes += chunk.byteLength
    if (bytes > maxBytes) return null
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

function respond(answer: PostAnswer): Response {
  switch (answer.outcome) {
    case 'opened':
      return reply({ mailbox: answer.mailbox })
    case 'collected':
      return reply({ frames: answer.frames })
    case 'done':
      return reply({})
    default:
      return refuse(REFUSALS[answer.outcome])
  }
}

function reply(body: object): Response {
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

function refuse(status: number): Response {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

function isFromOurOwnPage(request: Request): boolean {
  const origin = request.headers.get('origin')
  return origin !== null && hostOf(origin) === new URL(request.url).host
}

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host
  } catch {
    return null
  }
}
