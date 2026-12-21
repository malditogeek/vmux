![vmux: private video calls in one click](client/public/social.jpg)

## Private P2P video chat in your browser using WebRTC

vmux runs in the browser with no plugins. Video, sound and chat go straight from browser to browser, encrypted by WebRTC (DTLS/SRTP). Click the logo in a call to see a **safety code** next to each person's name: read it out loud, and if it matches on both screens, nobody is listening in.

- **Start video call**: makes a room with a random ID and puts you in it, camera and mic on. Share the ID or the link.
- **Join video call**: type the ID or open the link. A lobby previews your camera and mic before you join.
- **In the chat**: up to 12 people, text chat, four qualities (Stills, one photo every 3 seconds, then 360p, 720p and 1080p video, starting at 1080p, held at 720p while four or five people are in the call, at 360p from six to eight and at Stills from nine, and sent as H.264 from four, which browsers usually encode in hardware), sharing a screen, window or tab next to your camera, and a name you can edit on your own tile. With two people the other person fills the screen and you sit in the corner; with more, everybody gets an equal tile, a shared screen takes the stage, and clicking any tile puts that one on the stage instead.

There are no accounts. You get a random four character name, kept in your browser. The server never sees names.

vmux is a one-click-to-meeting project: one click starts a call, one link joins it. It favours simplicity everywhere, in what you see, in the code and in how it runs, and it should stay that way.

## A call from a link or a script

Opening `/new` is the click: the browser lands in a new call. A program that asks for the same address gets the link instead, with no key and no sign-up:

```sh
curl https://vmux.co/new
{"url":"https://vmux.co/room/k3fp-9xqa-m2tc"}
```

Share the `url`, not `/new`: every request makes a different call. The link does not expire, the call holds up to 12 people, and anyone who has the link can join. The same notes are at [`/llms.txt`](https://vmux.co/llms.txt) for AI agents.

## Run it

All you need is Docker.

```sh
docker compose up
```

Open <http://localhost:5050>. To chat with yourself, use a normal and a private window, or two different browsers. Two windows of the same browser share your identity, so the second one takes over from the first.

If dependencies change and the app container complains about missing packages, run `docker compose down -v` to refresh the `node_modules` volume.

## Host it yourself

The Dockerfile makes a small production image: the server, the built app and nothing to develop with, running as a user without privileges.

```sh
docker build --target runtime -t vmux .
docker run -p 5000:5000 -e STUN_URLS=stun:stun.cloudflare.com:3478 vmux
```

Without Docker, `npm run build && npm start` does the same.

| Setting | What for |
|---|---|
| `STUN_URLS` | How browsers find a route to each other. Without it only people on the same network connect |
| `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` | A Cloudflare Realtime TURN key, for people who cannot connect directly. Optional |
| `PORT` | 5000 unless set |

The server speaks plain HTTP. Browsers only hand over the camera on HTTPS, so put an HTTPS proxy in front of it. The proxy has to:

- pass WebSocket upgrades for `/ws`;
- keep the `Host` header as the browser sent it, because the server refuses a socket whose `Origin` names another host;
- set `X-Forwarded-For`. The server limits connections per address and reads the address from the last entry of that header. Without a proxy that writes it, any client can write its own.

## Develop

| | With Docker | With Node 26+ |
|---|---|---|
| Typecheck, lint, tests | `docker compose run --rm app npm run check` | `npm run check` |
| Browser tests | `docker compose --profile e2e run --build --rm e2e` | `npm run e2e` |
| Production build | `docker compose run --rm app npm run build` | `npm run build && npm start` |

Coding agents: see [AGENTS.md](AGENTS.md).

## Author

[Mauro Pompilio](https://github.com/malditogeek)

## License

vmux is released under the BSD license.
