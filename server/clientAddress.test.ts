import { describe, expect, it } from 'vitest'
import { clientAddressOf } from './clientAddress.ts'

const request = (forwardedFor: string | string[] | undefined, remoteAddress: string | undefined) => ({
  headers: { 'x-forwarded-for': forwardedFor },
  socket: { remoteAddress },
})

describe('client address', () => {
  it('is the address of the connection when nothing was forwarded', () => {
    expect(clientAddressOf(request(undefined, '10.0.0.7'))).toBe('10.0.0.7')
  })

  it('is the last forwarded address, the one the edge itself saw', () => {
    expect(clientAddressOf(request('6.6.6.6, 203.0.113.9', '10.0.0.7'))).toBe('203.0.113.9')
  })

  it('reads the last of several forwarded headers', () => {
    expect(clientAddressOf(request(['6.6.6.6', '7.7.7.7, 203.0.113.9 '], '10.0.0.7'))).toBe('203.0.113.9')
  })

  it('falls back to the connection when the forwarded header is empty', () => {
    expect(clientAddressOf(request(' , ', '10.0.0.7'))).toBe('10.0.0.7')
  })

  it('still names something when the connection has no address', () => {
    expect(clientAddressOf(request(undefined, undefined))).toBe('unknown')
  })
})
