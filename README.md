![vmux: private video calls in one click](client/public/social.jpg)

## Private P2P video calls in the browser

Private video calls in one click. No accounts, no installs, nothing stored. Up to 12 people.

- **Peer to peer.** A full WebRTC mesh: media, chat and names go browser to browser over DTLS/SRTP, directly or through TURN. The server only does signaling.
- **Verifiable.** Each connection gets a safety code derived from both certificates through a commit-reveal exchange, so a signaling server in the middle gets one blind guess, one in a trillion, at making both screens match.
- **Scales down gracefully.** Video is held at 720p from 4 people, 360p from 6, and from 9 switches to *Stills*: live audio plus one camera photo every 3 seconds over a data channel. Crowded calls prefer H.264 for hardware encoding; audio uses Opus DTX.
- **Small.** TypeScript, Preact and signals on the client; one set of signaling rules served over WebSocket (Node) or HTTP long polling (a Cloudflare Worker and one Durable Object).
## API

```sh
curl https://vmux.co/new
{"url":"https://vmux.co/room/k3fp-9xqa-m2tc"}
```

A browser opening `/new` is redirected to a new call; a program gets the link. No key. Share the `url`: every request makes a new call. Links do not expire. Agent notes: [`/llms.txt`](https://vmux.co/llms.txt).

## Run it

```sh
docker compose up        # http://localhost:5050
```

Use two different browsers, or a normal and a private window: tabs of one browser share an identity, and the newest call tab takes over.

## Self-host

```sh
docker build --target runtime -t vmux .
docker run -p 5000:5000 -e STUN_URLS=stun:stun.cloudflare.com:3478 vmux
```

| Variable | Purpose |
|---|---|
| `STUN_URLS` | Needed for peers on different networks |
| `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | Cloudflare TURN, for peers that cannot connect directly. Optional |
| `PORT` | Defaults to 5000 |

The server speaks plain HTTP; put an HTTPS proxy in front that passes WebSocket upgrades on `/ws`, keeps the `Host` header (origins are checked) and sets `X-Forwarded-For` (connections are limited per address, read from its last entry).

Hosting on Cloudflare: [docs/cloudflare.md](docs/cloudflare.md). Security posture and threat models: [docs/security/](docs/security/).

## Develop

| | Docker | Node 26+ |
|---|---|---|
| Typecheck, lint, tests | `docker compose run --rm app npm run check` | `npm run check` |
| Browser tests | `docker compose --profile e2e run --build --rm e2e` | `npm run e2e` |
| Production build | `docker compose run --rm app npm run build` | `npm run build && npm start` |

If the app container misses packages after a dependency change, `docker compose down -v`. Architecture and house rules: [AGENTS.md](AGENTS.md).

## Author

[Mauro Pompilio](https://github.com/malditogeek)

## License

BSD
