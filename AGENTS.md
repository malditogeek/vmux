# vmux — guide for coding agents

vmux is a browser app for private peer-to-peer video chats over WebRTC: start a room, share its ID, others join through a lobby.
A small server only introduces people to each other (signaling) and hands out Cloudflare TURN credentials.
Chat, audio and video go browser to browser, encrypted by WebRTC.

vmux is a one-click-to-meeting project and should stay one: one click starts a call, one link joins it. Favour simplicity everywhere.

`GET /new` makes up a room for whoever asks: a browser is sent to it, a program gets its link as JSON. Nothing is stored, so a room needs no lifetime.

Signaling has two transports over the same rules, and each host speaks one:

- **Cloudflare (production, `vmux.co`)**: HTTP POST with long polling, answered by a Worker and one Durable Object. Free tier.
- **Node (local, Docker)**: WebSocket.

Hosting on Cloudflare (services, free tier budget, deploying): `docs/cloudflare.md`

Security: `docs/security/` (posture and threat models, one file per open finding, and the order to fix them)

```
 Browser (Preact)                              Cloudflare (vmux.co)        or  Node server (local)
 ┌──────────────────────────────────┐  POST    ┌──────────────────────┐       ┌─────────────────────┐
 │ screens/  → Session (signals)    │◄────────►│ worker/main.ts       │       │ signaling.ts        │
 │ Session   → one PeerLink each    │/signaling│  └ Durable Object    │  /ws  │  (WebSocket glue)   │
 │ PeerLink  → RTCPeerConnection    │          │    postOffice.ts     │◄─────►│ httpServer.ts       │
 │            + data channel "vmux" │          │    (mailboxes)       │       │  (serves dist/)     │
 └───────────────┬──────────────────┘          └──────────┬───────────┘       └──────────┬──────────┘
                 │ WebRTC (DTLS/SRTP)                      └──── switchboard.ts ───────────┘
                 ▼ direct, or via Cloudflare TURN               presence.ts   (who is together)
                                                                iceServers.ts (Cloudflare TURN)
```

## Where things live

| Path | What |
|---|---|
| `shared/` | Rules both sides use: person ids, person names, room names, server protocol (`messages.ts`), its POST transport (`postSignaling.ts`), peer protocol (`peerMessages.ts`), what a still may be (`still.ts`) |
| `server/presence.ts` | Pure model: who is together, what each connection is told. Most server logic lives here |
| `server/switchboard.ts` | What a connection says, applied to `Presence`, and who is told. Shared by both transports |
| `server/signaling.ts` | WebSocket transport: sockets, heartbeat, limits |
| `server/postOffice.ts` | POST transport, pure model: one mailbox per tab, held collections, absence |
| `server/postEndpoint.ts` | POST transport, HTTP side: origin, size, status codes. Web-standard `Request` and `Response` |
| `server/newRoom.ts` | `GET /new`: a redirect for browsers, the link as JSON for programs. Pure, used by both hosts |
| `server/pages.ts` | The four documents the build makes from `index.html`: home and FAQ (each with its screen in it, for search engines; the home page describes the site and lists the app's features as structured data, the FAQ page gives its questions and answers as structured data, read from its own markup), room and not found (both kept out of search) |
| `server/appManifest.ts` | The web app manifest that lets phones install vmux: name, colours, home screen icons (`client/public/icons/`, `apple-touch-icon.png`) and a "New call" shortcut. No service worker: a call needs the network |
| `server/crawlerFiles.ts` | `robots.txt`, `sitemap.xml` and `llms.txt`, made from the same constants as the code |
| `shared/site.ts` | The public address, `https://vmux.co`, for everything that must name it |
| `worker/main.ts` | Cloudflare Worker and its Durable Object: the only code that needs Cloudflare's runtime |
| `worker/assetHeaders.ts` | The `_headers` file Cloudflare serves the site with, made from `server/securityHeaders.ts` |
| `worker/assetRewrites.ts` | The `_redirects` file that makes Cloudflare answer every `/room/*` with the room page |
| `cloudflare.config.ts` | What is deployed to Cloudflare: Worker, assets, domain, bindings |
| `client/session/session.ts` | Client state (Preact signals): the room's people, chat, your name, local media and its quality, the screen you share |
| `client/signaling/` | `SignalingClient` over a socket: `browserSocket.ts` (WebSocket) or `postSocket.ts` (POST). `main.tsx` picks by build |
| `client/rtc/peerLink.ts` | One WebRTC connection per person, perfect negotiation, the `vmux` data channel and the `vmux-stills` one (unordered, never retried) |
| `client/rtc/` | Camera, mic and screen capture (`media.ts`), video qualities and when a crowd holds them (`videoQuality.ts`), stills taken from the camera (`browserStill.ts`, `stillSize.ts`), Opus silence suppression (`opusDtx.ts`), which video codecs to prefer: VP9, or H.264 while a crowd holds the quality, as browsers usually encode it in hardware (`videoCodecs.ts`), mic level, safety code |
| `client/install/` | Offering to install vmux on a phone: when (`installOffer.ts`, pure) and the browser's install event (`browserInstallOffer.ts`). Shown on the home page only, by `InstallPanel` |
| `client/backdrop/` | The liquid colour canvas behind the app: `liquid.ts` paints one frame (pure), `browserLiquid.ts` runs it |
| `client/screens/`, `client/components/` | Preact UI: `Home` (start or join), `Faq` (how it works, the questions, room size and quality, at `/faq`), `RoomScreen` (`Lobby`, then `Room`). The logo in a call opens `AboutDialog`: links to the FAQ and the source, and live `CallStats`. Icons live in `components/Icon.tsx` |
| `client/screens/screenMarkup.tsx` | The home and FAQ screens as HTML, which the build puts in their pages so they read without a script |
| `client/rtc/callStats.ts` | What `getStats()` says about a connection, read into route, encryption, media streams and data channels. Pure; `components/callStatsText.ts` puts it in words, `components/callPictures.ts` lays out the mesh drawing and the traffic chart |
| `client/fonts/` | Geist Mono, cut down to the two weights the screens use (400 and 500). Imported from `tokens.css`, so the build fingerprints it and browsers keep it for good |
| `client/tokens.css`, `client/styles.css` | Design tokens and styles. Rules: `docs/design-guidelines.md` |
| `client/testing/` | Fakes: WebSocket, RTCPeerConnection network, signaling hub, storage, mic meter, display to capture |
| `e2e/` | Playwright tests with fake camera and microphone |
| `scripts/deploy.sh` | `npm run deploy`: check, build and upload to Cloudflare, then check the live site (`scripts/check-live.sh`). From a container: `docker compose --profile deploy run --build --rm deploy`, with the token and account ID in `.env` |
| `.github/workflows/deploy.yml` | On push to `main`: check, then `npm run deploy`. The deploy is skipped, with a notice, until its secret and variable are set |

## Check your work

Run these directly with npm. You do not need Docker.

| Command | Checks | When |
|---|---|---|
| `npm run check` | typecheck + lint + all unit and integration tests (~5 s) | after every change |
| `npm run test:watch` | tests in watch mode | while doing TDD |
| `npm run build` | production bundle for the Node server builds | before finishing a task |
| `npm run build:cloudflare` | Worker and site for Cloudflare build into `.cloudflare/output/` | after changing `worker/`, `cloudflare.config.ts` or `vite.config.ts` |
| `npm run e2e` | two real browsers start and join a video chat, rename, chat, share a screen and compare safety codes; `/new`, the served pages and 404s; screenshots and console logs land in `e2e/artifacts/` | after changing screens, calls or what is served |
| `npm run e2e:cloudflare` | the same, against the Worker in Cloudflare's local runtime with POST signaling | after changing signaling |

**Done means:** `npm run check` and `npm run build` pass, and for anything touching screens, calls or signaling, `npm run e2e` and `npm run e2e:cloudflare` pass too.

`npm run e2e` needs Chromium (`npx playwright install chromium`). If your sandbox cannot download it, say so in your report and ask Mauro to run `docker compose --profile e2e run --build --rm e2e`. Never claim e2e passed without running it.

To look at the app: `npm run dev` (Vite + WebSocket signaling on http://localhost:5050), or `npm run build && npm start` (http://localhost:5000). As it runs on Cloudflare: `npm run dev:cloudflare` (Vite + the Worker with POST signaling, same port), or `npm run preview:cloudflare` for the built version.

## House rules

- One click to a meeting. Favour simplicity everywhere: in what people see, in the code and in how it runs. If a change adds a step before the call, a setting, an account or a moving part, question the change first.
- Test first: write the failing test, watch it fail, make it pass.
- No code comments. Lint (oxlint, with our rule in `lint/vmuxRules.js`) fails on any comment. Use expressive names instead.
- Domain names over implementation names. Small functions, one responsibility each.
- Minimal dependencies. Ask before adding one.
- TypeScript stays erasable (no enums, no parameter properties, `.ts` import extensions) so `node server/main.ts` runs without a build.
- The home and FAQ pages are what search engines and link previews read. Their words live in `Home` and `Faq`, their titles and descriptions in `server/pages.ts`. Keep them true and keep one click in front.
- Everything on Cloudflare stays in the free plan. Before adding a Cloudflare service or changing how often the browser calls the Worker, check the budget in `docs/cloudflare.md`.
- `server/` code that the Worker imports must run in both runtimes: no Node HTTP, files or sockets there. `tsc -p worker` (part of `npm run check`) catches browser APIs there, but not Node ones: that code uses `node:crypto`, so Node's types are loaded. Check its imports by eye.
- Anything arriving over the network is untrusted: parse it with the validators in `shared/` and drop what doesn't parse.
- Log the bare minimum. The server logs one line when a conversation starts and nothing else: no person ids, room names or IPs. Crashes still reach stderr.
- The server never learns names. People tell each other their names over the data channel.
- Screens follow `docs/design-guidelines.md`: a black and white interface on dark panels over the liquid colour canvas, tokens only, at most one inverted control per screen, icons from `Icon.tsx`, no text directly on the canvas.
- Tests never touch the network, real devices, sleeps or each other's state. Inject browser APIs and use the fakes in `client/testing/`. Use `vi.waitFor` / `waitFor` instead of sleeping.

## Recipes

**Add a server ↔ client message**
1. `shared/messages.test.ts`: round-trip and rejection cases. Then add the type and parser branch in `shared/messages.ts`.
2. `server/presence.test.ts`: who receives what. Then `server/presence.ts`.
3. If clients send it: handle it in `server/switchboard.ts` (`handle`), with a case in `server/signaling.test.ts` and one in `server/postOffice.test.ts`.
4. `client/session/session.test.ts`: the effect on the client. Then `Session.receive`.

**Add a peer ↔ peer message (over the data channel)**
1. `shared/peerMessages.test.ts`, then `shared/peerMessages.ts`.
2. `client/session/session.test.ts` with two sessions, then `Session.receivePeerMessage`.

**Add a screen element**
1. Component test in `client/components/*.test.tsx` or `client/screens/*.test.tsx`, using `createFixture()` from `client/testing/sessionFixture.ts` for a real `Session` over fakes.
2. Extend `e2e/smoke.spec.ts` if it changes the main flows.
