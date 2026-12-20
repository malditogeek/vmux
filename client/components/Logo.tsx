export function Logo({ drawsItself = false }: { drawsItself?: boolean }) {
  return (
    <svg class={drawsItself ? 'logo draws-itself' : 'logo'} viewBox="0 0 352 72" role="img" aria-label="vmux" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" stroke-linejoin="miter">
      <polyline points="2,3 70,69 137,3 175,40 213,3 281,69 349,3" pathLength="1" />
      <polyline points="281,3 349,69" pathLength="1" />
    </svg>
  )
}
