import { describe, expect, it } from 'vitest'
import { NOBODY_PICKED_YET, pickTile, tileInSpotlight, watchScreens, type Spotlight } from './spotlight.ts'

const tiles = ['me', 'ana', 'ana-screen', 'bob', 'bob-screen']
const sharing = (spotlight: Spotlight, ...screens: string[]) => watchScreens(spotlight, screens)
const lit = (spotlight: Spotlight, present = tiles) => tileInSpotlight(spotlight, present)

describe('the spotlight', () => {
  it('is on nobody while nobody shares a screen', () => {
    expect(lit(NOBODY_PICKED_YET)).toBeNull()
  })

  it('goes to a screen when it is shared', () => {
    expect(lit(sharing(NOBODY_PICKED_YET, 'ana-screen'))).toBe('ana-screen')
  })

  it('goes to the newest of two screens', () => {
    const anaShares = sharing(NOBODY_PICKED_YET, 'ana-screen')
    expect(lit(sharing(anaShares, 'ana-screen', 'bob-screen'))).toBe('bob-screen')
    const bobShares = sharing(NOBODY_PICKED_YET, 'bob-screen')
    expect(lit(sharing(bobShares, 'ana-screen', 'bob-screen'))).toBe('ana-screen')
  })

  it('goes to the screen that is left when the one it was on stops', () => {
    const both = sharing(sharing(NOBODY_PICKED_YET, 'ana-screen'), 'ana-screen', 'bob-screen')
    const onlyAna = sharing(both, 'ana-screen')
    expect(lit(onlyAna, ['me', 'ana', 'ana-screen', 'bob'])).toBe('ana-screen')
  })

  it('is on nobody again once the last screen stops', () => {
    const stopped = sharing(sharing(NOBODY_PICKED_YET, 'ana-screen'))
    expect(lit(stopped, ['me', 'ana', 'bob'])).toBeNull()
  })

  it('goes to the tile I pick, a face included, even while a screen is shared', () => {
    const anaShares = sharing(NOBODY_PICKED_YET, 'ana-screen')
    expect(lit(pickTile(anaShares, 'bob', lit(anaShares)))).toBe('bob')
  })

  it('goes off when I pick the tile it is on, and stays off while the same screens are shared', () => {
    const anaShares = sharing(NOBODY_PICKED_YET, 'ana-screen')
    const off = pickTile(anaShares, 'ana-screen', lit(anaShares))
    expect(lit(off)).toBeNull()
    expect(lit(sharing(off, 'ana-screen'))).toBeNull()
  })

  it('goes to a screen shared after I picked something else', () => {
    const anaShares = sharing(NOBODY_PICKED_YET, 'ana-screen')
    const off = pickTile(anaShares, 'ana-screen', lit(anaShares))
    expect(lit(sharing(off, 'ana-screen', 'bob-screen'))).toBe('bob-screen')
    const onBob = pickTile(anaShares, 'bob', lit(anaShares))
    expect(lit(sharing(onBob, 'ana-screen', 'bob-screen'))).toBe('bob-screen')
  })

  it('goes back to a shared screen when the person I picked leaves, or to nobody', () => {
    const onBob = pickTile(sharing(NOBODY_PICKED_YET, 'ana-screen'), 'bob', 'ana-screen')
    expect(lit(onBob, ['me', 'ana', 'ana-screen'])).toBe('ana-screen')
    expect(lit(pickTile(NOBODY_PICKED_YET, 'bob', null), ['me', 'ana', 'cleo'])).toBeNull()
  })

  it('is on nobody while there are fewer than three tiles', () => {
    expect(lit(sharing(NOBODY_PICKED_YET, 'my-screen'), ['me', 'my-screen'])).toBeNull()
    expect(lit(pickTile(NOBODY_PICKED_YET, 'ana', null), ['me', 'ana'])).toBeNull()
  })

  it('stays the same object while the screens stay the same, so nothing redraws', () => {
    const anaShares = sharing(NOBODY_PICKED_YET, 'ana-screen')
    expect(sharing(anaShares, 'ana-screen')).toBe(anaShares)
    expect(sharing(NOBODY_PICKED_YET)).toBe(NOBODY_PICKED_YET)
  })
})
