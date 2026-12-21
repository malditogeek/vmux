import { devices, expect, test } from '@playwright/test'
import { personNamed, policyViolationsSoFar, screenshot } from './people.ts'

const ROOM_LINK = /\/room\/[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/

test.afterEach(() => {
  expect(policyViolationsSoFar()).toEqual([])
})

test('the address of a new call takes a browser to its lobby and gives a program the link', async ({ browser, request }, testInfo) => {
  const ana = await personNamed(browser, 'ana', testInfo)
  await ana.goto('/new')
  await expect(ana).toHaveURL(ROOM_LINK)
  await expect(ana.getByRole('button', { name: 'Join' })).toBeVisible()
  await expect(ana).toHaveTitle('vmux | join the video call')

  const answer = await request.get('/new')
  expect(answer.status()).toBe(200)
  expect(answer.headers()['cache-control']).toBe('no-store')
  const { url } = (await answer.json()) as { url: string }
  expect(url).toMatch(ROOM_LINK)
  expect(url).not.toBe(ana.url())
})

test('the home page can be read without running a script, and the app takes it over', async ({ browser, request }, testInfo) => {
  const served = await (await request.get('/')).text()
  expect(served).toContain('<h1>Private video calls in one click.</h1>')
  expect(served).toContain('href="/faq"')
  expect(served).toContain('<link rel="canonical" href="https://vmux.co/" />')

  const ana = await personNamed(browser, 'ana', testInfo)
  await ana.setViewportSize({ width: 1280, height: 800 })
  await ana.goto('/')
  await expect(ana.getByRole('button', { name: 'Start video call' })).toBeVisible()
  await expect(ana.locator('.liquid')).toBeVisible()
  await expect(ana.locator('main')).toHaveCount(1)
  await screenshot(ana, testInfo, 'home-1280')
  await ana.setViewportSize({ width: 360, height: 740 })
  await ana.goto('/')
  await screenshot(ana, testInfo, 'home-360')
})

test('the questions and answers have a page of their own that search engines can read', async ({ browser, request }, testInfo) => {
  const answer = await request.get('/faq')
  expect(answer.status()).toBe(200)
  const served = await answer.text()
  expect(served).toContain('How it works')
  expect(served).toContain('Do I need an account?')
  expect(served).toContain('<link rel="canonical" href="https://vmux.co/faq" />')
  expect(served).not.toContain('noindex')
  expect(await (await request.get('/sitemap.xml')).text()).toContain('<loc>https://vmux.co/faq</loc>')

  const ana = await personNamed(browser, 'ana', testInfo)
  await ana.setViewportSize({ width: 1280, height: 800 })
  await ana.goto('/')
  await ana.getByRole('link', { name: 'FAQ' }).click()
  await expect(ana).toHaveURL(/\/faq$/)
  await expect(ana.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await screenshot(ana, testInfo, 'faq-1280')
  await ana.setViewportSize({ width: 360, height: 740 })
  await ana.goto('/faq#safety-code')
  await expect(ana.getByRole('heading', { name: 'What is the safety code?' })).toBeInViewport()
  await expect(ana.getByText(/if both screens show the same code/)).toBeVisible()
  await screenshot(ana, testInfo, 'faq-360-safety-code')
  await ana.getByRole('button', { name: 'Start video call' }).click()
  await expect(ana).toHaveURL(/\/room\//)
})

test('rooms stay out of search results and an address that is nothing answers 404', async ({ browser, request }, testInfo) => {
  const room = await request.get('/room/k3fp-9xqa-m2tc')
  expect(room.status()).toBe(200)
  const roomPage = await room.text()
  expect(roomPage).toContain('<meta name="robots" content="noindex" />')
  expect(roomPage).toContain('<div id="app"></div>')

  for (const path of ['/nothing-here', '/assets/missing.js', '/wp-login.php']) expect((await request.get(path)).status()).toBe(404)

  const robots = await request.get('/robots.txt')
  expect(robots.status()).toBe(200)
  expect(await robots.text()).toContain('Sitemap: https://vmux.co/sitemap.xml')
  expect((await request.get('/sitemap.xml')).status()).toBe(200)
  expect(await (await request.get('/llms.txt')).text()).toContain('curl https://vmux.co/new')

  const ana = await personNamed(browser, 'ana', testInfo)
  await ana.goto('/nothing-here')
  await expect(ana.getByText('Nothing here.')).toBeVisible()
})

test('a phone can install the app from what the site serves', async ({ request }) => {
  expect(await (await request.get('/')).text()).toContain('<link rel="manifest" href="/manifest.webmanifest" />')

  const answer = await request.get('/manifest.webmanifest')
  expect(answer.status()).toBe(200)
  expect(answer.headers()['content-type']).toContain('application/manifest+json')
  const manifest = (await answer.json()) as { icons: { src: string }[] }

  for (const icon of [...manifest.icons.map(({ src }) => src), '/apple-touch-icon.png']) {
    const served = await request.get(icon)
    expect(served.status(), icon).toBe(200)
    expect(served.headers()['content-type'], icon).toBe('image/png')
  }
})

test('a phone is offered to install vmux on the home page, never on a link to a call', async ({ browser }, testInfo) => {
  const ana = await personNamed(browser, 'ana', testInfo, devices['iPhone 13'])
  await ana.goto('/')
  const offer = ana.getByRole('complementary', { name: 'Install vmux' })
  await expect(offer).toContainText('Tap Share, then Add to Home Screen.')
  await expect(offer.getByRole('button')).toHaveCount(0)
  await expect(ana.getByRole('button', { name: 'Start video call' })).toBeVisible()
  await screenshot(ana, testInfo, 'home-phone-install-offer')

  await ana.goto('/room/k3fp-9xqa-m2tc')
  await expect(ana.getByRole('button', { name: 'Join' })).toBeVisible()
  await expect(offer).toHaveCount(0)
})
