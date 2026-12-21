# vmux security posture

Written 2026-12-18 and corrected the same day after most findings were fixed in code. Updated 2026-12-19, when production signaling became HTTP POST on Cloudflare. It covers the signaling server (`server/`, `worker/`), the browser app (`client/`, `shared/`) and how they are deployed (`cloudflare.config.ts`, [../cloudflare.md](../cloudflare.md)).

It says what vmux protects, who it protects against, and where it still falls short. "Today" means the code as it now stands. Each finding says whether it was shown by experiment or only reasoned from the code, and its file says what was done about it.

The experiments were run against the Node server and its WebSocket transport, which is now the local one. Not rechecked over POST: the threat models below. Not checked at all: Firefox and Safari, and a relayed call on the live site.

## The short version

- **Media and chat are encrypted end to end between browsers.** vmux is a mesh: every pair of people has its own WebRTC connection (DTLS-SRTP), and there is no media server in the middle. The TURN relay only ever carries ciphertext.
- **That encryption trusts the signaling server not to attack actively.** This is how WebRTC works without an identity provider (RFC 8827). The safety code exists to remove that trust.
- **The safety code now does its job.** Each side commits to a random value before seeing the other's, so a middleman gets one blind guess per call: one in a trillion. Before the fix a hostile server could make both people see the same code in 14.6 seconds (F1). Nothing in the interface asks people to compare codes yet.
- **The signaling server has limits.** One set of TURN credentials per connection, caps on connections and on messages, and only our own page may connect (F3, F4, F6). A WebSocket has ten seconds to say hello; a POST mailbox has no such deadline and is forgotten 15 seconds after it stops collecting. Anyone can still get 24-hour TURN credentials by asking once, and there is no billing alert on the relay (F3).
- **Nobody has a permanent ID any more.** The server hands out a fresh one for every connection, so there is nothing to recognise across chats and nothing to squat (F2).
- **The page ships with security headers** (F5). Only generated chat IDs are rooms, people are told when someone arrives, and hiding your IP address is a switch in the lobby (F7, F8). Whoever has the chat ID is still let straight in.
- **Still open:** inviting people to compare codes (F1), a billing alert on the relay (F3), a knock before joining (F7), and everything that needs a real relay to check.
- **Solid before and after:** every network message is validated and size-capped, signals only travel between people in the same room, chat cannot inject HTML, chat IDs carry 60 random bits, the server logs almost nothing and never learns names, production dependencies have no known vulnerabilities, and the container runs as a non-root user.

## What we protect

| Asset | Why it matters |
|---|---|
| Video, sound and chat | The whole promise of the product |
| Who is talking to whom, and when | Metadata is often as sensitive as content |
| IP addresses of people in a chat | Reveals rough location and network |
| The owner's money | Cloudflare TURN is billed by the gigabyte past its free allowance. Everything else is on the free plan |
| Availability | People must be able to start and join chats |

## The system and its trust boundaries

```
 Ana's browser ◄═════ media + chat, DTLS-SRTP, direct or via Cloudflare TURN ═════► Bob's browser
        │ https                                                                          │
        ▼                                                                                ▼
 ┌──────────────────────────────── Cloudflare (vmux.co) ────────────────────────────────────┐
 │  pages, JS, CSS ◄─ static assets (CDN)                                                    │
 │  POST /signaling ─► Worker ─► Durable Object: mailboxes + who is together ─► TURN key API │
 └───────────────────────────────────────────────────────────────────────────────────────────┘
```

Who has to be trusted, and for what:

| Party | Trusted for | Not trusted for |
|---|---|---|
| The browser | Everything. It is the trusted base (RFC 8826) | |
| The page's JavaScript, as served | Everything. Whoever can change the served code can do anything the user can | |
| The signaling server | Introducing the right people, handing out relay addresses | Seeing media, chat or names. It cannot listen in unnoticed if people compare their safety codes (F1) |
| Cloudflare TURN | Forwarding packets | Seeing media. It sees IP addresses and traffic volume |
| Other people in the chat | Nothing | They get your media, your name and, unless you hide it, your IP address. Your person ID lasts one connection |

What the hosting means:

| Fact | What it means |
|---|---|
| One party runs everything | Cloudflare serves the page, runs signaling and relays calls. The trust placed in "the signaling server" and in "the page as served" is placed in Cloudflare and in whoever can deploy to the account. The safety code still removes the trust in signaling |
| TLS ends where the code runs | Cloudflare terminates TLS and runs the Worker itself. There is no second server behind it and no hop in between |
| The address the limits count is trustworthy | The Worker reads `CF-Connecting-IP`, which Cloudflare sets itself |
| Signaling is POST requests, not a socket | Each tab gets a mailbox under a random 128-bit key. Whoever holds the key can read and send as that tab until it is forgotten, so the key travels in the request body over TLS, never in a URL, and nothing logs it. Requests must name our own origin (F6) and stay under 64 KB; mailboxes are capped in number, per address, in frames a second and in unread bytes (F4) |
| Nothing about people is stored | The Durable Object keeps mailboxes and presence in memory only and never writes them to its storage. A restart of the object looks to browsers like a dropped connection: they reconnect |
| The bill cannot grow | Everything is on the free plan, which refuses requests past its daily allowance instead of charging. The cost of abuse is availability, not money: about 100,000 signaling requests a day are shared by everyone. TURN is the exception, see F3 |
| Deploying | A Cloudflare API token stored in GitHub deploys the site. Whoever holds it can replace the page for everyone (F12) |

## Controls in place

| Control | Where | Checked how |
|---|---|---|
| Media and data channel encrypted per pair, no media server, one transport per pair | `client/rtc/peerLink.ts` | Code reading, tests |
| Safety code from a commit-then-reveal exchange over the certificates in use; anything out of turn fails the check for good | `client/rtc/safetyExchange.ts`, `client/rtc/fingerprint.ts` | Tests, including two kinds of middleman; Chromium |
| One certificate per call: a later description naming another is refused and fails the check | `client/rtc/peerLink.ts` | Tests; a real ICE restart in Chromium keeps the code |
| Every incoming message parsed by a validator; unknown shapes dropped. Stills are only JPEG or WebP, by their first bytes, up to 64 KB, decoded by the browser into a canvas | `shared/messages.ts`, `shared/peerMessages.ts`, `shared/still.ts` | Code reading, existing tests |
| Size caps: 64 KB per frame, 32,000 characters of SDP, 2,000 per candidate, 2,000 per chat line, 24 per name | same, `server/signaling.ts` | Code reading |
| Signals are only relayed between people in the same room, and the server sets `from` | `server/presence.ts` | Code reading, existing tests |
| Rooms hold at most 12 people | `shared/roomName.ts`, `server/presence.ts` | Existing tests |
| Only generated chat IDs are rooms | `shared/roomName.ts` | Tests |
| A fresh person ID per connection, chosen by the server | `server/presence.ts` | Tests, probe |
| One welcome, and one set of TURN credentials, per socket | `server/signaling.ts` | Tests, probe |
| Ten seconds to say hello; 300 messages a second per socket; 200 sockets, 12 per address; 1 MB unread per socket | `server/signaling.ts`, `server/admission.ts` | Tests, probe, six-person join |
| Refused connections and upgrades for other paths are closed by the server | `server/signaling.ts` | Tests |
| The WebSocket only accepts our own page: `Origin` must equal `Host` | `server/signaling.ts` | Tests, probe |
| Security headers on pages and assets, from the Node server and from the `_headers` file Cloudflare serves the site with | `server/securityHeaders.ts`, `worker/assetHeaders.ts` | Tests, browser test fails on any violation. Live site checked on 2026-12-19 |
| People are told when someone arrives | `client/session/session.ts`, `client/screens/Room.tsx` | Tests, screenshot |
| Hiding your IP address is a visible choice, offered when a relay exists | `client/components/HideAddressSwitch.tsx`, `client/session/session.ts` | Tests, screenshot. Not seen through a real relay |
| Chat keeps 500 lines and takes 5 a second from each person | `client/session/session.ts` | Tests |
| GitHub Actions pinned by commit | `.github/workflows/deploy.yml` | Reading. Not yet run |
| Chat IDs: 12 characters from 32, so 60 bits, from `crypto.getRandomValues`, with no modulo bias | `shared/readableCode.ts` | Code reading |
| Chat text is rendered as text. Only `http(s)` links become links, opened with `noopener noreferrer` | `client/components/ChatText.tsx` | Code reading; no `innerHTML` anywhere in `client/` |
| Names never reach the server | `client/session/session.ts` | Code reading |
| The server logs one line per conversation and nothing about people | `server/signaling.ts` | Code reading |
| Static files cannot escape `dist/` | `server/staticFiles.ts` | Code reading |
| The TURN key is a secret on the Worker, not in the code or the build | [../cloudflare.md](../cloudflare.md) | Reading |
| The container runs as `node`, not root | `Dockerfile` | Code reading |
| No known vulnerabilities in production dependencies | `npm audit --omit=dev` | Run on 2026-12-18: 0 found |
| Every recipient of your media is a visible tile | mesh design | Code reading |

## Threat models

### 1. A hostile signaling server (or anyone who can alter signaling)

**Who:** someone who controls the server or the deploy pipeline.

**Wants:** to listen to a chat without anyone noticing.

**How:** WebRTC keys are authenticated by certificate fingerprints carried in the signaling messages. Whoever relays those messages can swap the fingerprints and bridge the call: Ana connects to the attacker, the attacker connects to Bob, and each thinks they reached the other. RFC 8826 section 4.3 describes exactly this. HTTPS does not help, because the server is the attacker.

**What stops it:** the safety code. Both people read it out; a middleman makes the codes differ.

**How it works now (F1, F13):**

- The side that opened the data channel sends a commitment to a random value. The other side answers with its own random value. The first side then reveals its value, and the other checks it against the commitment.
- The code is 12 digits of a hash over both certificate fingerprints and both values.
- A middleman has to fix its certificates, and its commitment or value, on each side before it learns the honest value from the other. So it cannot search: it gets one guess per call, and 12 digits make that one in a trillion.
- The fingerprints are read from the certificates the connection is using, not from the SDP text. Each pair has one transport, so there is no second certificate to hide behind.
- A message out of turn, a repeated message or a reveal that does not match ends the exchange. The tile says "Safety check failed" and stays that way, and so does the about box.
- The code covers the whole call, not only its start. A later description that names another certificate is refused and fails the check. *Experiment:* without that refusal Chromium accepted such an offer, tore the encryption down and had not brought the call back thirteen seconds later.

**How it failed before:** the code was a hash of the two fingerprints alone, so a middleman could search for two fake certificates that gave both people the same code. *Shown by experiment:* 2,641,497 random fake fingerprints produced a match in 14.6 seconds on one core. The server could also make both people offer first by announcing a low fake ID, and so see both real fingerprints before choosing. That trick still works and no longer helps.

**What is left:**

- Nothing in the interface asks people to compare codes, so most will not. This is now the weakest part.
- In a group there is one code per pair. Six people means five codes each.
- The code says nothing about the page itself. A server that serves different JavaScript can show any code it likes (threat model 5).
- Chromium only. Firefox and Safari were not tested.
- I did not build a full bridging attack against the new exchange. The tests run a middleman that relays the honest values between two certificates of its own, and its two victims get different codes.

**Verdict:** protected for people who compare the codes. Unprotected for those who do not, which today is nearly everyone.

### 2. Someone uninvited in the chat, or a participant who misbehaves

**Who:** a person who obtained the chat ID (forwarded link, shoulder surfing, browser history, a guessable name), or an invited person acting in bad faith.

**Wants:** to watch and listen, to learn IP addresses, to disrupt, or to harass someone later.

**How, and what stops it:**

| Attack | Today |
|---|---|
| Guess a generated chat ID | Not feasible: 60 random bits |
| Open a short, human-chosen room such as `/room/test` | Stopped. Only three groups of four from the generated alphabet are a room (F7) |
| Join with the ID | Let straight in, with no knock and no approval. Everyone's camera and microphone reach the newcomer at once. They appear as a tile, and the bottom bar says who joined for six seconds (F7) |
| Learn everyone's IP address | Works on joining, before anyone reacts, for everyone who has not switched on "Hide my IP address". With camera permission granted, Chrome also reveals local network addresses, not mDNS names (F8) |
| Use somebody else's name | Works. Names are free text and may repeat |
| Flood the chat | Bounded. Five lines a second per person are taken and 500 are kept, so a flood is a nuisance, not a crash (F9) |
| Lock a person out afterwards | Stopped (F2). The server picks every ID, so there is none to claim. *Shown by experiment* before the fix, and shown stopped after it |
| Recognise a person across chats | Stopped (F2). An ID lasts one connection. A name, a face and an IP address still recognise people |
| Inject HTML or script through chat or names | Stopped: rendered as text |
| Send signals to people outside the room | Stopped by the server |

**Verdict:** the chat ID is the only key, and it is a bearer key. That is a fair design for a no-account tool now that people are told when someone arrives. A knock would close the rest, and is not decided.

### 3. Abuse of the service: cost and availability

**Who:** anyone on the internet. No ID or account is needed.

**Wants:** free relay bandwidth, to run up the owner's bill, or to take the service down.

**How:**

| Attack | Today |
|---|---|
| Get TURN credentials | Still works for a script: open a socket with our origin in the header and send `hello`. The reply contains Cloudflare credentials valid for 24 hours (F3) |
| Mint credentials in bulk | One per socket, and 12 sockets per address. *Experiment:* 50 hellos on one socket gave 1 welcome; before the fix, 50 (F3) |
| Use our signaling and relay from another website | Stopped for browsers. *Experiment:* a foreign `Origin`, and none, were refused with 403. A script can send any header (F6) |
| Hold connections open | Bounded. *Experiment:* 12 of 200 silent sockets from one address were let in and none was open after ten seconds (F4). Over POST, the transport in production, there is no hello deadline: an address holds at most 12 mailboxes, 200 exist in total, and each lives while it keeps collecting. Not probed |
| Flood messages | Stopped at 300 messages a second. *Experiment:* a flood of `enter` ended with the socket closed (F4) |
| Fill the server's memory by sending to someone who never reads | Stopped: a socket with more than 1 MB unread is closed. Found by the review of the first fix (F4) |
| Fill the log | Still possible in a small way: two sockets of one attacker entering and leaving a room write a line each time. Nothing is billed for it (F4) |
| Exhaust memory with large frames | Stopped: 64 KB cap, small bounded state per person |
| Ask for new rooms without end (`GET /new`, added 2026-12-20) | Nothing to fill: a room is only a made-up name and nothing is stored. Each request is one Worker request from the shared daily allowance, like a refused signaling request. Any site may read the answer, which holds nothing but the new link. Not probed |

**Verdict:** the exposure that matters is still the relay bill. Cloudflare's first 1,000 GB a month are free and it is $0.05 per GB after that, with no cap and no alert on our side. The hide-my-address switch makes relayed calls ordinary, so set the alert. The cheap availability attacks are bounded per address. What is left is the free plan's daily allowance, which everyone shares and a determined script can use up.

### 4. Network observers and the relay

**Who:** an ISP or Wi-Fi operator, or Cloudflare as relay operator.

**Wants:** to know who talks to whom, when, and from where.

| What they see | Today |
|---|---|
| Media and chat content | Nothing. Encrypted end to end |
| That you use vmux, and when | Visible to your network (connections to vmux.co and to peers or the relay) |
| The chat ID | Hidden from the network by HTTPS. It sits in the URL, so it lands in browser history |
| Peers' IP addresses | A direct connection shows each side the other's address. The page says so ("vmux doesn't hide your IP address unless you tell it to"), and the lobby offers to hide it (F8) |
| Relayed calls | Cloudflare sees both IP addresses, timing and volume, never content |

Hiding your address from the other people is a switch in the lobby and in the room, offered whenever the server has a relay to give (F8). It was not seen working through a real relay. It fails closed: if the server has no relay to give at that moment, someone who chose to hide connects to nobody and is told so, with the switch to turn it off.

**Verdict:** content is safe from observers. Metadata is not, and vmux says so. People can now choose to keep their address from the others in the chat.

### 5. Hostile code in the page

**Who:** an attacker who finds a script injection, compromises a dependency, or takes over the deploy pipeline.

**Wants:** camera, microphone, chat, and the identity stored in the browser.

**How:** the page's JavaScript is fully trusted. Code running in the page can read `localStorage`, record media and show any safety code it likes. No safety code protects against the site itself (RFC 8826).

**What stands in the way today:**

- Four small runtime dependencies (`preact`, `preact-iso`, `@preact/signals`, `ws`), none with known vulnerabilities.
- Preact escapes text, and there is no `innerHTML`, `eval` or dynamic script loading.
- No third-party scripts, fonts or analytics.

**Added (F5, F12):**

- A Content-Security-Policy that allows only our own scripts, styles and connections, and `frame-ancestors 'none'`.
- HSTS, `nosniff`, `Referrer-Policy: no-referrer`, a `Permissions-Policy` that keeps camera and microphone to our own page, and `Cross-Origin-Opener-Policy`.
- The same values from the Node server and from the `_headers` file Cloudflare serves the site with. *Checked:* the browser test fails on any policy violation and passes, and the live site showed the headers on 2026-12-19.
- GitHub Actions pinned by commit, with Dependabot proposing updates.

**What is missing:**

- None of this helps against whoever controls the deploy: they choose the code and the headers. The deploy runs on a stored API token (F12).

**Verdict:** a small attack surface, now with a second line behind it.

## Findings

Severity is my judgement of impact times likelihood for a small public deployment, as it was before the fix. Each ID links to a file with the evidence, the fix, what was done and the decisions still open. The Finding and Evidence columns describe the code as reviewed; the last column says where it stands now.

| ID | Finding | Severity | Evidence | Fix | Now |
|---|---|---|---|---|---|
| [F1](findings/F01-safety-code.md) | The safety code can be matched by a middleman with a birthday search | High | Experiments (collision in 14.6 s; both victims made to offer first) | Replace with a commit-then-reveal code, below | Fixed in code. Inviting people to compare is undecided |
| [F2](findings/F02-person-ids.md) | Person IDs are permanent, shown to every roommate, and can be claimed by anyone while the owner is offline | Medium | Experiment (owner refused) | Let the server assign a fresh ID per connection, or derive the ID from a hash of the secret so only its holder can claim it. Drop the permanent ID from storage | Fixed in code |
| [F3](findings/F03-turn-credentials.md) | TURN credentials go to anyone, last 24 hours, and are minted again on every `hello` | Medium | Experiment (50 for 50) | Answer `hello` once per socket. Shorten the lifetime. Set a billing alert in Cloudflare. Add the limits in F4 | One welcome per socket. Billing alert and lifetime open |
| [F4](findings/F04-no-limits.md) | No limits on sockets or messages; silent sockets live forever | Medium | Experiment | Close sockets that have not said hello within about 10 s. Cap sockets per client address and in total. Cap messages per socket per second | Fixed in code |
| [F5](findings/F05-security-headers.md) | No security headers | Medium | Local check | Add CSP, `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), microphone=(self)` on every page and asset | Fixed in code. Live site checked on 2026-12-19 |
| [F7](findings/F07-joining.md) | Anyone with the ID is let in at once; short guessable room names are accepted | Medium | Code reading | Tell people when someone joins. Consider a knock that someone inside accepts. Consider accepting only generated IDs | Generated IDs only, arrivals announced. Knock undecided |
| [F8](findings/F08-relay-only.md) | Relay-only is hidden behind `?relay`; with camera permission, local addresses are shared too | Low | Code reading, research | Offer "Hide my IP address" in the lobby | Fixed in code. Not seen through a real relay |
| [F6](findings/F06-websocket-origin.md) | The WebSocket accepts any `Origin` | Low | Experiment | Allow only our own origin on upgrade. This stops other websites, not scripts | Fixed in code |
| [F9](findings/F09-chat-lines.md) | Chat lines are kept without limit | Low | Code reading | Keep the last few hundred lines | Fixed in code |
| [F12](findings/F12-supply-chain.md) | Actions pinned by tag | Low | Code reading | Pin actions by commit | Fixed in code. The deploy token is a stored secret |
| [F13](findings/F13-fingerprint-source.md) | The fingerprint comes from SDP text, not from the certificate in use | Info | Experiment: safe in Chromium. Firefox and Safari untested | When fixing F1, take the fingerprint from `getStats()` certificate entries. Both that and `getRemoteCertificates()` matched in Chromium | Fixed in code, with F1 |

### Checked and found fine

- Path traversal in static file serving.
- HTML or script injection through chat, names or room names.
- Chat ID randomness and bias.
- Sending signals to, or impersonating, someone outside your room.
- Decoy fingerprints in SDP, in Chromium.
- Cross-site WebSocket hijacking in the classic sense: there are no cookies to ride on.
- Known vulnerabilities in production dependencies.

### The fix for F1, as built

The pattern ZRTP and Matrix use: commit to a random value before seeing the other side's, then derive the code from both. The attacker then gets one blind guess per call, so 12 digits give odds of one in a trillion and even 6 digits would give one in a million.

```
 opened the data channel                           the other
 valueA = 32 random bytes
 ── safetyCommit: SHA-256(label, valueA) ─────►
 ◄──────────────────────── safetyNonce: valueB ──  32 random bytes
 ── safetyReveal: valueA ─────────────────────►    checks it against the commitment
 code = 12 digits of SHA-256(label, fingerprintA, fingerprintB, valueA, valueB)
```

- The three messages travel over the data channel that already exists.
- The fingerprints are those of the certificates each browser actually used (F13).
- Who commits follows who opened the data channel, which follows the roles the server assigns. It holds whatever those are, because a middleman has to fix its certificate and its value on each side before it learns the honest value.
- People still have to compare the codes. The interface does not invite them to yet.

## What is left, in order

1. **The first run of the deploy workflow** (F12).
2. **A billing alert in Cloudflare** (F3), before relayed calls become ordinary.
3. **A relayed call with a real TURN key** (F8), and with it the shortest credential lifetime that keeps a long call alive (F3).
4. **Invite people to compare codes** (F1). The exchange is only worth what people do with it.
5. **Decide:** a knock (F7).
6. **Firefox and Safari.**

## What was tested, and what was not

Tested on 2026-12-18 against the production build running locally. The scripts were throwaway code and are not in the repository; each finding says what its experiment showed.

Before the fixes:

- `birthday.ts`: the safety code collision.
- `roleTrick.ts`: a fake low peer ID makes both clients send the first offer.
- `sdpFingerprint.mjs`: five decoy fingerprint placements plus a control, in headless Chromium.
- `probe.mjs`: foreign origin, repeated hello, ID squatting, silent sockets, message flood, response headers.

After them:

- `probeAfter.mjs`: the same six probes, each now refused, bounded or answered with headers.
- `sixPeople.mjs`: six browsers join one chat with the limits on, and every tile gets its code.
- `rekey.mjs`: a forged offer with another certificate, sent into a running call between two plain connections.
- `noRelay.mjs` and `failClosed.mjs`: someone who chose to hide their address while there is no relay sends no candidate and connects to nobody, and connects once they switch it off.
- An independent review of the whole change. What it found is fixed and noted in F1, F4, F8 and F13; what it left open is in F4.
- The unit, integration and browser tests, which now cover each fix.

Not tested:

- The limits and the origin check on the live site, beyond the refusals listed in [../cloudflare.md](../cloudflare.md).
- A call through a real relay, started hidden or switched to hidden while running.
- Firefox and Safari.
- A complete bridging attack through a modified server.
- What Cloudflare does to a relayed call when its credential expires. The public documentation does not say.
- The Cloudflare account itself: who can sign in, and what the deploy token may do.

## Sources

Standards:

- [RFC 8826: Security Considerations for WebRTC](https://www.rfc-editor.org/rfc/rfc8826.html)
- [RFC 8827: WebRTC Security Architecture](https://datatracker.ietf.org/doc/html/rfc8827)
- [RFC 8828: WebRTC IP Address Handling Requirements](https://datatracker.ietf.org/doc/rfc8828/)
- [RFC 8122: fingerprints in SDP](https://www.rfc-editor.org/rfc/rfc8122.txt)
- [RFC 6189: ZRTP](https://tools.ietf.org/html/rfc6189)
- [W3C WebRTC specification](https://w3c.github.io/webrtc-pc/)

Short authentication strings and fingerprints:

- [Vaudenay, Secure Communications over Insecure Channels (CRYPTO 2005)](https://www.iacr.org/archive/crypto2005/36210303/36210303.pdf)
- [Matrix client-server API: SAS verification](https://spec.matrix.org/v1.3/client-server-api/)
- [ePrint 2025/1598: short authentication strings and out-of-band channels](https://eprint.iacr.org/2025/1598.pdf)
- [The Effect of Length on Key Fingerprint Verification Security and Usability](https://arxiv.org/pdf/2306.04574)
- [Security and Usability Aspects of Man-in-the-Middle Attacks on ZRTP](https://pdfs.semanticscholar.org/d66a/a068450b740215348054e8cc97da30164a10.pdf)

IP addresses and relays:

- [Chrome: private IP addresses changing to mDNS hostnames](https://groups.google.com/g/discuss-webrtc/c/6stQXi72BEU)
- [Measurement study of WebRTC address leaks across browsers (arXiv 2510.16168)](https://arxiv.org/pdf/2510.16168.pdf)
- [Enable Security: TURN server security best practices](https://www.enablesecurity.com/blog/turn-security-best-practices/)
- [Cloudflare Realtime: generate TURN credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/)
- [MDN: RTCDtlsTransport.getRemoteCertificates()](https://developer.mozilla.org/en-US/docs/Web/API/RTCDtlsTransport/getRemoteCertificates)

Web and WebSocket hardening:

- [OWASP WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)
- [OWASP Secure Headers Project: response headers](https://secure-headers-project.owasp.org/response-headers/)
