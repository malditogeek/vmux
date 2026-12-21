import { fireEvent, render, screen, within } from '@testing-library/preact'
import { describe, expect, it, vi } from 'vitest'
import { Faq } from './Faq.tsx'

function renderFaq() {
  const onStart = vi.fn()
  render(<Faq onStart={onStart} />)
  return { onStart }
}

function foldOf(question: string): HTMLDetailsElement {
  const fold = screen.getByRole('heading', { level: 3, name: question }).closest('details')
  if (!fold) throw new Error(`${question} is not folded`)
  return fold
}

describe('questions and answers', () => {
  it('starts with the steps, under no page heading', () => {
    renderFaq()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 })[0]?.textContent).toBe('How it works')
  })

  it('keeps one click in front', () => {
    const { onStart } = renderFaq()
    fireEvent.click(screen.getByRole('button', { name: 'Start video call' }))
    expect(onStart).toHaveBeenCalled()
  })

  it('leads back home from the logo', () => {
    renderFaq()
    expect(screen.getByRole('link', { name: 'vmux home' }).getAttribute('href')).toBe('/')
  })

  it('says how a call goes, in three steps', () => {
    renderFaq()
    const steps = within(screen.getByRole('list', { name: 'How it works' })).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual(['Click Start video call. You are in.', 'Share the link.', 'They open it and click Join.'])
  })

  it.each([
    ['Do I need an account?', 'No.', /No sign-up, no download, no app/],
    ['Is it private?', 'Yes.', /peer to peer, straight from your browser to every other browser in the call, encrypted end to end/],
    ['What is the safety code?', 'Proof that nobody is listening in.', /if both screens show the same code, the connection is yours and theirs alone/],
    ['Does vmux hide my IP address?', 'Not unless you ask.', /Hide my IP address/],
    ['Does the link expire?', 'No.', /Anyone who has the link can join/],
    ['Is it an alternative to Google Meet, Zoom or Jitsi?', 'For small calls, yes.', /no host, up to 12 people/],
    ['Can a script or an AI agent start a call?', 'Yes.', /curl https:\/\/vmux\.co\/new/],
    ['How many people fit in a call?', 'Up to 12.', /Every browser sends its own copy/],
    ['What are the qualities?', 'High, Standard, Low or Stills.', /High 1080p.*Stills: one photo every 3 seconds.*from 4 people video is held at Standard, from 6 at Low, from 9 at Stills.*your choice comes back/],
  ])('answers %j with %j next to it and the rest folded away', (question, short, rest) => {
    renderFaq()
    const fold = foldOf(question)
    expect(fold.open).toBe(false)
    expect(fold.querySelector('summary')?.textContent).toBe(`${question}${short}`)
    expect(fold.querySelector('summary + p')?.textContent).toMatch(rest)
  })

  it('opens the answer a link asks for', () => {
    location.hash = '#safety-code'
    try {
      renderFaq()
      expect(foldOf('What is the safety code?').open).toBe(true)
      expect(foldOf('Is it private?').open).toBe(false)
    } finally {
      location.hash = ''
    }
  })

  it('gives room size and quality a section of its own, after the questions', () => {
    renderFaq()
    const sections = screen.getAllByRole('heading', { level: 2 })
    expect(sections.map((section) => section.textContent)).toEqual(['How it works', 'Questions', 'Room size and quality'])
    expect(sections[2]?.id).toBe('room-size')
  })

  it.each([
    ['Is it private?', 'peer-to-peer'],
    ['What is the safety code?', 'safety-code'],
  ])('gives %j an address of its own', (question, id) => {
    renderFaq()
    expect(foldOf(question).id).toBe(id)
  })
})
