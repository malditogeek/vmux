# F2 · Person IDs are permanent, shown to roommates, and can be squatted

| | |
|---|---|
| Severity | Medium |
| Status | Fixed in code on 2026-12-18 |
| Threat model | 2, someone uninvited or misbehaving in the chat |
| Evidence | Experiment `probe.mjs`, line 3 |
| Size | Medium: protocol change on both sides, the fakes and many tests |

## What was done

Built as described under "Fix" below, with a fresh ID per connection (decision 1, taken as recommended).

- `hello` carries only the secret. An `id` sent by an old tab is ignored.
- `Presence` keys people by the hash of the secret for replacing an older tab, and draws a new random ID for every connection, again if the one it drew is in use.
- `welcome` carries `you`. The client uses it to decide who is polite and stores no ID. An ID left in `localStorage` by an older version is dropped on the next visit.
- `rejected` is gone from the protocol altogether, not only its `taken` reason. The server never sent `invalid`, so with `taken` removed nothing could send the message. A malformed hello is dropped by the parser; a WebSocket then closes at the hello deadline ([F4](F04-no-limits.md)), and a POST mailbox stays unwelcomed until it stops collecting. This differs from the "Related" note below.

Checked with the rewritten probe (`probe.mjs`, line 3): a socket that asks for an ID it learned from a roommate is given a different one, and the returning owner is welcomed.

Old tabs: a tab still running the old page keeps comparing its stored ID with the IDs the server now hands out, so two old tabs can both wait for the other to offer. A reload fixes it.

## What is wrong

Each browser makes one identity on first visit and keeps it forever in `localStorage` (`vmux.identity`): a 10 hex character ID, a secret and a name. It says `hello` with the ID and the secret. The server tells every roommate that ID in `peerPresent`.

Two problems follow.

- **Lock-out.** The server only compares secrets while the ID is online. Once the owner is offline, anyone who knows the ID can say `hello` with it and any secret. When the owner comes back they are refused with `rejected: taken` and see "vmux is open somewhere else." for as long as the squatter stays. Every person you ever shared a chat with knows your ID.
- **Recognition.** The same ID shows up in every chat, whatever name you use. Two people who meet you in different chats can tell it was the same browser.

## Evidence

`probe.mjs`: a roommate learned `bbbbbbbbbb` from `peerPresent`. After the owner left, a second socket claimed that ID with a different secret and got `welcome`. The returning owner got `rejected:taken`.

## Where

| File | What it does today |
|---|---|
| `client/identity/identity.ts` | Creates and stores `{ id, secret, name }` |
| `shared/personId.ts` | The ID format and `createPersonId` |
| `shared/messages.ts` | `hello { id, secret }`, `welcome { iceServers }`, `rejected { reason: 'taken' }` |
| `server/presence.ts` | `hello()`: keyed by ID; same ID and secret replaces the old connection, same ID and another secret is rejected |
| `client/session/session.ts` | `polite: this.identity.id < personId` |
| `client/app.tsx` | "vmux is open somewhere else." |

The one thing the permanent ID is used for is noticing a second tab: the same ID and secret arriving again closes the first tab with `replaced`.

## Fix

Stop sending an ID. The server hands one out.

```
 browser                                   server
 ── hello { secret } ───────────────────►  key = SHA-256(secret)
                                           same key already online? replace that connection
                                           id  = fresh random ID for this connection
 ◄── welcome { you: id, iceServers } ────
```

- The secret alone identifies the browser to the server, and only for replacing its own older tab. It is 128 random bits, so nobody else can present it.
- The ID roommates see is new for every connection, so there is nothing to squat and nothing to recognise later.
- `rejected: taken` and its notice disappear. Two browsers cannot collide any more.
- The client keeps using an ID to decide who is polite, but it is the one from `welcome`.
- Stored identities keep working: the old `id` field is ignored.

One step further, optional: a fresh ID for every `enter`, so that someone who meets you in two chats during one visit cannot link them either.

A smaller alternative is to derive the ID from a hash of the secret. That stops squatting with almost no protocol change, but people stay recognisable across chats, so I do not recommend it.

## Tests to write first

Follow "Add a server ↔ client message" in `AGENTS.md`.

1. `shared/messages.test.ts`: `hello` without an ID; `welcome` carries `you`; the old `taken` rejection is gone.
2. `server/presence.test.ts`: two connections with different secrets always coexist; the same secret replaces the older connection; each connection gets a different ID; a reconnecting person gets a new ID and their companions are told the old one left.
3. `server/signaling.test.ts`: `welcome` carries the assigned ID.
4. `client/session/session.test.ts`: the session uses the assigned ID to decide who is polite. The fake hub in `client/testing/` has to assign IDs.
5. `client/identity/identity.test.ts`: a stored identity with an old `id` still loads; a new one has none.
6. `client/app.test.tsx`: the "open somewhere else" case is removed.

## Done when

- `probe.mjs` line 3 can no longer be written: there is no ID to claim.
- No ID is stored in the browser.

## Decisions for Mauro

1. Per connection or per `enter`? I recommend per connection first: it is the smaller change and fixes both problems as found.

## Related

- [F4](F04-no-limits.md): `rejected: invalid` stays for malformed hellos.
