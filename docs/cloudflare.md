# vmux on Cloudflare

vmux runs entirely on Cloudflare's free plan at <https://vmux.co>. The site comes from the CDN, signaling is plain HTTP POST answered by a Worker and one Durable Object, and calls that cannot connect directly relay through Cloudflare TURN.

```
 Browser
   │ GET /, /room/*, /assets/*, …        ┌───────────────────────────────────────────────┐
   ├────────────────────────────────────►│ Static assets (CDN)                           │
   │                                     │ free and unmetered, never runs the Worker     │
   │ POST /signaling · GET /new          ├───────────────────────────────────────────────┤
   │  open · send · collect · close      │ Worker "vmux"            worker/main.ts       │
   ├────────────────────────────────────►│  checks origin and size, reads the address    │
   │                                     │        │ one call per request                 │
   │                                     │        ▼                                      │
   │                                     │ Durable Object "Signaling", named "everyone"  │
   │                                     │  mailboxes + who is together, in memory       │
   │                                     │        │ once per mailbox, at hello           │
   │                                     │        ▼                                      │
   │                                     │ Realtime TURN key API → relay credentials     │
   │                                     └───────────────────────────────────────────────┘
   │ WebRTC, encrypted end to end
   └──► the other browsers, directly or through Cloudflare TURN
```

## Services used

| Service | What vmux uses it for | Free allowance | Past the allowance |
|---|---|---|---|
| DNS and proxy for `vmux.co` (zone on the Free plan) | The domain, TLS certificate, HTTPS | Unlimited | |
| Workers static assets | The built site: HTML, JS, CSS, fonts, icons, `robots.txt`, `sitemap.xml`, `llms.txt`, with the security headers from `_headers` and the room rewrite from `_redirects` | Unlimited requests, no charge | |
| Workers | `POST /signaling` and `GET /new` | 100,000 requests a day, 10 ms CPU each | Requests fail until 00:00 UTC |
| Durable Objects (SQLite-backed class, storage unused) | One object holding every mailbox and who is in which room | 100,000 requests a day, 13,000 GB-s a day | Requests fail until 00:00 UTC |
| Workers Logs | The one line logged when a conversation starts | 200,000 log events a day | Logs are dropped |
| Realtime TURN | Relay for calls that cannot connect directly, or when someone hides their address | 1,000 GB a month | **$0.05 a GB if the account has a payment method.** The only part that can cost money |
| Realtime STUN (`stun.cloudflare.com`) | Finding each browser's public address | Unlimited | |

Not used: KV, D1, R2, Queues, Pages, WebSockets, Cron Triggers.

## What the CDN serves

The build makes three documents from `index.html` (`server/pages.ts`), and Cloudflare picks one by address without running the Worker:

| Address | Answer | Cached by browsers |
|---|---|---|
| `/` | `index.html`: the home screen already in the HTML, title, description, link preview and canonical address | Revalidated every time (`max-age=0, must-revalidate`, Cloudflare's default for assets) |
| `/room/*` | `room.html`, status 200, through the rewrite in `_redirects` (`/room/* /room 200`). Empty until the app draws it, `noindex` | same |
| `/assets/*` | Script, stylesheet and fonts, all fingerprinted by the build | For a year, `immutable` (`_headers`) |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt`, icons, `social.jpg` | The file | Revalidated every time |
| Anything else | `404.html` with status 404 (`notFoundHandling: '404-page'`), `noindex` | same |

Every one of these carries the security headers. Cloudflare compresses text with Brotli or gzip at the edge and serves HTTP/2 and HTTP/3.

## A new room for whoever asks

`GET /new` runs the Worker, which makes up a room name and stores nothing (`server/newRoom.ts`).

| Asked by | Answer |
|---|---|
| A browser (`Accept` names `text/html`) | `302` to `/room/<name>` |
| Anything else | `200 {"url":"https://vmux.co/room/<name>"}`, readable from any site (`access-control-allow-origin: *`) |
| Not `GET` or `HEAD` | `405` |

Both answers are `no-store`, so no cache can hand two askers the same room. Each one costs a Worker request and no Durable Object request.

## How signaling works over POST

The messages are the same ones the WebSocket carries (`shared/messages.ts`). Only the transport differs: each browser tab gets a **mailbox** on the server, and four kinds of request move frames in and out of it (`shared/postSignaling.ts`).

| Request body | Answer | Meaning |
|---|---|---|
| `{"type":"open"}` | `200 {"mailbox":"<key>"}` | A new mailbox under a random 128-bit key |
| `{"type":"send","mailbox":k,"frames":[…]}` | `200 {}` | Frames for the server, in order |
| `{"type":"collect","mailbox":k}` | `200 {"frames":[…]}` | What the server left for this tab. **Held for up to 25 s** until something arrives |
| `{"type":"close","mailbox":k}` | `200 {}` | The tab is leaving |

Refusals: `410` the mailbox is gone, `429` too many mailboxes from this address, `503` full, `403` not from our own page, `413` larger than 64 KB, `400` not understood.

```
 Ana's tab                         Durable Object                         Bob's tab
    │ open ───────────────────────────►│                                      │
    │◄─────────────────── mailbox A ───│                                      │
    │ send [hello, enter room] ───────►│                                      │
    │ collect ────────────────────────►│ (holds the request)                  │
    │◄──────────────────── [welcome] ──│                                      │
    │ collect ────────────────────────►│ (holds…)                             │
    │                                  │◄──────── open, send [hello, enter] ──│
    │◄──────────────── [peerPresent] ──│── [welcome, peerPresent] ───────────►│
    │ send [signal: offer] ───────────►│── [signal: offer] ──────────────────►│
    │               …answer and candidates the same way, then WebRTC connects │
```

- The browser keeps exactly one `collect` in flight, so the server can push at any time, and sends go out on their own requests. Frames that pile up while a send is in flight go together in the next one.
- A mailbox nobody collected from for 15 s is forgotten and the people in its room are told. A tab that closes says so with a `close` that outlives the page.
- Anything that fails (a refused request, a lost network) closes the socket on the browser side, and `SignalingClient` reconnects with a new mailbox, exactly as it does for a dropped WebSocket.
- In the browser this is `client/signaling/postSocket.ts`, a socket made of POST requests that `SignalingClient` cannot tell from a WebSocket. On the server it is `server/postOffice.ts` (the model) behind `server/postEndpoint.ts` (HTTP) inside `worker/main.ts`.

## Staying inside the free plan

**Requests.** Every signaling request is one Worker request and one Durable Object request, each with 100,000 a day. A `GET /new` is one Worker request. Pages, rooms and 404s are static and cost nothing.

| What | Requests |
|---|---|
| A tab that is open and idle on a call page (lobby or room) | 1 every 25 s: about 144 an hour, 3,456 a day |
| A tab on the home screen or the FAQ | None: they never connect to signaling |
| Two people setting up a call | Roughly 30 to 60 in total |
| A full call of 12 for an hour | 66 pairs set up (about 3,000) and 12 tabs idling (about 1,700): roughly 4,700, or 5% of a day |
| What a day holds | About 690 tab-hours, for example 29 tabs open around the clock |

**Duration.** A Durable Object is billed for the time it is active, at 128 MB, and an object with a held `collect` is active. All mailboxes live in **one** object, and time is shared by every request in it, so the worst case is one object busy all day: 86,400 s × 0.128 GB = **11,059 GB-s, under the 13,000 allowed**. One object per room would multiply that by the number of rooms and break the allowance with two busy rooms. That is why vmux goes against the usual "one object per room" advice.

**Nothing is stored.** The object keeps mailboxes and presence in memory and never touches its storage, so there are no storage rows to count. If Cloudflare restarts the object (a deploy does), every browser's next request gets `410` and it reconnects; a call that is already connected is not interrupted, because media does not go through the server.

**What happens at the limit.** On the free plan Cloudflare refuses requests past an allowance instead of charging. People already in a call keep talking; nobody new can connect until 00:00 UTC.

**If vmux outgrows this,** in order of effort: hold collections longer, or move to the paid plan and one object per room.

## Limits on abuse

| Limit | Value | Where |
|---|---|---|
| Mailboxes at once | 200 | `DEFAULT_POST_LIMITS` in `server/postOffice.ts` |
| Mailboxes per address (`CF-Connecting-IP`) | 12 | same |
| Frames a mailbox may send | 300 a second | same |
| Unread frames kept for a mailbox | 256 KB, then it is dropped | same |
| Request size | 64 KB | `MAX_REQUEST_BYTES` in `shared/postSignaling.ts` |
| Who may call | Requests whose `Origin` is the host they were sent to | `server/postEndpoint.ts` |

## Run it locally

| Command | What you get |
|---|---|
| `npm run dev:cloudflare` | Vite with hot reload on <http://localhost:5050>, the Worker and its Durable Object running in Cloudflare's local runtime (workerd), POST signaling |
| `npm run preview:cloudflare` | The built site and Worker, as they will be deployed |
| `npm run e2e:cloudflare` | The browser tests against the built Worker |
| `npm run dev` | The Node server with WebSocket signaling, as before |

For relayed calls locally, put the TURN key in `.env` (`CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN`). The Worker's local runtime reads it from there, and Docker hands it to the Node server (`docker compose up`). Without Docker the Node server only sees its environment, so name the file: `node --env-file=.env node_modules/vite/bin/vite.js` instead of `npm run dev`, or `node --env-file=.env server/main.ts` instead of `npm start`.

The transport is chosen at build time: `vite --mode cloudflare` builds the browser with POST signaling and adds the Worker; any other mode builds it with WebSocket for the Node server (`vite.config.ts`).

## Deploy

What is deployed is described by `cloudflare.config.ts`: the Worker `vmux`, its assets, the domain `vmux.co`, the Durable Object class and the bindings.

**One command:**

```sh
npm run deploy
```

It runs `scripts/deploy.sh`, which stops at the first step that fails:

1. `npm run check`: typecheck, lint and tests.
2. `cf deploy --mode cloudflare`: builds the site and the Worker with Vite into `.cloudflare/output/` and uploads them as a new version. Secrets already on the Worker are kept.
3. `scripts/check-live.sh`: asks `https://vmux.co` for the page and its security headers, a room, an address that is nothing, `robots.txt` and a new room, then opens and closes a signaling mailbox. On its own: `npm run check:live`.

**Before the first time,** sign in once on that machine with `npx cf auth login` (it opens the browser). Without a browser, as in CI, set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment instead.

**From a container on your laptop,** with nothing installed but Docker: put the same token and account ID as GitHub's (below) in `.env` as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, then:

```sh
docker compose --profile deploy run --build --rm deploy
```

It runs the same `npm run deploy`. Anything after the service name replaces it, for example `npx cf deploy --mode cloudflare --force` when the Worker was last changed outside `cf` (the dashboard, the API) and `cf` refuses to override those changes. Look at what would be lost first.

**From GitHub:** every push to `main` runs `.github/workflows/deploy.yml`: check and build, then the same `npm run deploy`. Until both of these are set in the repository settings, the deploy is skipped with a notice and the run stays green:

| Kind | Name | Value |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | An API token made from the "Edit Cloudflare Workers" template, limited to this account and the `vmux.co` zone |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | The account ID, from the dashboard's Workers overview |

**Secrets on the Worker** (set once, kept across deploys): `CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_API_TOKEN`, the Realtime TURN key. To replace them: `npx cf workers secrets update`, or the dashboard under the Worker's Settings. Without them vmux still works and only connects people directly.

## What is set up in the account

Done on 2026-12-19. Before that the account held only the `vmux.co` zone: no Workers, no Durable Objects, no TURN keys, and `https://vmux.co/` answered 403.

| What | Value | Why |
|---|---|---|
| `workers.dev` subdomain | `vmux-co` | Cloudflare refuses a first Worker without one. The Worker is **not** served there, and neither are preview URLs. Rename it in the dashboard if you prefer another |
| Worker | `vmux`, with the static assets and the `STUN_URLS` text binding | The site and `/signaling` |
| Durable Object namespace | `vmux_Signaling`, class `Signaling`, SQLite-backed | Created by the Worker's `exports`, no migration to keep |
| Realtime TURN key | `vmux` | Relay credentials. Its token went straight into the Worker's secrets and was never printed anywhere; if it is ever needed elsewhere, make a new key |
| Worker secrets | `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | The TURN key above |
| Custom domain | `vmux.co` → Worker `vmux` | Cloudflare manages the DNS record and certificate for it |
| Zone setting "Always Use HTTPS" | On (was off) | `http://vmux.co` redirects to HTTPS; the camera and microphone need it |
| Zone setting "Minimum TLS Version" | 1.3 (was 1.0), since 2026-12-20 | Every browser that can run a call speaks it. An older program, such as a link preview fetcher or an old `curl`, is refused |
| Workers Logs | On, without invocation logs | Only the line the server logs itself is kept |

Not changed: the zone's plan (Free), SSL mode, nameservers.

**Checked after deploying:** the page and its security headers, long cache on `/assets/*`, the refusals of `/signaling` (405, 403, 410), TURN credentials in the welcome, and the browser tests in `e2e/` run against `https://vmux.co` itself.

## Checking the live site

```sh
curl -sI https://vmux.co/ | grep -iE 'content-security-policy|strict-transport'
curl -s -X POST https://vmux.co/signaling -H 'origin: https://vmux.co' -d '{"type":"open"}'
```

The first shows the security headers, the second answers with a mailbox key. Logs: the dashboard, Workers, `vmux`, Logs. Usage against the daily allowances: Workers, Overview.
