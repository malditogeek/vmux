import { connect, type AddressInfo } from 'node:net'
import type { Server } from 'node:http'

export type HandmadeUpgrade = { status: number; hangUp(): void }

export function upgradeByHand(server: Server, path: string, origin?: string): Promise<HandmadeUpgrade> {
  const { port } = server.address() as AddressInfo
  const socket = connect({ port, host: '127.0.0.1', allowHalfOpen: true })
  const request = [
    `GET ${path} HTTP/1.1`,
    `Host: 127.0.0.1:${port}`,
    ...(origin === undefined ? [] : [`Origin: ${origin}`]),
    'Connection: Upgrade',
    'Upgrade: websocket',
    'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
    'Sec-WebSocket-Version: 13',
    '',
    '',
  ]
  socket.write(request.join('\r\n'))
  return new Promise((resolve, reject) => {
    socket.once('data', (answer) => resolve({ status: Number(answer.toString().split(' ')[1]), hangUp: () => socket.destroy() }))
    socket.once('error', reject)
  })
}

export function openConnectionsOf(server: Server): Promise<number> {
  return new Promise((resolve, reject) => server.getConnections((error, count) => (error ? reject(error) : resolve(count))))
}
