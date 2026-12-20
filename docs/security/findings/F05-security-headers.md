# F5 · The page ships without security headers

| | |
|---|---|
| Severity | Medium |
| Status | Fixed in code on 2026-12-18. The live site showed the headers on 2026-12-19 |
| Threat model | 5, hostile code in the page |
| Evidence | Experiment `probe.mjs`, line 6, and code reading |
| Size | Small to medium: the headers are quick, proving the policy breaks nothing takes a browser run |

## What was done

- `server/securityHeaders.ts` holds the six headers with the values in the table below; `server/httpServer.ts` sends them with every page and asset.
- On Cloudflare the site is served with a `_headers` file that `worker/assetHeaders.ts` makes from the same values, so there is one copy (decision 2). No HSTS preload (decision 1).
- `e2e/smoke.spec.ts` fails on any console message that mentions `Content Security Policy`. It passes with the policy on. Removing `data:` from `img-src` made it fail on the film grain, so the check does catch violations.

## What is wrong

The page has full access to camera, microphone and chat. Nothing limits what a script injected into it could do, and nothing stops another site from framing it.

- No `Content-Security-Policy`, so a single injection bug would have free rein.
- No `frame-ancestors`, so the app can be embedded and overlaid by another site.
- No `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy` or `Permissions-Policy`.

There is no known injection bug. This is defence in depth for the day there is one.

## Evidence

- `probe.mjs`: the Node server answered `/` with `connection, content-type, date, keep-alive, transfer-encoding` and nothing else.
- Nothing in the deployment added any either.
- The live site was not probed.

## Where

| File | What it did |
|---|---|
| `server/httpServer.ts` | `sendFile()` writes only `content-type`. Used by Docker and local runs, and by anyone hosting vmux themselves |

## Fix

Send these on every page and asset response, on Cloudflare and from the Node server:

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(self), microphone=(self), geolocation=(), display-capture=(self)` (screen capture was `()` until screen sharing was added on 2026-12-19) |
| `Cross-Origin-Opener-Policy` | `same-origin` |

What the built page needs, checked against `dist/` on 2026-12-18:

- One script and one stylesheet, both from our own origin. No inline script or style in `index.html`.
- One `data:image/svg+xml` image in the stylesheet (the film grain), hence `img-src data:`.
- Fonts from our own origin.
- Signaling on our own origin. `connect-src 'self'` covers `wss:` to the same host in current browsers; older Safari needed the address spelled out.
- Tile positions are set as inline styles by Preact, through the element's style object. A policy without `'unsafe-inline'` allows that, but it must be seen working in a browser, not assumed.

Vite's development server is not affected: only `server/httpServer.ts` and Cloudflare serve the built page.

`Referrer-Policy` matters here because the chat ID is in the address.

## Tests to write first

1. `server/httpServer.test.ts`: pages and assets carry each header.
2. `worker/assetHeaders.test.ts`: the `_headers` file carries the same values.
3. `e2e/smoke.spec.ts`: fail the run on any console message that mentions `Content Security Policy`. The run already saves console logs to `e2e/artifacts/`.

## Done when

- `probe.mjs` line 6 lists the headers.
- The browser test passes with the policy on, with no policy violations in the console.
- The live site shows the same headers.

## Decisions for Mauro

1. HSTS `preload`. It commits the whole domain to HTTPS for good. I left it out.
2. Where the header values live. One copy, in `server/securityHeaders.ts`, used by both hosts.
