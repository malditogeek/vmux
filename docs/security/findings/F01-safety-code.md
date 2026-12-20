# F1 · The safety code can be matched by a middleman

| | |
|---|---|
| Severity | High |
| Status | Fixed in code on 2026-12-18. One decision open (inviting people to compare) |
| Threat model | 1, a hostile signaling server |
| Includes | [F13](F13-fingerprint-source.md) |
| Evidence | Experiments `birthday.ts` and `roleTrick.ts` |
| Size | Large: new peer messages, a new exchange, interface copy |

## What was done

Built as described under "Fix" below, test first.

- `client/rtc/safetyExchange.ts` holds the exchange: state in, message in, state and messages out. `PeerLink` only feeds it, one step at a time, in the order the messages arrive.
- `shared/peerMessages.ts` has the three messages: `safetyCommit`, `safetyNonce`, `safetyReveal`. Each value is 64 lowercase hex characters; anything else does not parse.
- The side that created the data channel commits. The hash input is `JSON.stringify` of a label, the committer's fingerprint, the other fingerprint, the committer's value and the other value. The commitment is the hash of a different label and the value.
- Fingerprints come from the certificates in use ([F13](F13-fingerprint-source.md)).
- A reveal that does not match, a message out of turn, a repeated message or a commit at the committing side ends the exchange. The tile then says "Safety check failed" and never goes back to digits.
- `safetyCode(localSdp, remoteSdp)` is gone.
- The About text is unchanged. With the exchange it says what is true.

Three things went beyond the plan:

- **One transport per call.** `PeerLink` now asks for `bundlePolicy: 'max-bundle'`. Without it a hostile server could split the call into two transports in the SDP, leave the data channel honest and sit only on the media, with a code that still matched.
- **Disagreeing fingerprints fail the check.** If the connection reports two transports with different certificates, or the SDP fallback finds different fingerprint lines, there are no fingerprints and so no code.
- **One certificate per call, for the whole call.** An independent review of the fix found that the code was checked once and then trusted: a later offer naming another certificate was applied like any other. `PeerLink` now remembers the certificate the first description names. A later description that names another one, several different ones or none is refused before the browser sees it, and the tile says "Safety check failed". A check that has failed cannot begin again when the channel opens later. In Chromium the forged offer did not get a middleman in: it was accepted, the encryption was torn down and the call had not come back when the experiment stopped waiting after thirteen seconds (`rekey.mjs`). Other browsers were not tried, so the refusal stays.

Checked: 23 unit tests of the exchange, including a middleman who relays the honest values between two certificates of its own, and one who runs both exchanges itself and answers one person with the value it learned from the other; each time the two people get different codes. Also two sessions over the fakes; the browser test in Chromium, where both screens show the same code and the certificate statistics, not the SDP text, were the source.

Still open:

- **Inviting people to compare** (decision 2). Not built. Mauro did not answer, and when the line goes away again is a design question, not a security one.
- **The role trick still works** (`roleTrick.ts`): a server can still make both people offer first. It no longer helps, because no value the middleman picks last decides the code.
- **Old tabs.** A tab still running the old page never sends the new messages, so its pairs keep the placeholder until it reloads.
- Decisions 3 and 4 were taken as proposed: "Safety check failed", and 12 digits.

## What is wrong

The safety code is the one thing that lets two people check that nobody sits between them. Today it cannot do that.

- The code is 12 decimal digits, about 40 bits, of SHA-256 over the two certificate fingerprints, sorted.
- A middleman picks its own two certificates, one facing each person, and may make as many as it likes.
- It does not need to hit one particular code. It needs any pair of fake certificates where Ana's code with fake one equals Bob's code with fake two. That is a birthday search: about a million tries per side instead of a trillion.
- Nothing in the code is random per call or fixed before the other side speaks, so the search can run after both real fingerprints are known.

The server also controls who speaks first. The client decides its role from the peer ID the server announces (`polite: this.identity.id < personId`). A server that announces a very low fake ID to both people receives both offers, and so both real fingerprints, before it has to answer either.

## Evidence

- `birthday.ts`: with the real `safetyCode` function, a match after 2,641,497 random fake fingerprints in 14.6 s on one core, and after 1,668,104 in 8.5 s on a second run. Both people saw the same code, which differed from the honest one.
- `roleTrick.ts`: two real sessions with different IDs, each told `0000000000` is present, both sent the first offer.
- Not built: the complete bridging attack. A real one needs a signed certificate per try instead of random bytes. I estimate about a minute on one core; that number is an estimate, not a measurement.

## Where

| File | What it does today |
|---|---|
| `client/rtc/safetyCode.ts` | `safetyCode(localSdp, remoteSdp)`: hash of the two fingerprints, 12 digits in groups of four |
| `client/rtc/fingerprint.ts` | Reads the first `a=fingerprint` line of the SDP text |
| `client/rtc/peerLink.ts` | `announceSafetyCode()` runs once, when the data channel opens |
| `client/session/session.ts` | `polite: this.identity.id < personId`; stores the code on the person |
| `client/screens/Room.tsx` | Shows the code on the tile, or `···· ···· ····` until there is one |
| `client/components/AboutDialog.tsx` | "Read the safety code out loud. If both screens match, nobody is listening in." |
| `shared/peerMessages.ts` | The data channel protocol: `chat` and `name` |

## Fix

Use a commit-then-reveal code, the pattern of ZRTP (RFC 6189), Matrix SAS verification and Vaudenay's protocol. Each side adds a random value, and the first side commits to its value before seeing the other's. A middleman then has to fix everything it controls before it learns what the honest side will contribute, so it gets one blind guess per call: one in a trillion with 12 digits.

```
 the side that opened the data channel            the other side
 nonceA = 32 random bytes
 ── safetyCommit: SHA-256(nonceA) ────────────►
 ◄──────────────────── safetyNonce: nonceB ────   nonceB = 32 random bytes
 ── safetyReveal: nonceA ─────────────────────►   checks nonceA against the commit
 code = 12 digits of SHA-256(label, fingerprintA, fingerprintB, nonceA, nonceB)
```

- **Transport:** three new messages on the existing data channel, added to `shared/peerMessages.ts`. Commit and nonces are 64 hex characters; anything else does not parse.
- **Who commits:** the side that created the data channel (`!polite`). The server influences that role, and it does not matter: whichever role the middleman is handed on each side, it must fix its certificate and its nonce there before it learns the honest nonce.
- **Fingerprints:** those of the certificates the connection really used, not the SDP text (F13). The certificates are fixed by the DTLS handshake, which is finished before the data channel can carry the first message.
- **Hash input:** an unambiguous encoding, for example `JSON.stringify` of a fixed label and the four values, with the committer's fingerprint and nonce first.
- **Failure:** a reveal that does not match the commit, a message out of turn, a repeated message, or a commit arriving at the side that commits, all end the exchange with no code. The tile says so instead of showing digits.
- **Until it completes** the tile keeps the placeholder it shows today.
- **Shape:** a small pure module holds the exchange (state in, message in, state and messages out), so it can be tested without WebRTC. `PeerLink` only feeds it.
- **Old tabs:** a tab still running the old page never sends the new messages, so its pairs show no code until it reloads.

The exchange protects each pair. In a group every pair still has its own code.

## Tests to write first

1. `shared/peerMessages.test.ts`: the three messages round-trip; wrong length, non-hex and missing fields are rejected.
2. The exchange module: both sides derive the same code; changing either fingerprint or either nonce changes it; a reveal that does not match the commit fails; out of turn, repeated and wrong-role messages fail.
3. The same module, as a middleman: relaying the honest nonces between two links whose fingerprints differ gives two different codes.
4. `client/session/session.test.ts` with two sessions: no code before the exchange ends, the same code on both sides after. The fakes in `client/testing/` need to report certificate fingerprints.
5. `client/screens/RoomScreen.test.tsx`: a failed exchange shows the failure on the tile.
6. `e2e/smoke.spec.ts` already compares the two screens. It must keep passing.

## Done when

- The code on both screens comes from the exchange, and `safetyCode(localSdp, remoteSdp)` is gone.
- `birthday.ts` has nothing left to search: no value the middleman picks last decides the code.
- The About text says only what is now true.
- `posture.md` and the README table here are updated.

## Decisions for Mauro

1. **About text until this ships.** The current line overclaims. Proposed for the meantime: "Read the safety code out loud and check both screens match."
2. **Inviting people to compare.** Nothing asks them to today, so most will not. A one-time line on the tile ("Read this code to each other") is the smallest step.
3. **Words for a failed check.** Proposed: "Safety check failed" in place of the digits.
4. **Code length.** With the exchange, 6 digits would already give one in a million per call. I recommend keeping 12: the layout exists and it costs nothing.

## Not checked

- Firefox and Safari, for where the certificate fingerprint can be read (see F13).
