import { signal } from '@preact/signals'
import { fireEvent, render, screen, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it } from 'vitest'
import { App, type AppEnvironment } from './app.tsx'
import { loadIdentity, saveIdentity } from './identity/identity.ts'
import type { InstallOffer } from './install/installOffer.ts'
import { loadHideAddress, saveHideAddress } from './rtc/addressPrivacy.ts'
import { loadVideoQuality, saveVideoQuality, type VideoQuality } from './rtc/videoQuality.ts'
import { fakeMicMeter } from './testing/fakeMicMeter.ts'
import { FakeStorage } from './testing/fakeStorage.ts'
import { ana, createFixture } from './testing/sessionFixture.ts'

const NEW_ROOM = 'kkkk-kkkk-kkkk'

function environment(storage = new FakeStorage(), installOffer: InstallOffer | null = null) {
  const fixture = createFixture()
  const startedWith: VideoQuality[] = []
  const startedHidingAddress: boolean[] = []
  const env: AppEnvironment = {
    storage,
    randomBytes: (count) => new Uint8Array(count).fill(10),
    origin: 'http://localhost:5000',
    copyText: async () => {},
    meter: fakeMicMeter().measure,
    startLiquid: () => () => {},
    installOffer: signal(installOffer),
    createSession: (identity, videoQuality, hideAddress) => {
      startedWith.push(videoQuality)
      startedHidingAddress.push(hideAddress)
      return fixture.offlineSessionFor(identity)
    },
  }
  return { env, fixture, storage, startedWith, startedHidingAddress }
}

function returning() {
  const storage = new FakeStorage()
  saveIdentity(storage, ana)
  return environment(storage)
}

describe('app', () => {
  beforeEach(() => history.replaceState(null, '', '/'))

  it('offers a first-time visitor the two options without asking for a name', () => {
    const { env } = environment()
    render(<App env={env} />)
    expect(screen.getByRole('button', { name: 'Start video call' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join video call' })).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('gives a first-time visitor a random four character name and remembers it', () => {
    const { env, storage } = environment()
    render(<App env={env} />)
    expect(loadIdentity(storage)?.name).toBe('KKKK')
  })

  it('starts a video chat in a new room, straight in without a lobby', async () => {
    const { env, fixture } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    await waitFor(() => expect(location.pathname).toBe(`/room/${NEW_ROOM}`))
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBe(NEW_ROOM))
    expect(screen.getByRole('heading', { name: NEW_ROOM })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
  })

  it('opens the questions and answers from the home screen, and starts a call from there in one click', async () => {
    const { env, fixture } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('link', { name: 'FAQ' }))
    await waitFor(() => expect(location.pathname).toBe('/faq'))
    expect(screen.getByRole('heading', { level: 2, name: 'How it works' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBe(NEW_ROOM))
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
  })

  it('joins a video chat by its ID through the lobby', async () => {
    const { env, fixture } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Join video call' }))
    fireEvent.input(screen.getByLabelText('Chat ID'), { target: { value: 'ABCD-EFGH-JKMN' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Join' }))
    await waitFor(() => expect(location.pathname).toBe('/room/abcd-efgh-jkmn'))
    await waitFor(() => expect(screen.getByRole('meter', { name: 'Microphone level' })).toBeTruthy())
    expect(fixture.hub.roomOf(ana)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    expect(fixture.hub.roomOf(ana)).toBe('abcd-efgh-jkmn')
  })

  it('shows the lobby to someone who opens a link', async () => {
    history.replaceState(null, '', '/room/abcd-efgh-jkmn')
    const { env } = environment()
    render(<App env={env} />)
    expect(await screen.findByRole('button', { name: 'Join' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit name: KKKK' })).toBeTruthy()
  })

  it('shows the lobby again after leaving a chat I started and coming back to it', async () => {
    const { env } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(location.pathname).toBe('/'))
    fireEvent.click(screen.getByRole('button', { name: 'Join video call' }))
    fireEvent.input(screen.getByLabelText('Chat ID'), { target: { value: NEW_ROOM } })
    fireEvent.submit(screen.getByRole('button', { name: 'Join' }))
    expect(await screen.findByRole('radiogroup', { name: 'Video quality' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join' })).toBeTruthy()
  })

  it('remembers a changed name', async () => {
    history.replaceState(null, '', '/room/abcd-efgh-jkmn')
    const { env, storage } = returning()
    render(<App env={env} />)
    fireEvent.click(await screen.findByRole('button', { name: `Edit name: ${ana.name}` }))
    fireEvent.input(screen.getByLabelText('Your name'), { target: { value: 'Ana Maria' } })
    fireEvent.submit(screen.getByLabelText('Your name'))
    await waitFor(() => expect(loadIdentity(storage)).toEqual({ ...ana, name: 'Ana Maria' }))
  })

  it('remembers the chosen video quality', async () => {
    history.replaceState(null, '', '/room/abcd-efgh-jkmn')
    const { env, storage } = returning()
    render(<App env={env} />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Low, 360p' }))
    await waitFor(() => expect(loadVideoQuality(storage)).toBe('low'))
  })

  it('starts with the video quality chosen last time', () => {
    const { env, storage, startedWith } = returning()
    saveVideoQuality(storage, 'low')
    render(<App env={env} />)
    expect(startedWith).toEqual(['low'])
  })

  it('remembers the choice to hide my address', async () => {
    history.replaceState(null, '', '/room/abcd-efgh-jkmn')
    const { env, storage, fixture } = returning()
    fixture.hub.iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }]
    render(<App env={env} />)
    fireEvent.click(await screen.findByRole('switch', { name: 'Hide my IP address' }))
    await waitFor(() => expect(loadHideAddress(storage)).toBe(true))
  })

  it('starts hiding my address when I chose that last time, and not otherwise', () => {
    const chosen = returning()
    saveHideAddress(chosen.storage, true)
    render(<App env={chosen.env} />)
    expect(chosen.startedHidingAddress).toEqual([true])
    const neverChosen = returning()
    render(<App env={neverChosen.env} />)
    expect(neverChosen.startedHidingAddress).toEqual([false])
  })

  it.each([['/'], ['/faq']])('keeps %s off the server, so opening it never pushes a call out of another tab', async (page) => {
    history.replaceState(null, '', page)
    const { env, fixture } = returning()
    render(<App env={env} />)
    await screen.findByRole('button', { name: 'Start video call' })
    expect(fixture.hub.isConnected(ana)).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('connects when a call page opens', async () => {
    history.replaceState(null, '', `/room/${NEW_ROOM}`)
    const { env, fixture } = returning()
    render(<App env={env} />)
    await waitFor(() => expect(fixture.hub.isConnected(ana)).toBe(true))
  })

  it('tells people on the home screen that they can hide their address, once a call has found the server has a relay', async () => {
    const { env, fixture } = returning()
    fixture.hub.iceServers = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }]
    render(<App env={env} />)
    expect(screen.getByText(/doesn't hide your IP address\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(screen.getByText(/doesn't hide your IP address unless you tell it to/)).toBeTruthy())
  })

  it('stops when vmux is opened in another tab', async () => {
    const { env, fixture } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    await screen.findByRole('button', { name: 'Leave' })
    fixture.hub.send(ana, { type: 'replaced' })
    await waitFor(() => expect(screen.getByText('vmux is open in another tab.')).toBeTruthy())
  })

  it('keeps one liquid canvas behind every screen', async () => {
    const { env, fixture } = returning()
    const flowing: HTMLCanvasElement[] = []
    env.startLiquid = (canvas) => {
      flowing.push(canvas)
      return () => {}
    }
    const { container } = render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    await screen.findByRole('button', { name: 'Leave' })
    fixture.hub.send(ana, { type: 'replaced' })
    await waitFor(() => expect(screen.getByText('vmux is open in another tab.')).toBeTruthy())
    expect(container.querySelectorAll('canvas.liquid')).toHaveLength(1)
    expect(flowing).toEqual([container.querySelector('canvas.liquid')])
  })

  it('tells people it is reconnecting while signaling is down', async () => {
    history.replaceState(null, '', `/room/${NEW_ROOM}`)
    const { env, fixture } = returning()
    render(<App env={env} />)
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    fixture.hub.drop(ana)
    await waitFor(() => expect(screen.getByText('Reconnecting…')).toBeTruthy())
  })

  it('drops the id an older version kept in the browser', async () => {
    const storage = new FakeStorage()
    storage.setItem('vmux.identity', JSON.stringify({ id: 'a000000000', ...ana }))
    const { env } = environment(storage)
    render(<App env={env} />)
    await waitFor(() => expect(JSON.parse(storage.getItem('vmux.identity') ?? '{}')).toEqual(ana))
  })

  it('says on a call page that it is connecting until the server answers', () => {
    history.replaceState(null, '', `/room/${NEW_ROOM}`)
    const { env } = returning()
    render(<App env={env} />)
    expect(screen.getByRole('status').textContent).toBe('Connecting…')
  })

  it('has no top bar, at home or in a chat', () => {
    const { env } = returning()
    const home = render(<App env={env} />)
    expect(screen.queryByRole('navigation')).toBeNull()
    home.unmount()
    history.replaceState(null, '', '/room/abcd-efgh-jkmn')
    render(<App env={env} />)
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('leaves a room for home', async () => {
    const { env, fixture } = returning()
    render(<App env={env} />)
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBe(NEW_ROOM))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(location.pathname).toBe('/'))
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBeNull())
    expect(screen.getByRole('button', { name: 'Start video call' })).toBeTruthy()
  })

  it.each([['/room/%20bad%20name'], ['/room/test'], ['/home'], ['/b000000000']])('shows nothing at %s', (path) => {
    history.replaceState(null, '', path)
    const { env } = returning()
    render(<App env={env} />)
    expect(screen.getByText('Nothing here.')).toBeTruthy()
  })

  it('offers to install vmux on the home screen when the phone can', () => {
    const { env } = environment(new FakeStorage(), { kind: 'steps' })
    render(<App env={env} />)
    expect(screen.getByRole('complementary', { name: 'Install vmux' })).toBeTruthy()
  })

  it('does not offer to install when the phone cannot', () => {
    const { env } = environment()
    render(<App env={env} />)
    expect(screen.queryByRole('complementary', { name: 'Install vmux' })).toBeNull()
  })

  it('offers to install once the phone says it can', async () => {
    const { env } = environment()
    const offer = signal<InstallOffer | null>(null)
    render(<App env={{ ...env, installOffer: offer }} />)
    offer.value = { kind: 'steps' }
    await waitFor(() => expect(screen.getByRole('complementary', { name: 'Install vmux' })).toBeTruthy())
  })

  it('stops offering to install once vmux is installed', async () => {
    const { env } = environment()
    const offer = signal<InstallOffer | null>({ kind: 'steps' })
    render(<App env={{ ...env, installOffer: offer }} />)
    offer.value = null
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Install vmux' })).toBeNull())
  })

  it('keeps the offer to install out of the way of a link to a call', async () => {
    history.replaceState(null, '', `/room/${NEW_ROOM}`)
    const { env } = environment(new FakeStorage(), { kind: 'steps' })
    render(<App env={env} />)
    await screen.findByRole('button', { name: 'Join' })
    expect(screen.queryByRole('complementary', { name: 'Install vmux' })).toBeNull()
  })
})
