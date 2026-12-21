import { SIGNALING_PATH } from '../shared/postSignaling.ts'
import { NEW_ROOM_PATH, ROOM_CAPACITY, roomPath } from '../shared/roomName.ts'
import { FAQ_PATH, SITE } from '../shared/site.ts'

const NEW_ROOM = `${SITE}${NEW_ROOM_PATH}`
const EXAMPLE_ROOM = `${SITE}${roomPath('k3fp-9xqa-m2tc')}`

const ROBOTS = `User-agent: *
Allow: /
Disallow: ${NEW_ROOM_PATH}
Disallow: ${SIGNALING_PATH}

Sitemap: ${SITE}/sitemap.xml
`

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc></url>
  <url><loc>${SITE}${FAQ_PATH}</loc></url>
</urlset>
`

const FOR_AGENTS = `# vmux

> Private video calls in one click, in the browser. No account, nothing to install, up to ${ROOM_CAPACITY} people. Free and open source.

## Start a call

Ask for a new call and share the link you get. There is no key and no sign-up.

    curl ${NEW_ROOM}
    ${JSON.stringify({ url: EXAMPLE_ROOM })}

- A program gets JSON. A browser that opens ${NEW_ROOM} is sent straight to the new call.
- Give everyone the same \`url\`. Do not share ${NEW_ROOM} itself: every request makes a different call.
- The link does not expire. A call exists while someone is in it and holds up to ${ROOM_CAPACITY} people.
- Anyone who has the link can join, so share it only with the people invited.
- People join from a browser with a camera and a microphone, by opening the link and clicking Join. A program cannot be in the call.

## More

- [Questions and answers](${SITE}${FAQ_PATH})
- [Source code](https://github.com/malditogeek/vmux)
`

export function crawlerFiles(): Record<string, string> {
  return { 'robots.txt': ROBOTS, 'sitemap.xml': SITEMAP, 'llms.txt': FOR_AGENTS }
}
