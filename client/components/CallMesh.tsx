import { meshOf } from './callPictures.ts'

export function CallMesh({ myLinksRelayed }: { myLinksRelayed: (boolean | null)[] }) {
  const { nodes, links } = meshOf(myLinksRelayed)
  return (
    <svg class="mesh" viewBox="0 0 100 100" role="img" aria-label={`${nodes.length} people, each connected to everyone else`}>
      {links.map(({ from, to, mine, relayed }) => (
        <line
          key={`${from.x},${from.y}-${to.x},${to.y}`}
          class={[mine ? 'mine' : '', relayed ? 'relayed' : ''].join(' ').trim() || undefined}
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
        />
      ))}
      {nodes.map(({ x, y, me }) => (
        <circle key={`${x},${y}`} class={me ? 'me' : undefined} cx={x} cy={y} r={me ? 4 : 3} />
      ))}
    </svg>
  )
}
