import { describe, expect, it } from 'vitest'
import { asMediaStream, FakeMediaStream } from '../testing/fakeRtc.ts'
import { createPerson, learnWhatTheyShow, receiveStream, SCREENS_REMEMBERED } from './person.ts'

const stream = (name: string) => asMediaStream(new FakeMediaStream(name, ['video']))
const someone = () => createPerson('p1')

describe('a person in the room', () => {
  it('shows nothing before any stream arrives', () => {
    const person = someone()
    expect(person.remoteStream.value).toBeNull()
    expect(person.screen.value).toBeNull()
  })

  it('is taken to show their camera until they say otherwise', () => {
    const person = someone()
    const camera = stream('cam')
    receiveStream(person, camera)
    expect(person.showing.value.camera).toBe(true)
    expect(person.remoteStream.value).toBe(camera)
    expect(person.screen.value).toBeNull()
  })

  it('shows the stream they name as their screen next to their camera', () => {
    const person = someone()
    const camera = stream('cam')
    const screen = stream('screen')
    receiveStream(person, camera)
    receiveStream(person, screen)
    learnWhatTheyShow(person, { camera: true, stills: false, screen: 'screen' })
    expect(person.remoteStream.value).toBe(camera)
    expect(person.screen.value).toBe(screen)
  })

  it('shows their screen whether they name it before or after it arrives', () => {
    const person = someone()
    const screen = stream('screen')
    learnWhatTheyShow(person, { camera: false, stills: false, screen: 'screen' })
    expect(person.screen.value).toBeNull()
    receiveStream(person, screen)
    expect(person.screen.value).toBe(screen)
    expect(person.remoteStream.value).toBeNull()
  })

  it('never takes a screen they stopped sharing for their camera', () => {
    const person = someone()
    const screen = stream('screen')
    const camera = stream('cam')
    receiveStream(person, screen)
    learnWhatTheyShow(person, { camera: false, stills: false, screen: 'screen' })
    learnWhatTheyShow(person, { camera: false, stills: false, screen: null })
    expect(person.screen.value).toBeNull()
    expect(person.remoteStream.value).toBeNull()
    receiveStream(person, camera)
    expect(person.remoteStream.value).toBe(camera)
  })

  it('counts a stream once however often it arrives', () => {
    const person = someone()
    const camera = stream('cam')
    receiveStream(person, camera)
    receiveStream(person, camera)
    expect(person.streams.value).toEqual([camera])
  })

  it('remembers only so many screens, however many they name', () => {
    const person = someone()
    for (let screen = 0; screen < SCREENS_REMEMBERED * 2; screen += 1) learnWhatTheyShow(person, { camera: true, stills: false, screen: `screen-${screen}` })
    expect(person.screensSoFar.value).toHaveLength(SCREENS_REMEMBERED)
    expect(person.screensSoFar.value.at(-1)).toBe(`screen-${SCREENS_REMEMBERED * 2 - 1}`)
  })

  it('can be reached until a connection says otherwise', () => {
    expect(someone().reachable.value).toBe(true)
  })
})
