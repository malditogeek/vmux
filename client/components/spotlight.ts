import { useState } from 'preact/hooks'

type Pick = { kind: 'whoeverShares' } | { kind: 'nobody' } | { kind: 'tile'; tile: string }

export type Spotlight = { pick: Pick; screens: string[] }

export type Enlarge = { on: boolean; toggle: () => void }

export const NOBODY_PICKED_YET: Spotlight = { pick: { kind: 'whoeverShares' }, screens: [] }

const FEWEST_TILES_WORTH_A_SPOTLIGHT = 3

export function watchScreens(spotlight: Spotlight, screens: string[]): Spotlight {
  if (sameScreens(spotlight.screens, screens)) return spotlight
  const newest = screens.filter((screen) => !spotlight.screens.includes(screen)).at(-1)
  return { pick: newest ? { kind: 'tile', tile: newest } : spotlight.pick, screens }
}

export function pickTile(spotlight: Spotlight, tile: string, lit: string | null): Spotlight {
  return { ...spotlight, pick: tile === lit ? { kind: 'nobody' } : { kind: 'tile', tile } }
}

export function tileInSpotlight({ pick, screens }: Spotlight, tiles: string[]): string | null {
  if (tiles.length < FEWEST_TILES_WORTH_A_SPOTLIGHT || pick.kind === 'nobody') return null
  if (pick.kind === 'tile' && tiles.includes(pick.tile)) return pick.tile
  return screens.at(-1) ?? null
}

export function useSpotlight(tiles: string[], screens: string[]): { lit: string | null; enlarge: (tile: string) => Enlarge | undefined } {
  const [remembered, remember] = useState(NOBODY_PICKED_YET)
  const spotlight = watchScreens(remembered, screens)
  if (spotlight !== remembered) remember(spotlight)
  const lit = tileInSpotlight(spotlight, tiles)
  const enlarge = (tile: string) => ({ on: tile === lit, toggle: () => remember(pickTile(spotlight, tile, lit)) })
  return { lit, enlarge: tiles.length < FEWEST_TILES_WORTH_A_SPOTLIGHT ? () => undefined : enlarge }
}

function sameScreens(before: string[], now: string[]): boolean {
  return before.length === now.length && now.every((screen) => before.includes(screen))
}
