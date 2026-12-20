# F7 · Anyone with the ID walks straight in, and short room names are guessable

| | |
|---|---|
| Severity | Medium |
| Status | Steps 1 and 2 fixed in code on 2026-12-18. The knock is not decided |
| Threat model | 2, someone uninvited or misbehaving in the chat |
| Evidence | Code reading |
| Size | Small for generated IDs only; small for announcing arrivals; large for a knock |

## What was done

- **Step 1, only generated IDs are rooms:** `shared/roomName.ts` accepts three groups of four from the readable alphabet, in any letter case, and nothing else. `enter` with another name does not parse, and `/room/test` shows "Nothing here." Links to rooms with names of the old kind stop working.
- **Step 2, saying when someone arrives:** the bottom bar shows "KXQ2 joined." for six seconds, as a `role="status"` line that screen readers read out. It says "Someone joined." until the name is known, and goes away early if that person leaves.
- **Step 3, a knock:** not built (decision 1, taken as recommended).

Step 2 needed one protocol change the plan did not foresee. A client could not tell someone arriving from someone who was already there when it entered, because both came as `peerPresent`. The server now adds `justArrived` to `peerPresent`: true for the people inside, false for the newcomer. The server decides it, not the newcomer, so a person cannot hide their own arrival.

## What is wrong

The chat ID is the only key, and whoever holds it is in.

- **No warning.** A newcomer who presses Join gets everyone's camera, microphone and IP address at once. They do appear as a tile, but nothing draws attention to it, and by then the media is flowing.
- **The ID travels.** It sits in the address, so it lands in browser history, in forwarded messages and on shared screens.
- **Short names are valid rooms.** Generated IDs carry 60 random bits and cannot be guessed. But the server accepts any name of 1 to 40 characters from `a-z 0-9 _ -`, so `/room/test` or `/room/standup` is a room that anyone can try.

A bearer link is a fair design for a tool with no accounts. The gaps are that people are not told when someone arrives, and that weak IDs are allowed at all.

## Where

| File | What it does today |
|---|---|
| `shared/roomName.ts` | `ROOM_NAME_PATTERN = /^[a-z0-9_-]{1,40}$/`; `createRoomName()` makes `xxxx-xxxx-xxxx` |
| `shared/messages.ts` | `enter` accepts any name `normalizeRoomName` accepts |
| `server/presence.ts` | `enter()`: joins unless the room is full |
| `client/screens/Room.tsx` | A new person is a new tile, nothing more |

## Fix

Three steps, independent of each other.

1. **Only generated IDs are rooms.** Tighten the pattern to the shape `createRoomName` makes: three groups of four from the readable alphabet. Typed and pasted IDs already go through `roomNameFrom`. Many tests use names like `team-a` and need new ones.
2. **Say when someone arrives.** A short line that a person joined, read out to screen readers, so nobody is in the room unnoticed. The design guidelines allow words that earn their place; this one does.
3. **A knock**, if wanted: the newcomer waits until someone inside lets them in. The server has to enforce it, or a modified client just skips the wait. That means new messages (`knock`, `admit`, `turnedAway`), a waiting state in `Presence`, and a rule for the empty room (the first person walks in). It changes the product: nobody can join a chat while the people inside are away from the screen.

## Tests to write first

For step 1:

1. `shared/roomName.test.ts`: a generated ID is accepted in any letter case; `test`, a 40 character name and a wrong-length group are rejected.
2. `shared/messages.test.ts`: `enter` with a short name does not parse.
3. `client/app.test.tsx`: `/room/test` shows "Nothing here."

For step 2:

4. `client/screens/RoomScreen.test.tsx`: when a person arrives, a status line says so; it is gone after they have been there a while or when the next thing happens.

Step 3 needs its own design before tests.

## Done when

- Steps 1 and 2 are in and the browser test passes.
- Step 3 is decided, either built or written down as not wanted.

## Decisions for Mauro

1. Is a knock wanted? I would ship steps 1 and 2 and decide the knock after using it for a while.
2. The words for an arrival. Proposed: "KXQ2 joined."
