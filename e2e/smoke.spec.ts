import { expect, test } from '@playwright/test'
import { expectVideoPlaying, personNamed, policyViolationsSoFar, rename, screenshot } from './people.ts'

const CHAT_ID = /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/

test.afterEach(() => {
  expect(policyViolationsSoFar()).toEqual([])
})

test('one person starts a video chat and another joins it by ID through the lobby', async ({ browser }, testInfo) => {
  const ana = await personNamed(browser, 'ana', testInfo)
  const bob = await personNamed(browser, 'bob', testInfo)

  await ana.goto('/')
  await screenshot(ana, testInfo, 'ana-home')
  await expect(ana).toHaveTitle('vmux | one-click video calls, no account')
  await ana.getByRole('button', { name: 'Start video call' }).click()
  await expectVideoPlaying(ana, 'Your video')
  await expect(ana.getByRole('button', { name: 'Microphone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(ana.getByRole('button', { name: 'Camera' })).toHaveAttribute('aria-pressed', 'true')
  const chatId = (await ana.getByRole('heading').textContent()) ?? ''
  expect(chatId).toMatch(CHAT_ID)
  await expect(ana.getByRole('button', { name: /^Edit name: [A-Z2-9]{4}$/ })).toBeVisible()
  await expect(ana.getByRole('button', { name: /^Edit name/ }).locator('[data-slides]')).toHaveCount(0)

  await bob.goto('/')
  await bob.getByRole('button', { name: 'Join video call' }).click()
  await bob.getByLabel('Chat ID').fill(chatId)
  await bob.getByLabel('Chat ID').press('Enter')
  await expectVideoPlaying(bob, 'Your video')
  await expect(bob.getByRole('meter', { name: 'Microphone level' })).toBeVisible()
  await rename(bob, 'Bob')
  await bob.getByRole('radio', { name: 'Low, 360p' }).click()
  await screenshot(bob, testInfo, 'bob-in-lobby')
  await expect(ana.getByText('Share the link.')).toBeVisible()

  await bob.getByRole('button', { name: 'Join' }).click()
  await rename(ana, 'Ana')
  await expectVideoPlaying(ana, "Bob's video")
  await expectVideoPlaying(bob, "Ana's video")

  const bobTileAtAna = ana.getByRole('region', { name: 'Bob' }).locator('.safety-code strong')
  const anaTileAtBob = bob.getByRole('region', { name: 'Ana' }).locator('.safety-code strong')
  await expect(bobTileAtAna).toHaveText(/^\d{4} \d{4} \d{4}$/)
  await expect(anaTileAtBob).toHaveText((await bobTileAtAna.textContent()) ?? '')

  await bob.getByRole('button', { name: 'Chat' }).click()
  await bob.getByLabel('Message').fill('hello room')
  await bob.getByLabel('Message').press('Enter')
  await ana.getByRole('button', { name: 'Chat, 1 unread' }).click()
  await expect(ana.getByText('hello room')).toBeVisible()

  await ana.getByRole('button', { name: 'Video quality' }).click()
  await expect(ana.getByRole('radio', { name: 'High, 1080p' })).toHaveAttribute('aria-checked', 'true')
  await ana.getByRole('radio', { name: 'Standard, 720p' }).click()
  await expect(ana.getByRole('radio', { name: 'Standard, 720p' })).toHaveAttribute('aria-checked', 'true')
  await expectVideoPlaying(bob, "Ana's video")
  await screenshot(ana, testInfo, 'ana-in-room')

  await ana.getByRole('button', { name: 'Share screen' }).click()
  await expect(ana.getByRole('button', { name: 'Share screen' })).toHaveAttribute('aria-pressed', 'true')
  await expectVideoPlaying(ana, 'Your screen')
  await expectVideoPlaying(bob, "Ana's screen")
  await expectVideoPlaying(bob, "Ana's video")
  await expect(bob.getByRole('region', { name: 'Ana (screen)' })).toHaveAttribute('data-showing', 'screen')
  const anasScreenAtBob = bob.getByRole('region', { name: 'Ana (screen)' }).getByRole('button', { name: 'Enlarge' })
  const anasFaceAtBob = bob.getByRole('region', { name: 'Ana', exact: true }).getByRole('button', { name: 'Enlarge' })
  await expect(anasScreenAtBob).toHaveAttribute('aria-pressed', 'true')
  await anasFaceAtBob.click()
  await expect(anasFaceAtBob).toHaveAttribute('aria-pressed', 'true')
  await expect(anasScreenAtBob).toHaveAttribute('aria-pressed', 'false')
  await anasScreenAtBob.click()
  await expect(anasScreenAtBob).toHaveAttribute('aria-pressed', 'true')
  await screenshot(bob, testInfo, 'bob-sees-anas-screen')
  await screenshot(ana, testInfo, 'ana-shares-her-screen')
  await ana.getByRole('button', { name: 'Share screen' }).click()
  await expect(bob.getByRole('region', { name: 'Ana (screen)' })).toBeHidden()
  await expectVideoPlaying(bob, "Ana's video")

  await bob.getByRole('button', { name: 'Leave' }).click()
  await expect(bob.getByRole('button', { name: 'Start video call' })).toBeVisible()
  await expect(ana.getByRole('region', { name: 'Bob' })).toBeHidden()

  await ana.context().close()
  await bob.context().close()
})

test('someone who opens a link waits in the lobby until they join', async ({ browser }, testInfo) => {
  const ana = await personNamed(browser, 'ana', testInfo)
  const bob = await personNamed(browser, 'bob', testInfo)

  await ana.goto('/')
  await ana.getByRole('button', { name: 'Start video call' }).click()
  await expectVideoPlaying(ana, 'Your video')

  await bob.goto(ana.url())
  await expectVideoPlaying(bob, 'Your video')
  await bob.getByRole('button', { name: 'Camera' }).click()
  await expect(ana.getByText('Share the link.')).toBeVisible()

  await bob.getByRole('button', { name: 'Join' }).click()
  await expect(ana.getByText('Share the link.')).toBeHidden()
  await expect(bob.getByRole('button', { name: 'Camera' })).toHaveAttribute('aria-pressed', 'false')
  await expect(bob.getByRole('region', { name: 'You' })).toContainText('Camera off')
  await expect(ana.getByRole('region').filter({ hasNot: ana.getByRole('button', { name: /^Edit name/ }) })).toContainText('Camera off')

  await ana.context().close()
  await bob.context().close()
})
