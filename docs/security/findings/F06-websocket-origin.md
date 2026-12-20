# F6 · The WebSocket accepts any Origin

| | |
|---|---|
| Severity | Low |
| Status | Fixed in code on 2026-12-18 |
| Threat model | 3, abuse of cost and availability |
| Evidence | Experiment `probe.mjs`, line 1 |
| Size | Small |

## What was done

`onUpgrade()` in `server/signaling.ts` refuses with 403 unless the host in `Origin` equals the `Host` header. A missing, empty or unreadable `Origin` is refused too, and the refused connection is closed by the server. The rewritten probe reports `refused 403` for a foreign origin and for none, and the browser test still connects.

The POST transport, which production uses, has the same rule: `server/postEndpoint.ts` refuses with 403 unless `Origin` names the host that was asked.

## What is wrong

A page on any other website can open `wss://vmux.co/ws` from its visitors' browsers and use our signaling and our TURN credentials as its own back end. The visitors pay nothing and notice nothing; we pay for the relay.

There are no cookies, so this is not the classic hijacking of a logged-in session. It is free riding.

## Evidence

`probe.mjs`: a socket opened with `Origin: https://evil.example` said hello and got `welcome`.

## Where

`server/signaling.ts`, `onUpgrade()`: it checks the path and nothing else.

## Fix

Refuse the upgrade with 403 unless the `Origin` header names the same host as the `Host` header.

- In development the page and the socket share Vite's host, so the same rule holds.
- No configuration is needed.

This stops browsers on other sites. A script outside a browser can send any `Origin` it likes, so it is no defence against the abuse in [F3](F03-turn-credentials.md) and [F4](F04-no-limits.md); it only closes the cheapest route.

## Tests to write first

1. `server/signaling.test.ts`: an upgrade with a foreign `Origin` is refused; one with no `Origin` is refused; one whose `Origin` matches `Host` is accepted. The existing tests have to send a matching `Origin`.

## Done when

- `probe.mjs` line 1 reports `refused 403`.
- The browser test still connects.
