import { ROOM_CAPACITY } from '../shared/roomName.ts'
import { FAQ_PATH, SITE } from '../shared/site.ts'

export const HOME_PAGE = 'index.html'
export const FAQ_PAGE = 'faq.html'
export const ROOM_PAGE = 'room.html'
export const NOT_FOUND_PAGE = '404.html'
export const APP_MANIFEST = 'manifest.webmanifest'

const END_OF_HEAD = '</head>'
const EMPTY_APP = '<div id="app"></div>'
const SOCIAL_IMAGE = `${SITE}/social.jpg`
const SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 }
const SOCIAL_IMAGE_TEXT = 'The vmux home screen: private video calls in one click, with Start video call and Join video call'
const SOURCE_CODE = 'https://github.com/malditogeek/vmux'
const KEPT_OUT_OF_SEARCH = meta('name', 'robots', 'noindex')

const HOME_TITLE = 'vmux | free one-click video calls, no account'
export const HOME_DESCRIPTION = `Free, private video calls in one click: share the link. No account, nothing to install, peer to peer and encrypted end to end, for up to ${ROOM_CAPACITY} people.`
const FAQ_TITLE = 'vmux | how it works, questions and answers'
const FAQ_DESCRIPTION =
  'How vmux works: one click to a private video call, peer to peer and encrypted end to end. The safety code, hiding your IP, how many fit, video quality.'
const INVITATION = 'You are invited to a private video call. One click to join: no account, nothing to install.'

const FEATURES = [
  'One click to start a call, one link to join',
  'No account, nothing to install',
  `Up to ${ROOM_CAPACITY} people`,
  'Peer to peer, encrypted end to end',
  'Text chat',
  'Screen sharing',
  'Four video qualities, from 1080p to a photo every few seconds',
  'Safety code to check nobody is listening in',
  'Hide your IP address behind a relay',
  'Works on computers and phones',
  'Free and open source',
]

const ABOUT_THE_SITE = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: 'vmux', url: `${SITE}/`, description: HOME_DESCRIPTION },
    {
      '@type': 'WebApplication',
      name: 'vmux',
      url: `${SITE}/`,
      description: HOME_DESCRIPTION,
      image: SOCIAL_IMAGE,
      applicationCategory: 'CommunicationApplication',
      operatingSystem: 'Any',
      browserRequirements: 'A browser with WebRTC',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      featureList: FEATURES,
      sameAs: [SOURCE_CODE],
    },
  ],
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
  structuredData(ABOUT_THE_SITE),
  ...INSTALLABLE,
]

const faqHead = (faqScreen: string) => [
  title(FAQ_TITLE),
  meta('name', 'description', FAQ_DESCRIPTION),
  `<link rel="canonical" href="${SITE}${FAQ_PATH}" />`,
  meta('property', 'og:url', `${SITE}${FAQ_PATH}`),
  ...preview('How vmux works', FAQ_DESCRIPTION),
  structuredData(questionsAndAnswersIn(faqScreen)),
  ...INSTALLABLE,
]

const ROOM_HEAD = [title('vmux | join the video call'), meta('name', 'description', INVITATION), ...preview('Join the video call', INVITATION), KEPT_OUT_OF_SEARCH, ...INSTALLABLE]

const NOT_FOUND_HEAD = [title('vmux | nothing here'), KEPT_OUT_OF_SEARCH, ...INSTALLABLE]

export type ScreensAsMarkup = { home: string; faq: string }

export function pagesFrom(shell: string, screens: ScreensAsMarkup): Record<string, string> {
  return {
    [HOME_PAGE]: homePageFrom(shell, screens.home),
    [FAQ_PAGE]: withScreen(withHead(shell, faqHead(screens.faq)), screens.faq),
    [ROOM_PAGE]: withHead(shell, ROOM_HEAD),
    [NOT_FOUND_PAGE]: withHead(shell, NOT_FOUND_HEAD),
  }
}

export function homePageFrom(shell: string, homeScreen = ''): string {
  return withScreen(withHead(shell, HOME_HEAD), homeScreen)
}

function withScreen(page: string, screen: string): string {
  return replaceOnce(page, EMPTY_APP, `<div id="app">${screen}</div>`)
}

function withHead(shell: string, tags: string[]): string {
  return replaceOnce(shell, END_OF_HEAD, `${tags.map((tag) => `  ${tag}\n  `).join('')}${END_OF_HEAD}`)
}

function replaceOnce(document: string, part: string, replacement: string): string {
  if (!document.includes(part)) throw new Error(`The page shell has no ${part}`)
  return document.replace(part, () => replacement)
}

function questionsAndAnswersIn(markup: string): object {
  const asked = [...markup.matchAll(/<h3[^>]*>(.*?)<\/h3>(.*?)<\/details>/gs)]
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: asked.map(([, question = '', answer = '']) => ({
      '@type': 'Question',
      name: plainText(question),
      acceptedAnswer: { '@type': 'Answer', text: plainText(answer) },
    })),
  }
}

function plainText(markup: string): string {
  return markup
    .replace(/<\/?(summary|span|p)\b[^>]*>/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function structuredData(data: object): string {
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
}

function preview(heading: string, description: string): string[] {
  return [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'vmux'),
    meta('property', 'og:title', heading),
    meta('property', 'og:description', description),
    meta('property', 'og:image', SOCIAL_IMAGE),
    meta('property', 'og:image:width', String(SOCIAL_IMAGE_SIZE.width)),
    meta('property', 'og:image:height', String(SOCIAL_IMAGE_SIZE.height)),
    meta('property', 'og:image:alt', SOCIAL_IMAGE_TEXT),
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
