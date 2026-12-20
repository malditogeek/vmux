import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'
import { parseClientMessage, type ServerMessage } from '../shared/messages.ts'
import { Admission, type AdmissionLimits, type AdmissionOutcome } from './admission.ts'
import { clientAddressOf } from './clientAddress.ts'
import type { IceServerSource } from './iceServers.ts'
import { MessageBudget } from '../shared/messageBudget.ts'
import { Switchboard } from './switchboard.ts'

const SIGNALING_PATH = '/ws'
const MAX_FRAME_BYTES = 64 * 1024
const HEARTBEAT_MS = 25_000
const REPLACED_CLOSE_CODE = 4000
const FOREIGN_ORIGIN = '403 Forbidden'
const NOT_SIGNALING = '404 Not Found'
const REFUSALS: Record<Exclude<AdmissionOutcome, 'admitted'>, string> = {
  addressFull: '429 Too Many Requests',
  serverFull: '503 Service Unavailable',
}

export type Signaling = { close(): Promise<void> }

export type SignalingLimits = AdmissionLimits & { helloDeadlineMs: number; messagesPerSecond: number; unreadBytes: number }

export type Schedule = (task: () => void, delayMs: number) => () => void

export type SignalingOptions = {
  iceServers: IceServerSource
  log?: (line: string) => void
  limits?: SignalingLimits
  answersEveryUpgrade?: boolean
  now?: () => number
  schedule?: Schedule
}

export const DEFAULT_LIMITS: SignalingLimits = { helloDeadlineMs: 10_000, connections: 200, connectionsPerAddress: 12, messagesPerSecond: 300, unreadBytes: 1024 * 1024 }

const scheduleWithTimer: Schedule = (task, delayMs) => {
  const timer = setTimeout(task, delayMs)
  timer.unref()
  return () => clearTimeout(timer)
}

export function attachSignaling(httpServer: Server, options: SignalingOptions): Signaling {
  const limits = options.limits ?? DEFAULT_LIMITS
  const now = options.now ?? Date.now
  const schedule = options.schedule ?? scheduleWithTimer
  const admission = new Admission(limits)
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES })
  const alive = new WeakSet<WebSocket>()

  const sendToSomeoneWhoReads = (socket: WebSocket, message: ServerMessage) => {
    if (socket.bufferedAmount > limits.unreadBytes) socket.terminate()
    else socket.send(JSON.stringify(message))
  }

  const switchboard = new Switchboard<WebSocket>({
    iceServers: options.iceServers,
    ...(options.log && { log: options.log }),
    line: { send: sendToSomeoneWhoReads, close: (socket) => socket.close(REPLACED_CLOSE_CODE, 'replaced') },
  })

  const closeUnlessGreeted = (socket: WebSocket) => {
    if (!switchboard.hasGreeted(socket)) socket.terminate()
  }

  sockets.on('connection', (socket) => {
    const budget = new MessageBudget(limits.messagesPerSecond, now)
    const stopWaitingForHello = schedule(() => closeUnlessGreeted(socket), limits.helloDeadlineMs)
    alive.add(socket)
    socket.on('pong', () => alive.add(socket))
    socket.on('message', (data: RawData, isBinary: boolean) => {
      if (!budget.spend()) return socket.terminate()
      if (isBinary) return
      const message = parseClientMessage(data.toString())
      if (message) switchboard.receive(socket, message).catch(() => socket.terminate())
    })
    socket.on('close', () => {
      stopWaitingForHello()
      switchboard.disconnect(socket)
    })
    socket.on('error', () => socket.terminate())
  })

  const onUpgrade = (request: IncomingMessage, stream: Duplex, head: Buffer) => {
    if (pathOf(request) !== SIGNALING_PATH) return options.answersEveryUpgrade ? refuse(stream, NOT_SIGNALING) : undefined
    if (!isFromOurOwnPage(request)) return refuse(stream, FOREIGN_ORIGIN)
    const address = clientAddressOf(request)
    const outcome = admission.admit(address)
    if (outcome !== 'admitted') return refuse(stream, REFUSALS[outcome])
    stream.once('close', () => admission.release(address))
    sockets.handleUpgrade(request, stream, head, (socket) => sockets.emit('connection', socket, request))
  }
  httpServer.on('upgrade', onUpgrade)

  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.has(socket)) socket.terminate()
      alive.delete(socket)
      socket.ping()
    }
  }, HEARTBEAT_MS)
  heartbeat.unref()

  return {
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(heartbeat)
        httpServer.off('upgrade', onUpgrade)
        sockets.clients.forEach((socket) => socket.terminate())
        sockets.close(() => resolve())
      }),
  }
}

function pathOf(request: IncomingMessage): string {
  return new URL(request.url ?? '/', 'http://localhost').pathname
}

function isFromOurOwnPage(request: IncomingMessage): boolean {
  const { origin, host } = request.headers
  return origin !== undefined && host !== undefined && hostOf(origin) === host.toLowerCase()
}

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host
  } catch {
    return null
  }
}

function refuse(stream: Duplex, status: string): void {
  stream.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`, () => stream.destroy())
}
