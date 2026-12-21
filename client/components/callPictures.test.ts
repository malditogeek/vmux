import { describe, expect, it } from 'vitest'
import { meshOf, rateBetween, traceOf, withReading, MINUTE_OF_READINGS } from './callPictures.ts'

describe('the mesh of a call', () => {
  it('puts me on top and everyone else around a circle', () => {
    const { nodes } = meshOf([false, false, false])
    expect(nodes).toHaveLength(4)
    expect(nodes[0]).toEqual({ x: 50, y: 10, me: true })
    expect(nodes.slice(1).every((node) => !node.me)).toBe(true)
    expect(nodes[2]?.x).toBeCloseTo(50)
    expect(nodes[2]?.y).toBeCloseTo(90)
  })

  it('connects everyone to everyone, marking which links are mine and which are relayed', () => {
    const { links } = meshOf([false, true, null])
    expect(links).toHaveLength(6)
    expect(links.filter((link) => link.mine).map((link) => link.relayed)).toEqual([false, true, false])
    expect(links.filter((link) => !link.mine).every((link) => !link.relayed)).toBe(true)
  })
})

describe('traffic over the last minute', () => {
  const earlier = new Map([['bob', { bytesSent: 1000, bytesReceived: 2000 }]])

  it('measures bits per second from what each connection sent and received since the last reading', () => {
    const later = [
      { id: 'bob', bytesSent: 3000, bytesReceived: 2500 },
      { id: 'cy', bytesSent: 9000, bytesReceived: 9000 },
    ]
    expect(rateBetween(earlier, later, 2)).toEqual({ sent: 8000, received: 2000 })
  })

  it('reads nothing when no time has passed', () => {
    expect(rateBetween(earlier, [{ id: 'bob', bytesSent: 3000, bytesReceived: 2500 }], 0)).toBeNull()
  })

  it('keeps one minute of readings', () => {
    let readings: { sent: number; received: number }[] = []
    for (let second = 0; second < MINUTE_OF_READINGS + 5; second += 1) readings = withReading(readings, { sent: second, received: 0 })
    expect(readings).toHaveLength(MINUTE_OF_READINGS)
    expect(readings[0]?.sent).toBe(5)
  })

  it('draws the latest reading at the right edge, scaled to the busiest moment', () => {
    const trace = traceOf([1000, 2000, 500], 2000)
    expect(trace).toBe(`${100 - 2 * (100 / (MINUTE_OF_READINGS - 1))},20 ${100 - 100 / (MINUTE_OF_READINGS - 1)},0 100,30`.replace(/(\d+\.\d+)/g, (n) => String(Number(Number(n).toFixed(2)))))
  })
})
