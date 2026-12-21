import { createReadStream, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { isRoomPath, NEW_ROOM_PATH } from '../shared/roomName.ts'
import { answerNewRoom } from './newRoom.ts'
import { FAQ_PATH } from '../shared/site.ts'
import { FAQ_PAGE, NOT_FOUND_PAGE, ROOM_PAGE } from './pages.ts'
import { PAGE_SECURITY_HEADERS } from './securityHeaders.ts'
import { contentTypeOf, pathOf, resolveStaticPath } from './staticFiles.ts'

export function createHttpServer(distDir: string): Server {
  return createServer((request, response) => {
    const path = pathOf(request.url ?? '/')
    if (path === NEW_ROOM_PATH) return sendNewRoom(request, response)
    if (request.method !== 'GET' && request.method !== 'HEAD') return respond(response, 405)
    const file = resolveStaticPath(distDir, path)
    if (file && isFile(file)) return sendFile(response, file, 200)
    if (path === FAQ_PATH) return sendFile(response, join(distDir, FAQ_PAGE), 200)
    if (isRoomPath(path)) return sendFile(response, join(distDir, ROOM_PAGE), 200)
    sendFile(response, join(distDir, NOT_FOUND_PAGE), 404)
  })
}

export function sendNewRoom(request: IncomingMessage, response: ServerResponse): void {
  const answer = answerNewRoom({
    method: request.method ?? 'GET',
    accept: request.headers.accept ?? '',
    origin: `http://${request.headers.host ?? 'localhost'}`,
  })
  response.writeHead(answer.status, answer.headers).end(answer.body)
}

function sendFile(response: ServerResponse, file: string, status: number): void {
  createReadStream(file)
    .once('open', () => response.writeHead(status, { ...PAGE_SECURITY_HEADERS, 'content-type': contentTypeOf(file) }))
    .once('error', () => (response.headersSent ? response.destroy() : respond(response, 404)))
    .pipe(response)
}

function respond(response: ServerResponse, status: number): void {
  response.writeHead(status).end()
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}
