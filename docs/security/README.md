# vmux security

Everything from the security review of 2026-12-18, written down so the work can be picked up later. Most of it was fixed in code the same day; the Status column says what is left.

vmux has been live on Cloudflare since 2026-12-19, with production signaling over HTTP POST. The limits of F4 and the origin check of F6 were rebuilt for that transport; the findings' files describe the WebSocket transport they were found on, which the local Node server still speaks. How the hosting works is in [../cloudflare.md](../cloudflare.md), and what it means for security is in [posture.md](posture.md#the-system-and-its-trust-boundaries). A real relay, Firefox and Safari are still unchecked.

| File | What it is |
|---|---|
| [posture.md](posture.md) | What vmux protects, who has to be trusted, five threat models, and the sources |
| [findings/](findings/) | One file per finding: what is wrong, the evidence, the fix, the tests to write first, and the decisions still open |

## Findings

In the suggested order of work.

| Order | Finding | Severity | Size | Status |
|---|---|---|---|---|
| 1 | [F1 · The safety code can be matched by a middleman](findings/F01-safety-code.md) | High | Large | Fixed in code. Inviting people to compare is undecided |
| 1 | [F13 · The fingerprint comes from SDP text](findings/F13-fingerprint-source.md) | Info | Inside F1 | Fixed in code |
| 2 | [F3 · TURN credentials go to anyone and are minted on every hello](findings/F03-turn-credentials.md) | Medium | Small | Partly: one welcome per socket. Billing alert and lifetime open |
| 2 | [F4 · No limits on sockets or messages](findings/F04-no-limits.md) | Medium | Medium | Fixed in code for both transports, numbers are starting points |
| 3 | [F2 · Person IDs are permanent and can be squatted](findings/F02-person-ids.md) | Medium | Medium | Fixed in code |
| 4 | [F5 · The page ships without security headers](findings/F05-security-headers.md) | Medium | Small to medium | Fixed in code. Check the live site |
| 5 | [F7 · Anyone with the ID walks straight in](findings/F07-joining.md) | Medium | Small, or large with a knock | Generated IDs only and an arrival line: fixed in code. Knock undecided |
| 5 | [F8 · Hiding your IP address is possible but hidden](findings/F08-relay-only.md) | Low | Medium | Fixed in code. Not seen through a real relay |
| 6 | [F6 · The WebSocket accepts any Origin](findings/F06-websocket-origin.md) | Low | Small | Fixed in code for both transports |
| 6 | [F9 · Chat lines are kept without limit](findings/F09-chat-lines.md) | Low | Small | Fixed in code |
| 6 | [F12 · Actions pinned by tag](findings/F12-supply-chain.md) | Low | Small | Fixed in code. The first workflow run is unchecked |

Why this order:

1. **F1** first: the product's central promise rests on it.
2. **F3 and F4** together: small server changes that bound the bill and the abuse.
3. **F2**: removes the permanent ID.
4. **F5**: headers in the Node server and in the `_headers` file Cloudflare serves the site with, both from `server/securityHeaders.ts`.
5. **F7 and F8**: what people in a chat can see and choose.
6. The rest as convenient.

## Picking one up

1. Read the finding's file. Settle its "Decisions for Mauro" before writing code.
2. If the finding names an experiment, write a script that shows the problem and watch it show it. The scripts named in the findings were throwaway code and are not in the repository.
3. Write the listed tests first, then the fix. The usual rules in `AGENTS.md` apply.
4. Run the experiment again and check the finding's "Done when".
5. Set the status here and in the finding's file, and correct [posture.md](posture.md): its short version, its threat model and its controls table.

## Decisions waiting for Mauro

Mauro was away while the work was done, so wherever a finding recommended something, that was built. The picks are in the middle column and every one of them is cheap to change.

| Finding | Decision | Built for now |
|---|---|---|
| F1 | How to invite people to compare codes | Nothing |
| F1 | The words for a failed check; 12 digits or fewer | "Safety check failed"; 12 digits |
| F1 | Beyond the plan: one transport per call, no code when fingerprints disagree, one certificate for the whole call | All built |
| F2 | A fresh ID per connection or per room entry | Per connection |
| F2 | Beyond the plan: the `rejected` message is gone entirely | Removed |
| F3 | A billing alert or a hard cap on the relay; the longest relayed call to support | Nothing. More urgent now that F8 offers relayed calls to everyone |
| F4 | The limits | WebSocket: 10 s to say hello, 200 connections, 12 per address, 300 messages a second, 1 MB unread. POST: 200 mailboxes, 12 per address, 300 frames a second, 256 KB unread, 64 KB a request, forgotten after 15 s without a collection |
| F5 | HSTS preload | No preload. One copy of the values now, in `server/securityHeaders.ts` |
| F6 | What the server accepts as its own origin | `Origin` must equal the host that was asked, on both transports |
| F7 | Whether a knock is wanted; the words for an arrival | No knock; "KXQ2 joined." for six seconds |
| F7 | Beyond the plan: `peerPresent` says whether the person just arrived | Built |
| F8 | The wording of the choice; relay-only as default or not | "Hide my IP address", off by default |
| F8 | What happens when someone chose to hide their address and there is no relay to give | Decided 2026-12-18: nobody connects and a note says so, with the switch to turn it off. Open: whether that person should stay out of the room instead of showing the others an empty tile |
| F9 | Lines kept and lines per second | 500 and 5 |

## Only Mauro can check

- A relayed call with a real TURN key: one that starts hidden, and one switched to hidden while running (F8).
- After a deploy: the first run of the workflow with pinned actions (F12). The headers of the live site (F5) were checked on 2026-12-19, see [../cloudflare.md](../cloudflare.md).
- Tabs left open from before the deploy need a reload. Until then they show no safety code and two of them may not connect to each other (F1, F2).
- Links to rooms with hand-picked names, such as `/room/friends`, stop working (F7).

## What the review did not cover

- The limits and the origin check on the live site.
- Firefox and Safari.
- A complete bridging attack through a modified server.
- What Cloudflare does to a relayed call when its credential expires.
- The Cloudflare account itself: who can sign in, and what the deploy token may do.
