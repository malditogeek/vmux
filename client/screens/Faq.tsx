import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { NEW_ROOM_PATH, ROOM_CAPACITY } from '../../shared/roomName.ts'
import { PEER_TO_PEER_ANSWER, ROOM_SIZE_ANSWERS, SAFETY_CODE_ANSWER, SITE } from '../../shared/site.ts'
import { STILL_EVERY_SECONDS } from '../../shared/still.ts'
import { Icon } from '../components/Icon.tsx'
import { Logo } from '../components/Logo.tsx'
import { LOW_CROWD_SIZE, STANDARD_CROWD_SIZE, STILLS_CROWD_SIZE, VIDEO_SIZES } from '../rtc/videoQuality.ts'

const STEPS = 'how-it-works'

export function Faq({ onStart }: { onStart: () => void }) {
  useEffect(showTheAnswerAskedFor, [])

  return (
    <main class="faq">
      <section class="about">
        <a href="/" class="home-link" aria-label="vmux home">
          <Logo />
        </a>
        <h2 class="label" id={STEPS}>
          How it works
        </h2>
        <ol class="steps" aria-labelledby={STEPS}>
          <li>Click Start video call. You are in.</li>
          <li>Share the link.</li>
          <li>They open it and click Join.</li>
        </ol>
        <h2 class="label">Questions</h2>
        <div class="answers">
          <Question asked="Do I need an account?" short="No.">
            No sign-up, no download, no app. vmux is free and runs in the browser.
          </Question>
          <Question id={PEER_TO_PEER_ANSWER} asked="Is it private?" short="Yes.">
            Video, sound and chat go peer to peer, straight from your browser to every other browser in the call, encrypted end to end. When a network
            will not allow that, they go through a relay that cannot read them. The server only introduces the browsers to each other: it never learns
            your name and stores nothing. In a call, click the logo to see how each connection goes.
          </Question>
          <Question id={SAFETY_CODE_ANSWER} asked="What is the safety code?" short="Proof that nobody is listening in.">
            Click the logo in a call: next to each person's name is a code made from the encryption keys of your connection to them. Read it out
            loud: if both screens show the same code, the connection is yours and theirs alone. If the codes differ, or their tile says the safety check
            failed, leave the call.
          </Question>
          <Question asked="Does vmux hide my IP address?" short="Not unless you ask.">
            A direct connection lets the people in the call see your IP address. Switch on Hide my IP address, in the lobby or under the video quality
            in a call, and everything goes through the relay instead.
          </Question>
          <Question asked="Does the link expire?" short="No.">
            A call lasts while someone is in it, and the link works again whenever you come back. Anyone who has the link can join, so share it with
            care.
          </Question>
          <Question asked="Is it an alternative to Google Meet, Zoom or Jitsi?" short="For small calls, yes.">
            One click, no account, no host, up to {ROOM_CAPACITY} people. It has no calendar, no recording and no large meetings.
          </Question>
          <Question asked="Can a script or an AI agent start a call?" short="Yes.">
            Ask for the address of a new call and share it: <code>curl {SITE}{NEW_ROOM_PATH}</code>
          </Question>
        </div>
        <h2 class="label" id={ROOM_SIZE_ANSWERS}>
          Room size and quality
        </h2>
        <div class="answers">
          <Question asked="How many people fit in a call?" short={`Up to ${ROOM_CAPACITY}.`}>
            Every browser sends its own copy of your video and sound to every other browser, so each person who joins adds to what everyone sends and
            receives. A small call can have sharp video; a big one has to keep it light.
          </Question>
          <Question asked="What are the qualities?" short="High, Standard, Low or Stills.">
            High {VIDEO_SIZES.high.height}p, Standard {VIDEO_SIZES.standard.height}p, Low {VIDEO_SIZES.low.height}p, and Stills: one photo every{' '}
            {STILL_EVERY_SECONDS} seconds with live sound. Calls start at High; from {STANDARD_CROWD_SIZE} people video is held at Standard, from{' '}
            {LOW_CROWD_SIZE} at Low, from {STILLS_CROWD_SIZE} at Stills, and your choice comes back when people leave.
          </Question>
        </div>
        <button type="button" class="primary" onClick={onStart}>
          <Icon name="camera" />
          Start video call
        </button>
      </section>
    </main>
  )
}

type QuestionProps = { id?: string; asked: string; short: string; children: ComponentChildren }

function Question({ id, asked, short, children }: QuestionProps) {
  return (
    <details class="question" id={id}>
      <summary>
        <h3>{asked}</h3>
        <span class="short">{short}</span>
      </summary>
      <p>{children}</p>
    </details>
  )
}

function showTheAnswerAskedFor(): void {
  const asked = location.hash.slice(1)
  const answer = asked ? document.getElementById(asked) : null
  if (answer instanceof HTMLDetailsElement) answer.open = true
  answer?.scrollIntoView()
}
