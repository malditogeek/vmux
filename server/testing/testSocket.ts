import WebSocket from 'ws'
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { parseServerMessage, type ClientMessage, type ServerMessage } from '../../shared/messages.ts'

export class TestSocket {
  private readonly received: ServerMessage[] = []
  private readonly waiters: Array<() => void> = []
  readonly closed: Promise<number>
  private readonly socket: WebSocket

  private constructor(socket: WebSocket) {
    this.socket = socket
    socket.on('message', (data) => {
      const message = parseServerMessage(data.toString())
      if (message) this.received.push(message)
      this.waiters.splice(0).forEach((wake) => wake())
    })
    this.closed = new Promise((resolve) => socket.on('close', (code) => resolve(code)))
  }

  static async connect(server: Server, headers: Record<string, string> = {}): Promise<TestSocket> {
    const socket = openSocket(server, headers)
    await new Promise((resolve, reject) => {
      socket.once('open', resolve)
      socket.once('error', reject)
    })
    return new TestSocket(socket)
  }

  static refusal(server: Server, headers: Record<string, string> = {}): Promise<number> {
    const socket = openSocket(server, headers)
    return new Promise((resolve, reject) => {
      socket.once('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0))
      socket.once('open', () => {
        socket.close()
        reject(new Error('the socket was accepted'))
      })
      socket.once('error', reject)
    })
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message))
  }

  sendRaw(data: string): void {
    this.socket.send(data)
  }

  stopReading(): void {
    this.socket.pause()
  }

  close(): void {
    this.socket.close()
  }

  async first(): Promise<ServerMessage> {
    while (this.received.length === 0) await new Promise<void>((wake) => this.waiters.push(wake))
    return this.received.shift() as ServerMessage
  }

  async next<T extends ServerMessage['type']>(type: T): Promise<Extract<ServerMessage, { type: T }>> {
    for (;;) {
      const index = this.received.findIndex((message) => message.type === type)
      if (index >= 0) return this.received.splice(index, 1)[0] as Extract<ServerMessage, { type: T }>
      await new Promise<void>((wake) => this.waiters.push(wake))
    }
  }
}

function openSocket(server: Server, headers: Record<string, string>): WebSocket {
  const { port } = server.address() as AddressInfo
  const host = `127.0.0.1:${port}`
  return new WebSocket(`ws://${host}/ws`, { headers: { origin: `http://${host}`, ...headers } })
}
