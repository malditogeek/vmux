import { SITE } from '../shared/site.ts'

export const HOME_PAGE = 'index.html'
export const ROOM_PAGE = 'room.html'
export const NOT_FOUND_PAGE = '404.html'
export const APP_MANIFEST = 'manifest.webmanifest'

const END_OF_HEAD = '</head>'
const EMPTY_APP = '<div id="app"></div>'
const SOCIAL_IMAGE = `${SITE}/social.jpg`
const KEPT_OUT_OF_SEARCH = meta('name', 'robots', 'noindex')

const HOME_TITLE = 'vmux | one-click video calls, no account'
export const HOME_DESCRIPTION =
  'Start a private video call in one click and share the link. No account, nothing to install. Free, open source and encrypted end to end, for up to 6 people.'
const INVITATION = 'You are invited to a private video call. One click to join: no account, nothing to install.'

const ABOUT_THE_APP = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'vmux',
  url: `${SITE}/`,
  description: HOME_DESCRIPTION,
  applicationCategory: 'CommunicationApplication',
  operatingSystem: 'Any',
  browserRequirements: 'A browser with WebRTC',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
}

const INSTALLABLE = [
  `<link rel="manifest" href="/${APP_MANIFEST}" />`,
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  meta('name', 'apple-mobile-web-app-title', 'vmux'),
]

const HOME_HEAD = [
  title(HOME_TITLE),
  meta('name', 'description', HOME_DESCRIPTION),
  `<link rel="canonical" href="${SITE}/" />`,
  meta('property', 'og:url', `${SITE}/`),
  ...preview('One-click private video calls', HOME_DESCRIPTION),
  `<script type="application/ld+json">${JSON.stringify(ABOUT_THE_APP)}</script>`,
  ...INSTALLABLE,
]

const ROOM_HEAD = [title('vmux | join the video call'), meta('name', 'description', INVITATION), ...preview('Join the video call', INVITATION), KEPT_OUT_OF_SEARCH, ...INSTALLABLE]

const NOT_FOUND_HEAD = [title('vmux | nothing here'), KEPT_OUT_OF_SEARCH, ...INSTALLABLE]

export function pagesFrom(shell: string, homeScreen: string): Record<string, string> {
  return {
    [HOME_PAGE]: homePageFrom(shell, homeScreen),
    [ROOM_PAGE]: withHead(shell, ROOM_HEAD),
    [NOT_FOUND_PAGE]: withHead(shell, NOT_FOUND_HEAD),
  }
}

export function homePageFrom(shell: string, homeScreen = ''): string {
  return replaceOnce(withHead(shell, HOME_HEAD), EMPTY_APP, `<div id="app">${homeScreen}</div>`)
}

function withHead(shell: string, tags: string[]): string {
  return replaceOnce(shell, END_OF_HEAD, `${tags.map((tag) => `  ${tag}\n  `).join('')}${END_OF_HEAD}`)
}

function replaceOnce(document: string, part: string, replacement: string): string {
  if (!document.includes(part)) throw new Error(`The page shell has no ${part}`)
  return document.replace(part, () => replacement)
}

function preview(heading: string, description: string): string[] {
  return [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'vmux'),
    meta('property', 'og:title', heading),
    meta('property', 'og:description', description),
    meta('property', 'og:image', SOCIAL_IMAGE),
    meta('name', 'twitter:card', 'summary_large_image'),
  ]
}

function title(text: string): string {
  return `<title>${escaped(text)}</title>`
}

function meta(kind: 'name' | 'property', key: string, content: string): string {
  return `<meta ${kind}="${key}" content="${escaped(content)}" />`
}

function escaped(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
}
