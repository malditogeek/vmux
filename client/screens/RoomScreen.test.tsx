import { fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import type { Session } from '../session/session.ts'
import { fakeMicMeter } from '../testing/fakeMicMeter.ts'
import { ana, bob, cleo, createFixture, dan, type Fixture } from '../testing/sessionFixture.ts'
import { RoomScreen } from './RoomScreen.tsx'

const roomName = 'k3fp-9xqa-m2tc'
const link = `http://localhost:5000/room/${roomName}`

function renderScreen(session: Session, started: boolean) {
  const copyText = vi.fn(async () => {})
  const onLeave = vi.fn()
  const view = render(
    <RoomScreen session={session} roomName={roomName} link={link} copyText={copyText} meter={fakeMicMeter().measure} started={started} onLeave={onLeave} />,
  )
  return { copyText, onLeave, unmount: view.unmount }
}

const renderLobby = (session: Session) => renderScreen(session, false)
const renderRoom = (session: Session) => renderScreen(session, true)

async function roomWithBob() {
  const fixture = createFixture()
  const anaSession = fixture.sessionFor(ana)
  const bobSession = fixture.sessionFor(bob)
  const actions = renderRoom(anaSession)
  await waitFor(() => expect([anaSession.status.value, bobSession.status.value]).toEqual(['online', 'online']))
  bobSession.join(roomName)
  fixture.hub.introduce(ana, bob)
  await waitFor(() => expect(bobSession.people.value[0]?.name.value).toBe(ana.name))
  return { fixture, anaSession, bobSession, ...actions }
}

async function roomWithBobAndCleo() {
  const room = await roomWithBob()
  const cleoSession = room.fixture.sessionFor(cleo)
  await waitFor(() => expect(cleoSession.status.value).toBe('online'))
  cleoSession.join(roomName)
  room.fixture.hub.introduce(ana, cleo)
  await waitFor(() => expect(screen.getByRole('region', { name: 'Cleo' })).toBeTruthy())
  return { ...room, cleoSession }
}

const placeOf = (name: string) => screen.getByRole('region', { name }).getAttribute('data-place')
const wideWidthOf = (name: string) => screen.getByRole('region', { name }).style.getPropertyValue('--wide-width')

const relay = [{ urls: ['turn:relay.example:3478'], username: 'u', credential: 'c' }]

async function onlineSession(iceServers: typeof relay | []) {
  const fixture = createFixture()
  fixture.hub.iceServers = iceServers
  const session = fixture.sessionFor(ana)
  await waitFor(() => expect(session.status.value).toBe('online'))
  return session
}

describe('hiding my address', () => {
  it('is offered in the lobby when the server has a relay, and takes my choice', async () => {
    const session = await onlineSession(relay)
    renderLobby(session)
    fireEvent.click(screen.getByRole('switch', { name: 'Hide my IP address' }))
    expect(session.hidesAddress.value).toBe(true)
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Hide my IP address' }).getAttribute('aria-checked')).toBe('true'))
  })

  it('is not offered in the lobby when the server has no relay', async () => {
    renderLobby(await onlineSession([]))
    expect(screen.queryByRole('switch', { name: 'Hide my IP address' })).toBeNull()
  })

  it('is offered in the room next to the video quality, for whoever skipped the lobby', async () => {
    const session = await onlineSession(relay)
    renderRoom(session)
    expect(screen.queryByRole('switch', { name: 'Hide my IP address' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Video quality' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Hide my IP address' }))
    expect(session.hidesAddress.value).toBe(true)
  })

  it('is not offered in the room when the server has no relay', async () => {
    renderRoom(await onlineSession([]))
    fireEvent.click(screen.getByRole('button', { name: 'Video quality' }))
    expect(screen.queryByRole('switch', { name: 'Hide my IP address' })).toBeNull()
  })

  const cannotHide = "Can't hide your IP address right now. Nobody connects until you switch it off."

  async function sessionThatCannotHide() {
    const session = await onlineSession([])
    session.setHideAddress(true)
    return session
  }

  async function stopHidingFromTheNote(session: Session) {
    expect(screen.getByRole('alert').textContent).toBe(cannotHide)
    fireEvent.click(screen.getByRole('switch', { name: 'Hide my IP address' }))
    expect(session.hidesAddress.value).toBe(false)
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(screen.queryByRole('switch', { name: 'Hide my IP address' })).toBeNull()
  }

  it('says in the lobby when it cannot hide my address, with the switch to stop asking', async () => {
    const session = await sessionThatCannotHide()
    renderLobby(session)
    await stopHidingFromTheNote(session)
  })

  it('says in the room when it cannot hide my address, with the switch in sight', async () => {
    const session = await sessionThatCannotHide()
    renderRoom(session)
    await stopHidingFromTheNote(session)
  })

  it('shows the switch once in the room when it cannot hide my address', async () => {
    renderRoom(await sessionThatCannotHide())
    fireEvent.click(screen.getByRole('button', { name: 'Video quality' }))
    expect(screen.getAllByRole('switch', { name: 'Hide my IP address' })).toHaveLength(1)
  })

  it('says nothing while it can hide my address', async () => {
    const session = await onlineSession(relay)
    session.setHideAddress(true)
    renderRoom(session)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('lobby', () => {
  it('previews my video and sound without entering the room', async () => {
    const fixture = createFixture()
    const session = fixture.sessionFor(ana)
    renderLobby(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    expect(screen.getByLabelText('Your video')).toBeTruthy()
    expect(screen.getByRole('meter', { name: 'Microphone level' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Microphone' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Camera' })).toBeTruthy()
    expect(fixture.hub.roomOf(ana)).toBeNull()
  })

  it('shows me my camera mirrored, the way a mirror would', async () => {
    const session = createFixture().sessionFor(ana)
    renderLobby(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    expect(screen.getByRole('region', { name: 'You' }).hasAttribute('data-mirrored')).toBe(true)
  })

  it('shows which chat I am about to join', () => {
    renderLobby(createFixture().sessionFor(ana))
    expect(screen.getByText(roomName)).toBeTruthy()
  })

  it('lets me turn my camera off before joining', async () => {
    const session = createFixture().sessionFor(ana)
    renderLobby(session)
    fireEvent.click(await screen.findByRole('button', { name: 'Camera' }))
    expect(session.cameraOn.value).toBe(false)
    expect(screen.getByRole('region', { name: 'You' }).textContent).toContain('Camera off')
  })

  it('lets me choose the video quality before joining', () => {
    const session = createFixture().sessionFor(ana)
    renderLobby(session)
    fireEvent.click(screen.getByRole('radio', { name: 'Low, 360p' }))
    expect(session.videoQuality.value).toBe('low')
    expect(screen.getByRole('radio', { name: 'Low, 360p' }).getAttribute('aria-checked')).toBe('true')
  })

  it('lets me change my name in place', () => {
    const session = createFixture().sessionFor(ana)
    renderLobby(session)
    fireEvent.click(screen.getByRole('button', { name: `Edit name: ${ana.name}` }))
    fireEvent.input(screen.getByLabelText('Your name'), { target: { value: 'Ana Maria' } })
    fireEvent.submit(screen.getByLabelText('Your name'))
    expect(session.name.value).toBe('Ana Maria')
    expect(screen.getByRole('button', { name: 'Edit name: Ana Maria' })).toBeTruthy()
  })

  it('enters the room when I join, with the camera I previewed', async () => {
    const fixture = createFixture()
    const session = fixture.sessionFor(ana)
    renderLobby(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    const previewed = session.localStream.value
    fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    expect(fixture.hub.roomOf(ana)).toBe(roomName)
    expect(screen.getByRole('button', { name: 'Leave' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
    expect(session.localStream.value).toBe(previewed)
  })

  it('lets me join to chat when the camera is blocked', async () => {
    const fixture = createFixture()
    fixture.cameraBlocked.value = true
    renderLobby(fixture.sessionFor(ana))
    await waitFor(() => expect(screen.getByText('Camera and mic blocked. You can still join and chat.')).toBeTruthy())
    expect(screen.queryByRole('meter')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    expect(fixture.hub.roomOf(ana)).toBe(roomName)
  })

  it('turns the camera off when I go away without joining', async () => {
    const session = createFixture().sessionFor(ana)
    const { unmount } = renderLobby(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    unmount()
    await waitFor(() => expect(session.localStream.value).toBeNull())
  })
})

describe('room', () => {
  it('is entered straight away by the person who started it, camera and microphone on', async () => {
    const fixture = createFixture()
    const session = fixture.sessionFor(ana)
    renderRoom(session)
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBe(roomName))
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Microphone' }).getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getByRole('button', { name: 'Camera' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByLabelText('Your video')).toBeTruthy()
  })

  it('turns my microphone off and on from the bottom bar', async () => {
    const session = createFixture().sessionFor(ana)
    renderRoom(session)
    fireEvent.click(await screen.findByRole('button', { name: 'Microphone' }))
    expect(session.micOn.value).toBe(false)
    expect(screen.getByRole('button', { name: 'Microphone' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('keeps only my name on my own tile', async () => {
    renderRoom(createFixture().sessionFor(ana))
    await screen.findByRole('button', { name: 'Microphone' })
    const mine = within(screen.getByRole('region', { name: 'You' }))
    expect(mine.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Edit name: Ana Lopez'])
  })

  it('keeps the logo, the ID with its copy link and every control in the bottom bar', async () => {
    renderRoom(createFixture().sessionFor(ana))
    const bar = within(screen.getByRole('group', { name: 'Room' }))
    await bar.findByRole('button', { name: 'Microphone' })
    expect(bar.getByRole('heading', { name: roomName })).toBeTruthy()
    expect(bar.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'About vmux',
      'Copy link',
      'Microphone',
      'Camera',
      'Share screen',
      'Video quality',
      'Chat',
      'Leave',
    ])
  })

  it('points from the about box to the FAQ and the source, nothing more, in a new tab so the call goes on', () => {
    renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const about = within(screen.getByRole('dialog', { name: 'About' }))
    const links = about.getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['FAQ', '/faq'],
      ['Open source', 'https://github.com/malditogeek/vmux'],
    ])
    for (const link of links) expect(link.getAttribute('target')).toBe('_blank')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'About' })).toBeNull()
  })

  it('says in the about box that nobody else is in the call yet', async () => {
    renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    expect(await screen.findByText('Nobody else is here yet.')).toBeTruthy()
  })

  it('shows in the about box how the call goes: its connections, streams, channels and encryption', async () => {
    const { anaSession, bobSession } = await roomWithBob()
    await anaSession.startMedia()
    await bobSession.startMedia()
    await waitFor(() => expect(anaSession.people.value[0]?.remoteStream.value?.getVideoTracks()).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const call = within(await screen.findByRole('region', { name: 'This call' }))
    await waitFor(() => expect(call.getByText('Connections').nextElementSibling?.textContent).toBe('1 · 1 direct, 0 relayed'))
    expect(call.getByText('Audio streams').nextElementSibling?.textContent).toBe('1 out, 1 in')
    expect(call.getByText('Video streams').nextElementSibling?.textContent).toBe('1 out, 1 in')
    expect(call.getByText('Data channels').nextElementSibling?.textContent).toBe('2')
    expect(call.getAllByText('Sent / received')[0]?.nextElementSibling?.textContent).toMatch(/^[\d.]+ \w?B \/ [\d.]+ \w?B$/)
    expect(call.getByRole('img', { name: '2 people, each connected to everyone else' })).toBeTruthy()
    expect(call.getByRole('img', { name: /^Sent and received over the last minute/ })).toBeTruthy()
    const withBob = within(call.getByRole('region', { name: 'Bob' }))
    expect(withBob.getByText('Route').nextElementSibling?.textContent).toMatch(/^Direct · host ↔ host · UDP/)
    expect(withBob.getByText('Route').closest('details')).toBeNull()
    expect(withBob.getByText('Encryption').nextElementSibling?.textContent).toContain('DTLS 1.2')
    expect(withBob.getByText('Channel vmux').nextElementSibling?.textContent).toMatch(/^open · /)
    expect(withBob.getByText('Channel vmux-stills').nextElementSibling?.textContent).toMatch(/^open · /)
    expect(withBob.getByText('Video in').parentElement).toBe(withBob.getByText('Encryption').parentElement)
    expect(withBob.queryByRole('table')).toBeNull()
  })

  it('keeps all but the route of each person folded away in the about box', async () => {
    await roomWithBob()
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const call = within(await screen.findByRole('region', { name: 'This call' }))
    const withBob = within(await call.findByRole('region', { name: 'Bob' }))
    const fold = withBob.getByText('Encryption').closest('details')
    expect(fold?.open).toBe(false)
    expect(withBob.getByText('Channel vmux').closest('details')).toBe(fold)
    expect(withBob.getByText('Sent / received').closest('details')).toBe(fold)
    fireEvent.click(withBob.getByText('More'))
    expect(fold?.open).toBe(true)
  })

  it('fills the stage with my video while I am alone', () => {
    renderRoom(createFixture().sessionFor(ana))
    expect(placeOf('You')).toBe('stage')
    expect(wideWidthOf('You')).toBe('100%')
  })

  it('fills the stage with the other person and puts me in the corner when we are two', async () => {
    await roomWithBob()
    await waitFor(() => expect(placeOf('Bob')).toBe('stage'))
    expect(wideWidthOf('Bob')).toBe('100%')
    expect(placeOf('You')).toBe('corner')
  })

  it('shares the stage equally once a third person joins', async () => {
    await roomWithBobAndCleo()
    expect(['You', 'Bob', 'Cleo'].map(placeOf)).toEqual(['stage', 'stage', 'stage'])
    expect(['You', 'Bob', 'Cleo'].map(wideWidthOf)).toEqual(['50%', '50%', '50%'])
  })

  it('moves the same tile when people come and go, so it can glide to its new place', async () => {
    const { fixture } = await roomWithBob()
    await waitFor(() => expect(placeOf('You')).toBe('corner'))
    const mine = screen.getByRole('region', { name: 'You' })
    fixture.hub.separate(ana, bob)
    await waitFor(() => expect(placeOf('You')).toBe('stage'))
    expect(screen.getByRole('region', { name: 'You' })).toBe(mine)
  })

  it('asks me in the bottom bar to share the ID while I am alone', () => {
    renderRoom(createFixture().sessionFor(ana))
    const bar = within(screen.getByRole('group', { name: 'Room' }))
    expect(bar.getByText('Share the link.')).toBeTruthy()
  })

  it('copies the link', () => {
    const { copyText } = renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(copyText).toHaveBeenCalledWith(link)
  })

  it('leaves when asked', () => {
    const { onLeave } = renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(onLeave).toHaveBeenCalled()
  })

  it('leaves the room and turns the camera off when I go away', async () => {
    const fixture = createFixture()
    const session = fixture.sessionFor(ana)
    const { unmount } = renderRoom(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    unmount()
    await waitFor(() => expect(session.localStream.value).toBeNull())
    expect(fixture.hub.roomOf(ana)).toBeNull()
  })

  it('shows a tile for each person with their name, and keeps the safety code off it', async () => {
    const { anaSession } = await roomWithBob()
    await waitFor(() => expect(anaSession.people.value[0]?.safetyCheck.value.outcome).toBe('agreed'))
    expect(screen.getByRole('region', { name: 'Bob' }).textContent).toContain('Bob')
    expect(screen.getByRole('region', { name: 'Bob' }).textContent).not.toMatch(/\d{4} \d{4} \d{4}/)
    expect(screen.queryByText('Share the link.')).toBeNull()
  })

  it('shows the safety code next to each name in the about box', async () => {
    await roomWithBob()
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const call = within(await screen.findByRole('region', { name: 'This call' }))
    await waitFor(() => expect(call.getByRole('heading', { level: 4 }).textContent).toMatch(/^Bob \(safety code: \d{4} \d{4} \d{4}\)$/))
    const answer = within(call.getByRole('heading', { level: 4 })).getByRole('link', { name: 'safety code' })
    expect(answer.getAttribute('href')).toBe('/faq#safety-code')
    expect(answer.getAttribute('target')).toBe('_blank')
  })

  it('shows stills and plays the sound of someone who sends stills, and borders their tile while they speak', async () => {
    const { fixture, bobSession } = await roomWithBob()
    await bobSession.startMedia()
    bobSession.setVideoQuality('stills')
    const bobsTile = await screen.findByRole('region', { name: 'Bob' })
    await waitFor(() => expect(within(bobsTile).getByRole('img', { name: "Bob's stills" })).toBeTruthy())
    expect(bobsTile.querySelector('video')).toBeNull()
    expect(bobsTile.querySelector('audio')).not.toBeNull()
    expect(bobsTile.hasAttribute('data-speaking')).toBe(false)
    fixture.network.connections.forEach((connection) => (connection.incomingAudioLevel = 0.4))
    fixture.hub.scheduler.runPending()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' }).hasAttribute('data-speaking')).toBe(true))
    expect(within(screen.getByRole('region', { name: 'Bob' })).queryByText('Speaking')).toBeNull()
  })

  it('shows a placeholder in the about box until the safety check is done', async () => {
    const { anaSession } = await roomWithBob()
    const bobAtAna = anaSession.people.value[0]
    if (!bobAtAna) throw new Error('Bob is not present')
    bobAtAna.safetyCheck.value = { outcome: 'pending' }
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const call = within(await screen.findByRole('region', { name: 'This call' }))
    await waitFor(() => expect(call.getByRole('heading', { level: 4 }).textContent).toBe('Bob (safety code: ···· ···· ····)'))
  })

  it('warns on the tile and in the about box when the safety check failed', async () => {
    const { fixture, anaSession } = await roomWithBob()
    await waitFor(() => expect(anaSession.people.value[0]?.safetyCheck.value.outcome).toBe('agreed'))
    fixture.network.connections[1]?.pairedChannels[0]?.send(JSON.stringify({ type: 'safetyReveal', nonce: 'a1'.repeat(32) }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' }).textContent).toContain('Safety check failed'))
    fireEvent.click(screen.getByRole('button', { name: 'About vmux' }))
    const call = within(await screen.findByRole('region', { name: 'This call' }))
    await waitFor(() => expect(call.getByRole('heading', { level: 4 }).textContent).toBe('Bob (safety check failed)'))
  })

  it('says who joined, for screen readers too, once someone arrives', async () => {
    await roomWithBob()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Bob joined.'))
  })

  it('says someone joined while their name is not known yet', async () => {
    const fixture = createFixture()
    const anaSession = fixture.sessionFor(ana)
    renderRoom(anaSession)
    await waitFor(() => expect(anaSession.status.value).toBe('online'))
    fixture.hub.send(ana, { type: 'peerPresent', peerId: '00000000ff', justArrived: true })
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Someone joined.'))
  })

  it('stops saying who joined after they have been there a while', async () => {
    const { fixture } = await roomWithBob()
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy())
    fixture.hub.scheduler.runPending()
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('says nothing about the people who were there before me', async () => {
    const fixture = createFixture()
    const anaSession = fixture.sessionFor(ana)
    fixture.sessionFor(bob)
    renderRoom(anaSession)
    await waitFor(() => expect(fixture.hub.idOf(bob)).not.toBe('not connected'))
    fixture.hub.introduce(bob, ana)
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' })).toBeTruthy())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('follows a person changing their name', async () => {
    const { bobSession } = await roomWithBob()
    bobSession.rename('Robert')
    await waitFor(() => expect(screen.getByRole('region', { name: 'Robert' })).toBeTruthy())
  })

  it('lets me change my name in place on my own tile, and tells the others', async () => {
    const { bobSession } = await roomWithBob()
    fireEvent.click(screen.getByRole('button', { name: `Edit name: ${ana.name}` }))
    fireEvent.input(screen.getByLabelText('Your name'), { target: { value: 'Ana Maria' } })
    fireEvent.submit(screen.getByLabelText('Your name'))
    await waitFor(() => expect(bobSession.people.value[0]?.name.value).toBe('Ana Maria'))
  })

  it('changes the video quality from my own tile', async () => {
    const session = createFixture().sessionFor(ana)
    renderRoom(session)
    expect(screen.queryByRole('radiogroup')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Video quality' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Low, 360p' }))
    expect(session.videoQuality.value).toBe('low')
    expect(screen.getByRole('button', { name: 'Video quality' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('holds my video at standard once a fourth person is in the room, and gives my choice back when they leave', async () => {
    const { fixture, anaSession } = await roomWithBobAndCleo()
    const danSession = fixture.sessionFor(dan)
    await waitFor(() => expect(danSession.status.value).toBe('online'))
    fireEvent.click(screen.getByRole('button', { name: 'Video quality' }))
    expect(screen.getByRole('radio', { name: 'High, 1080p' }).getAttribute('aria-checked')).toBe('true')
    fixture.hub.introduce(ana, dan)
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Standard, 720p' }).getAttribute('aria-checked')).toBe('true'))
    expect(screen.getByText('Standard while 4 or more are here.')).toBeTruthy()
    expect(anaSession.videoQuality.value).toBe('high')
    fixture.hub.separate(ana, dan)
    await waitFor(() => expect(screen.getByRole('radio', { name: 'High, 1080p' }).getAttribute('aria-checked')).toBe('true'))
    expect(screen.queryByText('Standard while 4 or more are here.')).toBeNull()
  })

  it('sends chat to everyone once chat is open', async () => {
    const { bobSession } = await roomWithBob()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    fireEvent.input(screen.getByLabelText('Message'), { target: { value: 'hello room' } })
    fireEvent.submit(screen.getByLabelText('Message'))
    await waitFor(() => expect(bobSession.roomChat.value.at(-1)?.text).toBe('hello room'))
    expect(screen.getByText('hello room')).toBeTruthy()
  })

  it('counts chat lines that arrive while chat is closed', async () => {
    const { bobSession } = await roomWithBob()
    bobSession.broadcastChat('anyone there?')
    fireEvent.click(await screen.findByRole('button', { name: 'Chat, 1 unread' }))
    expect(screen.getByText('anyone there?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy()
  })

  it('shows on my tile that my camera is off', async () => {
    renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(await screen.findByRole('button', { name: 'Camera' }))
    expect(screen.getByRole('region', { name: 'You' }).textContent).toContain('Camera off')
  })

  it('says when the room is full', async () => {
    const fixture = createFixture()
    renderRoom(fixture.sessionFor(ana))
    await waitFor(() => expect(fixture.hub.roomOf(ana)).toBe(roomName))
    fixture.hub.send(ana, { type: 'roomFull' })
    await waitFor(() => expect(screen.getByText("Room's full.")).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/')
  })

  it('counts the lines that arrived while chat was closed, even when older lines were dropped to make room', async () => {
    const { anaSession, bobSession } = await roomWithBob()
    for (let line = 1; line <= 500; line += 1) anaSession.broadcastChat(`line ${line}`)
    fireEvent.click(await screen.findByRole('button', { name: /^Chat/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Chat' }))
    bobSession.broadcastChat('one')
    bobSession.broadcastChat('two')
    expect(await screen.findByRole('button', { name: 'Chat, 2 unread' })).toBeTruthy()
  })

  it('keeps chat and my name available when the camera is blocked', async () => {
    const fixture = createFixture()
    fixture.cameraBlocked.value = true
    renderRoom(fixture.sessionFor(ana))
    await waitFor(() => expect(screen.getByText('Camera and mic blocked. Chat still works.')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Microphone' })).toBeNull()
    expect(screen.getByRole('button', { name: `Edit name: ${ana.name}` })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
    expect(screen.getByLabelText('Message')).toBeTruthy()
  })
})

describe('sharing a screen', () => {
  const myTile = () => screen.getByRole('region', { name: 'You' })
  const shareButton = () => screen.findByRole('button', { name: 'Share screen' })

  it('is offered in the bottom bar of the room, and not in the lobby', async () => {
    const session = createFixture().sessionFor(ana)
    const lobby = renderLobby(session)
    await waitFor(() => expect(session.localStream.value).not.toBeNull())
    expect(screen.queryByRole('button', { name: 'Share screen' })).toBeNull()
    lobby.unmount()
    renderRoom(session)
    const bar = within(screen.getByRole('group', { name: 'Room' }))
    expect(bar.getByRole('button', { name: 'Share screen' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('is not offered where the browser cannot capture a screen', async () => {
    const fixture = createFixture()
    fixture.capturesScreens.value = false
    renderRoom(fixture.sessionFor(ana))
    expect(await screen.findByRole('button', { name: 'Microphone' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Share screen' })).toBeNull()
  })

  it('is offered with the camera blocked', async () => {
    const fixture = createFixture()
    fixture.cameraBlocked.value = true
    renderRoom(fixture.sessionFor(ana))
    await waitFor(() => expect(screen.getByText('Camera and mic blocked. Chat still works.')).toBeTruthy())
    fireEvent.click(await shareButton())
    expect(await screen.findByLabelText('Your screen')).toBeTruthy()
  })

  it('shows my screen whole on a tile of its own, next to my camera, until I stop', async () => {
    const session = createFixture().sessionFor(ana)
    renderRoom(session)
    fireEvent.click(await shareButton())
    const myScreen = await screen.findByRole('region', { name: 'Ana Lopez (screen)' })
    expect(within(myScreen).getByLabelText('Your screen')).toBeTruthy()
    expect(myScreen.getAttribute('data-showing')).toBe('screen')
    expect(within(myTile()).getByLabelText('Your video')).toBeTruthy()
    expect(myTile().hasAttribute('data-showing')).toBe(false)
    expect(myTile().hasAttribute('data-mirrored')).toBe(true)
    expect(myScreen.hasAttribute('data-mirrored')).toBe(false)
    expect((await shareButton()).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(await shareButton())
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Ana Lopez (screen)' })).toBeNull())
    expect(session.screen.value).toBeNull()
  })

  it('still says my camera is off while I share my screen', async () => {
    renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(await screen.findByRole('button', { name: 'Camera' }))
    fireEvent.click(await shareButton())
    await screen.findByLabelText('Your screen')
    expect(myTile().textContent).toContain('Camera off')
  })

  it('puts me in the corner and my screen on the stage while I share alone', async () => {
    renderRoom(createFixture().sessionFor(ana))
    fireEvent.click(await shareButton())
    await waitFor(() => expect(placeOf('Ana Lopez (screen)')).toBe('stage'))
    expect(placeOf('You')).toBe('corner')
  })

  it("shows someone else's screen whole on a tile of its own, next to their camera, until they stop", async () => {
    const { bobSession } = await roomWithBob()
    await bobSession.startMedia()
    await bobSession.shareScreen()
    const bobsScreen = await screen.findByRole('region', { name: 'Bob (screen)' })
    expect(within(bobsScreen).getByLabelText("Bob's screen")).toBeTruthy()
    expect(bobsScreen.getAttribute('data-showing')).toBe('screen')
    expect(within(screen.getByRole('region', { name: 'Bob' })).getByLabelText("Bob's video")).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Bob' }).hasAttribute('data-showing')).toBe(false)
    expect(screen.getByRole('region', { name: 'Bob' }).hasAttribute('data-mirrored')).toBe(false)
    bobSession.stopSharingScreen()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bob (screen)' })).toBeNull())
  })

})

describe('the spotlight', () => {
  const enlargeButtonOn = (name: string) => within(screen.getByRole('region', { name })).getByRole('button', { name: 'Enlarge' })
  const widths = (...names: string[]) => names.map(wideWidthOf)

  it('goes to a shared screen, with the faces beside it', async () => {
    const { bobSession } = await roomWithBob()
    await bobSession.shareScreen()
    await screen.findByRole('region', { name: 'Bob (screen)' })
    await waitFor(() => expect(widths('You', 'Bob', 'Bob (screen)')).toEqual(['25%', '25%', '75%']))
    expect(['You', 'Bob', 'Bob (screen)'].map(placeOf)).toEqual(['stage', 'stage', 'stage'])
    expect(enlargeButtonOn('Bob (screen)').getAttribute('aria-pressed')).toBe('true')
    expect(enlargeButtonOn('Bob').getAttribute('aria-pressed')).toBe('false')
  })

  it('goes back to equal tiles when the screen stops', async () => {
    const { bobSession } = await roomWithBobAndCleo()
    await bobSession.shareScreen()
    await waitFor(() => expect(wideWidthOf('Bob (screen)')).toBe('75%'))
    bobSession.stopSharingScreen()
    await waitFor(() => expect(widths('You', 'Bob', 'Cleo')).toEqual(['50%', '50%', '50%']))
  })

  it('goes to the tile I click, a face or my own, and off when I click it again', async () => {
    await roomWithBobAndCleo()
    fireEvent.click(enlargeButtonOn('Cleo'))
    await waitFor(() => expect(widths('You', 'Bob', 'Cleo')).toEqual(['25%', '25%', '75%']))
    fireEvent.click(enlargeButtonOn('You'))
    await waitFor(() => expect(widths('You', 'Bob', 'Cleo')).toEqual(['75%', '25%', '25%']))
    fireEvent.click(enlargeButtonOn('You'))
    await waitFor(() => expect(widths('You', 'Bob', 'Cleo')).toEqual(['50%', '50%', '50%']))
  })

  it('goes to the newest screen when two people share, and to the other when I click it', async () => {
    const { bobSession, cleoSession } = await roomWithBobAndCleo()
    await bobSession.shareScreen()
    await screen.findByRole('region', { name: 'Bob (screen)' })
    await cleoSession.shareScreen()
    await screen.findByRole('region', { name: 'Cleo (screen)' })
    await waitFor(() => expect(widths('Bob (screen)', 'Cleo (screen)')).toEqual(['25%', '75%']))
    fireEvent.click(enlargeButtonOn('Bob (screen)'))
    await waitFor(() => expect(widths('Bob (screen)', 'Cleo (screen)')).toEqual(['75%', '25%']))
  })

  it('is not offered while there are only two tiles', async () => {
    await roomWithBob()
    expect(screen.queryByRole('button', { name: 'Enlarge' })).toBeNull()
  })

  it('leaves my name editable on my tile', async () => {
    await roomWithBobAndCleo()
    fireEvent.click(screen.getByRole('button', { name: `Edit name: ${ana.name}` }))
    expect(screen.getByLabelText('Your name')).toBeTruthy()
    expect(widths('You', 'Bob', 'Cleo')).toEqual(['50%', '50%', '50%'])
  })
})

describe('someone I cannot reach', () => {
  const lose = (fixture: Fixture) => fixture.network.connections.forEach((connection) => connection.fail())
  const bobsTile = () => screen.getByRole('region', { name: 'Bob' })
  const SOMEONE_WHO_NEVER_ANSWERS = 'ffffffffff'

  it('keeps their tile and says so, until the connection is back', async () => {
    const { fixture, bobSession } = await roomWithBob()
    await bobSession.startMedia()
    await waitFor(() => expect(within(bobsTile()).getByLabelText<HTMLVideoElement>("Bob's video").srcObject).not.toBeNull())
    lose(fixture)
    await waitFor(() => expect(bobsTile().textContent).toContain("Can't reach Bob"))
    await waitFor(() => expect(within(bobsTile()).getByLabelText<HTMLVideoElement>("Bob's video").srcObject).toBeNull())
    fixture.network.connections.forEach((connection) => connection.recover())
    await waitFor(() => expect(bobsTile().textContent).not.toContain("Can't reach"))
  })

  it('does not say their camera is off as well', async () => {
    const { fixture } = await roomWithBob()
    await waitFor(() => expect(bobsTile().textContent).toContain('Camera off'))
    lose(fixture)
    await waitFor(() => expect(bobsTile().textContent).toContain("Can't reach Bob"))
    expect(bobsTile().textContent).not.toContain('Camera off')
  })

  it('takes their screen away', async () => {
    const { fixture, bobSession } = await roomWithBob()
    await bobSession.shareScreen()
    await screen.findByRole('region', { name: 'Bob (screen)' })
    lose(fixture)
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bob (screen)' })).toBeNull())
  })

  it('says it without a name when it never learned one', async () => {
    const fixture = createFixture()
    const anaSession = fixture.sessionFor(ana)
    renderRoom(anaSession)
    await waitFor(() => expect(anaSession.status.value).toBe('online'))
    fixture.hub.send(ana, { type: 'peerPresent', peerId: SOMEONE_WHO_NEVER_ANSWERS, justArrived: true })
    await waitFor(() => expect(anaSession.people.value).toHaveLength(1))
    lose(fixture)
    await waitFor(() => expect(screen.getByText("Can't reach them")).toBeTruthy())
  })
})

describe("someone else's camera", () => {
  it('is shown as off while they show nothing', async () => {
    const { bobSession } = await roomWithBob()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' }).textContent).toContain('Camera off'))
    await bobSession.startMedia()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' }).textContent).not.toContain('Camera off'))
    bobSession.toggleCamera()
    await waitFor(() => expect(screen.getByRole('region', { name: 'Bob' }).textContent).toContain('Camera off'))
  })
})
