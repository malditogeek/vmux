# F3 · TURN credentials go to anyone, last a day, and are minted on every hello

| | |
|---|---|
| Severity | Medium |
| Status | Partly fixed on 2026-12-18. The Cloudflare account work and the lifetime are open |
| Threat model | 3, abuse of cost and availability |
| Evidence | Experiment `probe.mjs`, line 2, and code reading |
| Size | Small for the server part; the lifetime needs a test against Cloudflare first |

## What was done

- **One welcome per socket** (fix 1): done. A repeated hello gets nothing and the credential source is asked once. The rewritten probe reports 1 welcome for 50 hellos.
- **Limits and origin** (fixes 4 and 5): done in [F4](F04-no-limits.md) and [F6](F06-websocket-origin.md).
- **Billing alert or cap** (fix 2): not done. It is work in the Cloudflare account.
- **Shorter lifetime** (fix 3): not done. It needs the relay test under "Not checked", which needs a real TURN key.
- **Caching one credential set**: not done, not decided.

[F8](F08-relay-only.md) now offers relayed calls to everyone, which makes the billing alert more urgent than it was.

## What is wrong

Cloudflare bills the relay by the gigabyte: the first 1,000 GB a month are free, then $0.05 per GB. Nothing on our side caps it.

- **Anyone gets credentials.** Open a socket, send `hello` with any ID, and the `welcome` carries Cloudflare TURN credentials. No room, no page, no proof of anything.
- **They last 24 hours** (`CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS`), and work from anywhere, for any traffic.
- **Every hello mints a new set.** `Presence.hello` ignores a second hello on the same socket, but `signaling.ts` then still sees `personOf(socket) === message.id` and sends another `welcome`, which calls Cloudflare again. One socket can drive unlimited calls to the Cloudflare API with our token.

For a service with no accounts, the credentials cannot be made secret. What can be done is to hand out fewer, shorter ones, and to know when the bill moves.

## Evidence

`probe.mjs`: 50 hellos on one socket gave 50 welcomes. No TURN key was set locally, so the calls to Cloudflare themselves were not observed; that each welcome makes one is read from `welcome()` in `server/signaling.ts`.

## Where

| File | What it does today |
|---|---|
| `server/signaling.ts` | `handle()`, case `hello`: welcomes whenever the socket's person matches the ID in the message |
| `server/presence.ts` | `hello()` returns nothing for a connection that already said hello |
| `server/iceServers.ts` | Asks Cloudflare for credentials with `ttl` 24 hours, once per welcome |

## Fix

1. **One welcome per socket.** Welcome only when `hello` was accepted for the first time. A repeated hello gets nothing.
2. **Set a billing alert and, if Cloudflare offers one, a usage cap** on the TURN key. This is account work for Mauro, outside the repository.
3. **Shorten the lifetime**, once we know what happens to a running call when its credential expires (see "Not checked"). If Cloudflare cuts the call, the client needs a way to fetch fresh credentials mid-call before the lifetime can drop below the longest call we want to support.
4. The limits in [F4](F04-no-limits.md) bound how many sockets, and so how many credential sets, one address can get.
5. [F6](F06-websocket-origin.md) stops other websites from using our relay through their visitors' browsers.

An option to weigh: cache one credential set on the server for a few minutes and give the same set to everyone who says hello in that window. That caps calls to Cloudflare at a handful per hour whatever arrives. The cost is that one leaked set cannot be told apart from the others.

## Tests to write first

1. `server/signaling.test.ts`: a second hello on the same socket gets no second welcome, and the credential source is asked exactly once.
2. `server/iceServers.test.ts`: the requested lifetime, when it changes.

## Done when

- `probe.mjs` line 2 reports 1 welcome.
- A billing alert exists on the Cloudflare account.
- The lifetime question is answered and written here.

## Decisions for Mauro

1. Is a billing alert enough, or do you want a hard cap that turns the relay off for the rest of the month?
2. How long should the longest relayed call be allowed to last? That sets the shortest safe lifetime.

## Not checked

- What Cloudflare does to a relayed call when its credential expires. The public documentation does not say. To find out: set the lifetime to two minutes locally, start a call with `?relay` on both sides, and watch for five minutes.
- Whether Cloudflare offers a spending cap for TURN.
