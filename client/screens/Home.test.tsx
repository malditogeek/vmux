import { fireEvent, render, screen, within } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import type { InstallOffer } from '../install/installOffer.ts'
import { Home } from './Home.tsx'

function renderHome(canHideAddress = false, installOffer: InstallOffer | null = null) {
  const onStart = vi.fn()
  const onJoin = vi.fn()
  render(<Home onStart={onStart} onJoin={onJoin} canHideAddress={canHideAddress} installOffer={installOffer} />)
  return { onStart, onJoin }
}

describe('home', () => {
  it('offers to start or join a video chat, and nothing to fill in', () => {
    renderHome()
    expect(screen.getByRole('button', { name: 'Start video call' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join video call' })).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('starts a video chat', () => {
    const { onStart } = renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    expect(onStart).toHaveBeenCalled()
  })

  it('asks for the ID when joining, then joins', () => {
    const { onJoin } = renderHome()
    fireEvent.click(screen.getByRole('button', { name: 'Join video call' }))
    expect(screen.getByRole('button', { name: 'Join video call' }).getAttribute('aria-expanded')).toBe('true')
    fireEvent.input(screen.getByLabelText('Chat ID'), { target: { value: 'k3fp-9xqa-m2tc' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Join' }))
    expect(onJoin).toHaveBeenCalledWith('k3fp-9xqa-m2tc')
  })

  it('is honest about what vmux does not do', () => {
    renderHome()
    expect(screen.getByText(/vmux doesn't hide your IP address\.$/)).toBeTruthy()
  })

  it('says the address can be hidden when it can', () => {
    renderHome(true)
    expect(screen.getByText(/vmux doesn't hide your IP address unless you tell it to\.$/)).toBeTruthy()
  })

  it('offers to install vmux in its first screen, under start and join', () => {
    renderHome(false, { kind: 'steps' })
    const offer = screen.getByRole('complementary', { name: 'Install vmux' })
    expect(offer.parentElement?.classList.contains('first-view')).toBe(true)
    expect(offer.previousElementSibling?.contains(screen.getByRole('button', { name: 'Start video call' }))).toBe(true)
  })

  it('offers nothing to install when the device cannot', () => {
    renderHome()
    expect(screen.queryByRole('complementary', { name: 'Install vmux' })).toBeNull()
  })

  it('leads with one click', () => {
    renderHome()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Private video calls in one click.')
  })

  it('says how a call goes, in three steps', () => {
    renderHome()
    const steps = within(screen.getByRole('list', { name: 'How it works' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual([
      'Click Start video call. You are in.',
      'Share the link.',
      'They open it and click Join.',
    ])
  })

  it.each([
    ['Do I need an account?', /No sign-up, no download, no app/],
    ['Is it private?', /encrypted end to end/],
    ['Does the link expire?', /Anyone who has the link can join/],
    ['Is it an alternative to Google Meet, Zoom or Jitsi?', /up to 6 people/],
    ['Can a script or an AI agent start a call?', /curl https:\/\/vmux\.co\/new/],
  ])('answers %j', (question, answer) => {
    renderHome()
    const asked = screen.getByRole('heading', { level: 3, name: question })
    expect(asked.nextElementSibling?.textContent).toMatch(answer)
  })
})
