import { describe, expect, it } from 'vitest'
import { placeProperties, placeTiles, type Area } from './tilePlaces.ts'

const WHOLE_STAGE: Area = { left: 0, top: 0, width: 1, height: 1 }
const area = (left: number, top: number, width: number, height: number): Area => ({ left, top, width, height })

describe('placing tiles', () => {
  it('gives me the whole stage while I am alone', () => {
    expect(placeTiles(0)).toEqual({ mine: { wide: WHOLE_STAGE, tall: WHOLE_STAGE }, theirs: [] })
  })

  it('gives the other person the whole stage and puts me in the corner when we are two', () => {
    expect(placeTiles(1)).toEqual({ mine: 'corner', theirs: [{ wide: WHOLE_STAGE, tall: WHOLE_STAGE }] })
  })

  it('centres the third of three under the first two', () => {
    const { mine, theirs } = placeTiles(2)
    const wide = [mine, ...theirs].map((place) => (place === 'corner' ? null : place.wide))
    expect(wide).toEqual([area(0, 0, 0.5, 0.5), area(0.5, 0, 0.5, 0.5), area(0.25, 0.5, 0.5, 0.5)])
  })

  it('gives four people a quarter each on any screen', () => {
    const { mine, theirs } = placeTiles(3)
    const quarters = [area(0, 0, 0.5, 0.5), area(0.5, 0, 0.5, 0.5), area(0, 0.5, 0.5, 0.5), area(0.5, 0.5, 0.5, 0.5)]
    expect([mine, ...theirs]).toEqual(quarters.map((quarter) => ({ wide: quarter, tall: quarter })))
  })

  it('puts six people three across on a wide screen and two across on a tall one', () => {
    const { theirs } = placeTiles(5)
    const last = theirs[4]
    expect(last).toEqual({ wide: area(2 / 3, 0.5, 1 / 3, 0.5), tall: area(0.5, 2 / 3, 0.5, 1 / 3) })
  })

  it('never puts anybody in the corner once there are three', () => {
    for (const others of [2, 3, 4, 5]) expect(placeTiles(others).mine).not.toBe('corner')
  })

  it('gives everybody the same size', () => {
    for (const others of [2, 3, 4, 5]) {
      const { mine, theirs } = placeTiles(others)
      const sizes = [mine, ...theirs].map((place) => (place === 'corner' ? '' : `${place.wide.width}x${place.wide.height}`))
      expect(new Set(sizes).size).toBe(1)
    }
  })
})

describe('placing tiles around one in the spotlight', () => {
  const near = ({ left, top, width, height }: Area) => ({
    left: expect.closeTo(left),
    top: expect.closeTo(top),
    width: expect.closeTo(width),
    height: expect.closeTo(height),
  })
  const shapeOf = (shape: 'wide' | 'tall', others: number, spotlight: number) => {
    const { mine, theirs } = placeTiles(others, spotlight)
    return [mine, ...theirs].map((place) => (place === 'corner' ? null : place[shape]))
  }

  it('gives it three quarters of a wide screen, and stacks the rest beside it, a third of the height each', () => {
    expect(shapeOf('wide', 2, 2)).toEqual([near(area(0.75, 0, 0.25, 1 / 3)), near(area(0.75, 1 / 3, 0.25, 1 / 3)), near(area(0, 0, 0.75, 1))])
  })

  it('puts it on top of a tall screen, with the rest two across below it', () => {
    expect(shapeOf('tall', 2, 2)).toEqual([near(area(0, 0.75, 0.5, 0.25)), near(area(0.5, 0.75, 0.5, 0.25)), near(area(0, 0, 1, 0.75))])
  })

  it('works for any tile, mine too', () => {
    expect(shapeOf('wide', 2, 0)).toEqual([near(area(0, 0, 0.75, 1)), near(area(0.75, 0, 0.25, 1 / 3)), near(area(0.75, 1 / 3, 0.25, 1 / 3))])
  })

  it('squeezes the rest into the height of a wide screen when they are many', () => {
    const beside = shapeOf('wide', 6, 0).slice(1)
    expect(beside.map((place) => place?.height)).toEqual(Array.from({ length: 6 }, () => expect.closeTo(1 / 6)))
    expect(beside.at(-1)?.top).toBeCloseTo(5 / 6)
  })

  it('never gives it less than half of a tall screen', () => {
    const [spotlight, ...below] = shapeOf('tall', 5, 0)
    expect(spotlight).toEqual(near(area(0, 0, 1, 0.5)))
    expect(below.at(-1)).toEqual(near(area(0.25, 0.5 + 2 / 6, 0.5, 1 / 6)))
  })

  it('leaves two tiles as they are: one fills the stage, mine sits in the corner', () => {
    expect(placeTiles(1, 1)).toEqual(placeTiles(1))
    expect(placeTiles(1, 0)).toEqual(placeTiles(1))
  })
})

describe('place properties', () => {
  it('describes a place on the stage in percentages for both screen shapes', () => {
    const properties = placeProperties({ wide: area(0.5, 0, 0.5, 1), tall: area(0, 0.5, 1, 0.5) })
    expect(properties).toEqual({
      '--wide-left': '50%',
      '--wide-top': '0%',
      '--wide-width': '50%',
      '--wide-height': '100%',
      '--tall-left': '0%',
      '--tall-top': '50%',
      '--tall-width': '100%',
      '--tall-height': '50%',
    })
  })

  it('leaves the corner to the stylesheet', () => {
    expect(placeProperties('corner')).toEqual({})
  })
})
