# F8 · Hiding your IP address is possible but hidden

| | |
|---|---|
| Severity | Low |
| Status | Fixed in code on 2026-12-18. Not seen working through a real relay |
| Threat model | 2 and 4: other participants, and network observers |
| Evidence | Code reading and research |
| Size | Medium: a lobby control, a remembered choice, and applying it to a running call |

## What was done

- **The choice:** a switch, "Hide my IP address", with "Slower. Goes through a relay." under it (decision 1, taken as proposed). It is in the lobby and, for whoever skipped the lobby, in the room under the video quality. Off by default (decision 2).
- **Only when it can work:** it is offered when the `welcome` lists a `turn:` or `turns:` server.
- **It fails closed** (Mauro's decision, 2026-12-18). Someone who chose to hide their address and is online while the server has no relay to give (a Cloudflare timeout is enough) connects to nobody. The lobby and the room say "Can't hide your IP address right now. Nobody connects until you switch it off.", with the switch right there. Switching it off connects directly, and that choice is remembered.
- **How:** every link of someone who chose to hide is relay-only, whether or not there is a relay. A relay-only link without a relay has no way out. In Chromium (`noRelay.mjs`, `failClosed.mjs`) it sent no candidate and no frame naming an address, both sides stayed unconnected for 45 seconds without giving up, and switching the choice off connected them within 4 seconds.
- **What the others see meanwhile:** a tile for that person with no name, no picture and no code. They are in the chat, as the server sees it, and not connected.
- **Remembered** in `localStorage` as `vmux.hideAddress`, like the video quality.
- **In a running call** each link gets new connection settings and an ICE restart. Switching it off does the same in the other direction.
- `?relay` still forces it, whatever the switch says.
- The home screen says "vmux doesn't hide your IP address unless you tell it to." once a call in that tab has found a relay, and the old line until then: the home screen does not connect to the server, so it cannot know before.

Not checked, because it needs a real TURN key:

- A call that starts relayed, and a call moved onto the relay while running. In Chromium with a relay address that does not answer, the settings were accepted, no error was logged and the old direct path kept carrying the call while the restart tried. So if the relay cannot be reached, the other people keep seeing your address until the connection gives up.
- Switching the choice on mid-call cannot take back an address the other people have already seen.
- What a relay candidate says about the address behind it (`raddr`). Chrome and Safari share one engine, whose source blanks it when a link is relay-only. Firefox was not checked, in a browser or in its source.
- Rechecked on 2026-12-20 against the live site from a network that cannot reach the relay: someone hiding sent no candidate and no address, and connected to nobody.

## What is wrong

A direct WebRTC connection shows each person the other's IP address. vmux says so on the home screen, which is honest, but the remedy is out of reach.

- **Relay-only exists.** Adding `?relay` to the address sends everything through Cloudflare, so the other people see Cloudflare's address instead of yours. Nobody who has not read the source knows that.
- **Local addresses are shared too.** Once a page has camera or microphone permission, Chrome puts the real local network address in its candidates instead of an mDNS name. That is how the standard is written (RFC 8828), and every person in the chat receives it.

## Where

| File | What it does today |
|---|---|
| `client/main.tsx` | `relayOnly = new URLSearchParams(location.search).has('relay')` |
| `client/rtc/peerLink.ts` | `iceTransportPolicy: options.relayOnly ? 'relay' : 'all'`, fixed when the link is made |
| `client/screens/Lobby.tsx` | Mic, camera and quality; nothing about addresses |
| `client/screens/Home.tsx` | "vmux doesn't hide your IP address." |

## Fix

Offer "Hide my IP address" as a choice in the lobby, remembered like the video quality.

- It hides your address from the other people. Theirs stay visible to you unless they choose the same.
- It only works when the server has a TURN key. Without one, relay-only means no connection, so the choice must not be offered.
- Whoever starts a chat skips the lobby, so the choice also has to be reachable inside the room, next to the video quality. Changing it there means new connection settings and an ICE restart for every link.
- Relayed traffic is what Cloudflare bills, so this raises the stakes of [F3](F03-turn-credentials.md).
- `?relay` keeps working, as the way to force it for testing.

Cloudflare still sees both addresses, the timing and the volume of a relayed call. It never sees content.

## Tests to write first

1. `client/screens/RoomScreen.test.tsx`: in the lobby, the choice is shown when relay servers are available and absent when they are not.
2. `client/app.test.tsx`: the choice is remembered, and a session started later uses it.
3. `client/session/session.test.ts`: with the choice on, every link is made relay-only; turning it on in a running call restarts the links as relay-only.

## Done when

- A person can hide their address without typing anything into the address bar.
- The home screen line about IP addresses points at the choice.

## Decisions for Mauro

1. The wording. Proposed label: "Hide my IP address". It needs one more line on what it costs: "Slower. Goes through a relay."
2. Whether to make relay-only the default. I would not: it costs money and quality for everyone to protect against people they chose to call.
