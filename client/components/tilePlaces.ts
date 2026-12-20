export type Area = { left: number; top: number; width: number; height: number }
export type PlaceOnStage = { wide: Area; tall: Area }
export type TilePlace = PlaceOnStage | 'corner'
export type TilePlaces = { mine: TilePlace; theirs: TilePlace[] }

const WHOLE_STAGE: PlaceOnStage = { wide: equalAreas(1, 1)[0]!, tall: equalAreas(1, 1)[0]! }
const TALL_COLUMNS = 2

const WIDTH_BESIDE_SPOTLIGHT = 0.25
const TALLEST_BESIDE_SPOTLIGHT = 1 / 3
const ROW_BELOW_SPOTLIGHT = 0.25
const MOST_BELOW_SPOTLIGHT = 0.5

export function placeTiles(others: number, spotlight: number | null = null): TilePlaces {
  if (others === 0) return { mine: WHOLE_STAGE, theirs: [] }
  if (others === 1) return { mine: 'corner', theirs: [WHOLE_STAGE] }
  const [mine, ...theirs] = spotlight === null ? sharedEqually(others + 1) : aroundSpotlight(others + 1, spotlight)
  return { mine: mine!, theirs }
}

export function placeProperties(place: TilePlace): Record<string, string> {
  if (place === 'corner') return {}
  return { ...areaProperties('wide', place.wide), ...areaProperties('tall', place.tall) }
}

function sharedEqually(tiles: number): PlaceOnStage[] {
  const wide = equalAreas(tiles, Math.ceil(Math.sqrt(tiles)))
  const tall = equalAreas(tiles, TALL_COLUMNS)
  return wide.map((area, tile) => ({ wide: area, tall: tall[tile]! }))
}

function aroundSpotlight(tiles: number, spotlight: number): PlaceOnStage[] {
  const wide = besideSpotlight(tiles - 1)
  const tall = belowSpotlight(tiles - 1)
  const lit = { wide: wide.spotlight, tall: tall.spotlight }
  const rest = wide.rest.map((area, tile) => ({ wide: area, tall: tall.rest[tile]! }))
  return [...rest.slice(0, spotlight), lit, ...rest.slice(spotlight)]
}

function besideSpotlight(rest: number): { spotlight: Area; rest: Area[] } {
  const column = { left: 1 - WIDTH_BESIDE_SPOTLIGHT, top: 0, width: WIDTH_BESIDE_SPOTLIGHT, height: Math.min(1, rest * TALLEST_BESIDE_SPOTLIGHT) }
  return { spotlight: { left: 0, top: 0, width: column.left, height: 1 }, rest: equalAreas(rest, 1).map((area) => within(column, area)) }
}

function belowSpotlight(rest: number): { spotlight: Area; rest: Area[] } {
  const height = Math.min(MOST_BELOW_SPOTLIGHT, Math.ceil(rest / TALL_COLUMNS) * ROW_BELOW_SPOTLIGHT)
  const rows = { left: 0, top: 1 - height, width: 1, height }
  return { spotlight: { left: 0, top: 0, width: 1, height: rows.top }, rest: equalAreas(rest, TALL_COLUMNS).map((area) => within(rows, area)) }
}

function within(region: Area, area: Area): Area {
  return {
    left: region.left + area.left * region.width,
    top: region.top + area.top * region.height,
    width: area.width * region.width,
    height: area.height * region.height,
  }
}

function equalAreas(tiles: number, columns: number): Area[] {
  const rows = Math.ceil(tiles / columns)
  return Array.from({ length: tiles }, (_, tile) => {
    const row = Math.floor(tile / columns)
    const tilesInRow = Math.min(columns, tiles - row * columns)
    const column = (tile % columns) + (columns - tilesInRow) / 2
    return { left: column / columns, top: row / rows, width: 1 / columns, height: 1 / rows }
  })
}

function areaProperties(shape: 'wide' | 'tall', area: Area): Record<string, string> {
  return {
    [`--${shape}-left`]: percent(area.left),
    [`--${shape}-top`]: percent(area.top),
    [`--${shape}-width`]: percent(area.width),
    [`--${shape}-height`]: percent(area.height),
  }
}

function percent(share: number): string {
  return `${share * 100}%`
}
