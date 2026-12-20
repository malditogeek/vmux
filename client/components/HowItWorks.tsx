import { NEW_ROOM_PATH, ROOM_CAPACITY } from '../../shared/roomName.ts'
import { SITE } from '../../shared/site.ts'

const HEADING = 'how-it-works'

export function HowItWorks() {
  return (
    <section class="about">
      <h2 class="label" id={HEADING}>
        How it works
      </h2>
      <ol class="steps" aria-labelledby={HEADING}>
        <li>Click Start video call. You are in.</li>
        <li>Share the link.</li>
        <li>They open it and click Join.</li>
      </ol>
      <h2 class="label">Questions</h2>
      <div class="answers">
        <h3>Do I need an account?</h3>
        <p>No. No sign-up, no download, no app. vmux is free and runs in the browser you already have, on a computer or a phone.</p>
        <h3>Is it private?</h3>
        <p>
          Video, sound and chat go from browser to browser, encrypted end to end, directly or through a relay that cannot read them. The server only
          introduces the browsers to each other. It never learns your name and it stores nothing.
        </p>
        <h3>Does the link expire?</h3>
        <p>No. A call lasts while someone is in it, and the link works again whenever you come back. Anyone who has the link can join, so share it with care.</p>
        <h3>Is it an alternative to Google Meet, Zoom or Jitsi?</h3>
        <p>
          For small calls, yes: one click, no account, no host, up to {ROOM_CAPACITY} people. It has no calendar, no recording and no large meetings.
        </p>
        <h3>Can a script or an AI agent start a call?</h3>
        <p>
          Yes. Ask for the address of a new call and share it: <code>curl {SITE}{NEW_ROOM_PATH}</code>
        </p>
      </div>
    </section>
  )
}
