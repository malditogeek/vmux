import { computed, signal, type ReadonlySignal, type Signal } from '@preact/signals'
import type { Showing } from '../../shared/peerMessages.ts'
import type { PersonId } from '../../shared/personId.ts'

export type ChatLine = { mine: boolean; author: string; text: string }

export type SafetyCheck = { outcome: 'pending' } | { outcome: 'agreed'; code: string } | { outcome: 'failed' }

export type Person = {
  id: PersonId
  name: Signal<string | null>
  connected: Signal<boolean>
  reachable: Signal<boolean>
  streams: Signal<MediaStream[]>
  showing: Signal<Showing>
  screensSoFar: Signal<string[]>
  remoteStream: ReadonlySignal<MediaStream | null>
  screen: ReadonlySignal<MediaStream | null>
  safetyCheck: Signal<SafetyCheck>
  still: Signal<Blob | null>
  speaking: Signal<boolean>
}

export const NAME_NOT_KNOWN_YET = '····'
export const SCREENS_REMEMBERED = 16

const SHOWN_UNTIL_THEY_SAY: Showing = { camera: true, stills: false, screen: null }

export function createPerson(id: PersonId): Person {
  const streams = signal<MediaStream[]>([])
  const showing = signal<Showing>(SHOWN_UNTIL_THEY_SAY)
  const screensSoFar = signal<string[]>([])
  return {
    id,
    name: signal(null),
    connected: signal(false),
    reachable: signal(true),
    streams,
    showing,
    screensSoFar,
    remoteStream: computed(() => streams.value.find((stream) => !screensSoFar.value.includes(stream.id)) ?? null),
    screen: computed(() => streams.value.find((stream) => stream.id === showing.value.screen) ?? null),
    safetyCheck: signal<SafetyCheck>({ outcome: 'pending' }),
    still: signal<Blob | null>(null),
    speaking: signal(false),
  }
}

export function receiveStream(person: Person, stream: MediaStream): void {
  if (!person.streams.value.includes(stream)) person.streams.value = [...person.streams.value, stream]
}

export function learnWhatTheyShow(person: Person, showing: Showing): void {
  person.showing.value = showing
  if (showing.screen) person.screensSoFar.value = [...person.screensSoFar.value, showing.screen].slice(-SCREENS_REMEMBERED)
}
