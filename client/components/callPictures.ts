export type MeshNode = { x: number; y: number; me: boolean }
export type MeshLink = { from: MeshNode; to: MeshNode; mine: boolean; relayed: boolean }
export type Rate = { sent: number; received: number }
export type Traffic = { bytesSent: number; bytesReceived: number }

export const MINUTE_OF_READINGS = 60
export const TRACE_WIDTH = 100
export const TRACE_HEIGHT = 40

const CENTRE = 50
const RADIUS = 40
const BITS_PER_BYTE = 8
const PRECISION = 100

export function meshOf(myLinksRelayed: (boolean | null)[]): { nodes: MeshNode[]; links: MeshLink[] } {
  const count = myLinksRelayed.length + 1
  const nodes = Array.from({ length: count }, (_, index) => nodeAt(index, count))
  const links = nodes.flatMap((from, index) =>
    nodes.slice(index + 1).map((to, offset) => {
      const mine = index === 0
      return { from, to, mine, relayed: mine && myLinksRelayed[offset] === true }
    }),
  )
  return { nodes, links }
}

function nodeAt(index: number, count: number): MeshNode {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count
  return { x: rounded(CENTRE + RADIUS * Math.cos(angle)), y: rounded(CENTRE + RADIUS * Math.sin(angle)), me: index === 0 }
}

export function rateBetween(earlier: Map<string, Traffic>, later: (Traffic & { id: string })[], seconds: number): Rate | null {
  if (seconds <= 0) return null
  const grown = later.flatMap(({ id, bytesSent, bytesReceived }) => {
    const before = earlier.get(id)
    return before ? [{ sent: Math.max(0, bytesSent - before.bytesSent), received: Math.max(0, bytesReceived - before.bytesReceived) }] : []
  })
  const sum = (pick: (rate: Rate) => number) => grown.reduce((total, rate) => total + pick(rate), 0)
  return { sent: (sum((rate) => rate.sent) * BITS_PER_BYTE) / seconds, received: (sum((rate) => rate.received) * BITS_PER_BYTE) / seconds }
}

export function withReading(readings: Rate[], latest: Rate): Rate[] {
  return [...readings, latest].slice(-MINUTE_OF_READINGS)
}

export function traceOf(values: number[], busiest: number): string {
  const step = TRACE_WIDTH / (MINUTE_OF_READINGS - 1)
  const first = MINUTE_OF_READINGS - values.length
  return values
    .map((value, index) => `${rounded((first + index) * step)},${rounded(TRACE_HEIGHT - (value / Math.max(busiest, 1)) * TRACE_HEIGHT)}`)
    .join(' ')
}

function rounded(value: number): number {
  return Math.round(value * PRECISION) / PRECISION
}
