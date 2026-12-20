#!/usr/bin/env bash
set -euo pipefail

SITE="${1:-https://vmux.co}"
ATTEMPTS=(--retry 5 --retry-delay 2 --retry-all-errors --max-time 20)

fail() {
  echo "✗ $1" >&2
  exit 1
}

signaling() {
  curl -sS "${ATTEMPTS[@]}" -X POST "$SITE/signaling" -H "origin: $SITE" -d "$1"
}

page_headers=$(curl -sS "${ATTEMPTS[@]}" -o /dev/null -D - "$SITE/")
grep -qi '^content-security-policy:' <<<"$page_headers" || fail "$SITE/ is served without its security headers"
echo "✓ page is served with its security headers"

status_of() {
  curl -sS "${ATTEMPTS[@]}" -o /dev/null -w '%{http_code}' "$SITE$1"
}

[ "$(status_of /room/k3fp-9xqa-m2tc)" = 200 ] || fail "a room is not served"
[ "$(status_of /nothing-here)" = 404 ] || fail "an address that is nothing does not answer 404"
[ "$(status_of /robots.txt)" = 200 ] || fail "robots.txt is missing"
echo "✓ rooms are served, robots.txt is there and nothing answers 404"

new_room=$(curl -sS "${ATTEMPTS[@]}" "$SITE/new")
grep -qE "\"url\":\"$SITE/room/[a-z0-9-]+\"" <<<"$new_room" || fail "/new did not answer with a room link: $new_room"
echo "✓ /new answers with a room link"

opened=$(signaling '{"type":"open"}')
mailbox=$(sed -nE 's/.*"mailbox":"([0-9a-f]+)".*/\1/p' <<<"$opened")
[ -n "$mailbox" ] || fail "signaling did not open a mailbox: $opened"
signaling "{\"type\":\"close\",\"mailbox\":\"$mailbox\"}" >/dev/null
echo "✓ signaling opens and closes a mailbox"
