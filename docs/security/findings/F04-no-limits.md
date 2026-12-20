# F4 · No limits on sockets or messages

| | |
|---|---|
| Severity | Medium |
| Status | Fixed in code on 2026-12-18, with the numbers below taken as starting points |
| Threat model | 3, abuse of cost and availability |
| Evidence | Experiment `probe.mjs`, lines 4 and 5 |
| Size | Medium |

## What was done

| Limit | Value | Where |
|---|---|---|
| Time to say hello | 10 s, then the socket is closed | `server/signaling.ts` |
| Messages per socket | 300 a second, counted whether they parse or not; one more closes the socket | `shared/messageBudget.ts` |
| Sockets in total | 200; the upgrade is refused with 503 | `server/admission.ts` |
| Sockets per address | 12; the upgrade is refused with 429 | `server/admission.ts`, `server/clientAddress.ts` |
| Unread data waiting for one socket | 1 MB; a socket that lets more pile up is closed instead of being sent more | `server/signaling.ts` |

- **The POST transport**, which production uses, has its own: 200 mailboxes, 12 per address, 300 frames a second, 256 KB unread, 64 KB a request, and a mailbox is forgotten 15 s after it stops collecting (`server/postOffice.ts`, `server/postEndpoint.ts`).
- **The client address** on Cloudflare is `CF-Connecting-IP`, which Cloudflare sets itself. The Node server takes the last entry of `X-Forwarded-For`, or the socket's own address when nothing was forwarded.
- **A place is freed** when the underlying connection closes, whichever way it ends.
- **A refused connection is let go.** After the 403, 429 or 503 the server closes the connection itself instead of waiting for the other end.
- **Upgrades for any other path** are answered with 404 and closed in production. Before, such a request was left hanging for good, outside every count. The dev server leaves other paths alone, because Vite's hot reload uses one.
- Nothing here logs.

The last three points and the unread limit came from an independent review of the first version. It showed that two sockets in one room, one sending large signals inside its budget and one never reading, grew the server's memory by 162 MB in six seconds.

The message budget: a six-person join in Chromium sent 12 to 14 messages per person in total, at most 12 in one second. That was on one machine with one network interface and no relay. A real join with several interfaces and relay candidates could be ten times that, so 300 leaves room.

Checked with the rewritten probe: 12 of 200 silent sockets were let in, none was open after the deadline; a flood of `enter` ended with the socket closed. Six people joined cleanly with the limits on.

Worth knowing:

- People behind one shared address (an office, a mobile carrier) share the 12 places.
- A refused client retries with its usual back-off and shows "Reconnecting…".
- Two sockets of one attacker can leave and enter a room 150 times a second each way. Every entry writes one "conversation started" line, so this can still fill the log. A smaller budget for `enter` would stop it; not built.
- Whoever controls the last `X-Forwarded-For` entry can use up another address's 12 places, or dodge its own. On Cloudflare nobody can. On the Node server it depends on what is in front. A copy hosted for real sits behind an HTTPS proxy, because browsers give no camera over plain HTTP, and the entry that proxy appends is the last one: nobody can. Reached directly, as on a developer's machine, any client can. Decided on 2026-12-20: the code stays as it is, and the README says what the proxy must do.

## What is wrong

The signaling server accepts whatever arrives.

- **Silent sockets live forever.** A socket that connects and never says hello is kept as long as it answers pings.
- **No cap on sockets**, in total or per address.
- **No cap on messages.** One socket can send as fast as the network allows. `enter` looks at every online person, so its cost grows with the crowd.

## Evidence

`probe.mjs`: 200 of 200 sockets that never said hello stayed open. One socket sent 20,000 `enter` messages in about 0.6 s and stayed connected.

## Where

| File | What it did |
|---|---|
| `server/signaling.ts` | `sockets.on('connection')`: the heartbeat only drops sockets that stop answering pings |
| `server/presence.ts` | `companionsOf()` and `isRoomFullFor()` scan every online person |

## Fix

1. **Hello deadline.** Close a socket that has not said an accepted hello within about 10 seconds.
2. **Message rate.** A budget per socket, refilled every second. Over budget, close the socket. Joining a full room sends a burst of offers and candidates, so measure a six-person join first and set the budget well above it.
3. **Socket caps.** A total cap sized for the server, and a smaller cap per client address. Refuse the upgrade when over.

Nothing here may log. The house rule is one line per conversation.

## Tests to write first

1. `server/signaling.test.ts`, with an injected clock: a socket that stays silent past the deadline is closed; one that says hello in time is kept.
2. Same file: a socket that exceeds the message budget is closed; a normal join burst is not.
3. Same file: the upgrade is refused past the total cap and past the per-address cap; a closed socket frees its place.

## Done when

- `probe.mjs` line 4 reports 0 of 200 after the deadline.
- `probe.mjs` line 5 ends with the socket closed.
- A six-person call still joins cleanly in the browser test.

## Decisions for Mauro

1. The numbers. My starting points: 10 s to say hello, 200 sockets in total, 12 per address (two rooms' worth of tabs behind one home router), and a message budget set from the measured join burst.

## Related

- [F3](F03-turn-credentials.md): fewer sockets means fewer credential sets.
