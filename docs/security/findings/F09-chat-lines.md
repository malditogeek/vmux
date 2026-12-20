# F9 · Chat lines are kept without limit

| | |
|---|---|
| Severity | Low |
| Status | Fixed in code on 2026-12-18 |
| Threat model | 2, someone uninvited or misbehaving in the chat |
| Evidence | Code reading |
| Size | Small |

## What was done

- **500 lines are kept** (decision 1, taken as proposed); the oldest go first.
- **5 lines a second per person**, with the same budget the server uses for messages (`shared/messageBudget.ts`). Lines over it are dropped on arrival. Your own lines are not limited.
- **Unread** is counted from a running total of lines in this room, not from the length of the list, so it stays right once old lines are dropped. The chat panel follows the newest line the same way.

## What is wrong

Every chat line that arrives is appended to the room's chat and kept until the person leaves. Each line is capped at 2,000 characters, but the number of lines is not. A participant can send lines as fast as the data channel carries them and exhaust the memory of everyone else's tab, or simply bury the conversation.

It needs someone who is already in the chat, and the cure for the victim is to leave, so the impact is low.

## Where

| File | What it does today |
|---|---|
| `client/session/session.ts` | `receivePeerMessage()`, case `chat`: appends every line |
| `client/session/person.ts` | `appendLine()`: a new array with one more line, no limit |
| `shared/peerMessages.ts` | `MAX_CHAT_LENGTH = 2000` per line |
| `client/screens/Room.tsx` | Renders every line. Unread is `lines.length - linesSeen`, which breaks once old lines are dropped |

## Fix

1. Keep the most recent few hundred lines and drop the oldest. The unread count has to stop relying on the length of the list.
2. Give each person a budget of lines per second. Lines over the budget are dropped on arrival.

## Tests to write first

1. `client/session/session.test.ts`: after more lines than the limit, only the most recent ones remain, in order.
2. `client/screens/RoomScreen.test.tsx`: the unread count stays right after old lines were dropped.
3. `client/session/session.test.ts`, with an injected clock: a burst from one person beyond the budget is dropped, and lines from other people still arrive.

## Done when

- A flood from one participant leaves the tab responsive and other people's lines readable.

## Decisions for Mauro

1. The numbers. My starting points: 500 lines kept, 5 lines a second per person.
