# F13 · The fingerprint comes from SDP text, not from the certificate in use

| | |
|---|---|
| Severity | Info |
| Status | Fixed in code on 2026-12-18, as part of [F1](F01-safety-code.md) |
| Threat model | 1, a hostile signaling server |
| Evidence | Experiment `sdpFingerprint.mjs` |
| Size | Small, inside F1 |

## What was done

`client/rtc/fingerprint.ts` reads both fingerprints from `getStats()`: the `transport` entry names the local and remote certificate, and those entries carry the algorithm and the fingerprint.

- Where a browser reports no transports at all, it falls back to the `a=fingerprint` lines of the two descriptions.
- Where a transport is reported without its certificates, which is what Chromium shows while the encryption is being set up again, it reports nothing and the safety check fails. The first version fell back to the SDP text here; the review caught it.
- Where transports, or fingerprint lines, disagree with each other, it reports nothing and the safety check fails.
- Letter case is made the same on both paths, so a browser on the fallback and a browser on statistics derive the same code.

Checked in Chromium: with the fallback switched off the browser test still showed matching codes, so the statistics are what is used there. `getRemoteCertificates()` is not used.

Still not checked: Firefox and Safari.

## What is wrong

`client/rtc/fingerprint.ts` takes the first `a=fingerprint` line it finds in the SDP text. The browser, not vmux, decides which fingerprint it enforces during the DTLS handshake. If a browser enforced a different line from the one vmux reads, a hostile server could show people an honest-looking code for a connection that is not honest.

## Evidence

In headless Chromium this does not work. Chromium keeps a single fingerprint line when it stores the remote description, the last media-level one, and enforces that same one. Five decoy placements were tried:

- Four left the real fingerprint in place. vmux read the real one, and the certificate statistics and `getRemoteCertificates()` agreed.
- One made the decoy win. The connection then never opened, so no code is ever shown for it.

So in Chromium the SDP text and the certificate in use always agree.

## Fix

When building F1, stop reading SDP text. Take both fingerprints from the connection:

- `RTCPeerConnection.getStats()`: the `transport` entry names `localCertificateId` and `remoteCertificateId`; those `certificate` entries carry `fingerprintAlgorithm` and `fingerprint`.
- Or `RTCDtlsTransport.getRemoteCertificates()`, hashed with SHA-256.

Both matched the real fingerprint in Chromium. Where a browser offers neither, fall back to the SDP text, which is what we have today.

## Tests to write first

Covered by F1, test 4: the fakes in `client/testing/` report certificate fingerprints, and the code is derived from those.

## Not checked

- Firefox and Safari: how they treat several fingerprint lines, and whether they expose certificate statistics or `getRemoteCertificates()`. I believe Firefox offers neither, but I have not verified it. To check, turn the page function in `sdpFingerprint.mjs` into a standalone HTML page and open it in each browser.
