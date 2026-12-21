import { expect, type Browser, type BrowserContextOptions, type Page, type TestInfo } from '@playwright/test'

const POLICY_VIOLATION = /Content Security Policy/i
const policyViolations: string[] = []

export function policyViolationsSoFar(): string[] {
  return policyViolations.splice(0)
}

export async function personNamed(browser: Browser, name: string, testInfo: TestInfo, device: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({ ...device, permissions: ['camera', 'microphone'] })
  const page = await context.newPage()
  const consoleLines: string[] = []
  page.on('console', (message) => {
    consoleLines.push(`[${message.type()}] ${message.text()}`)
    if (POLICY_VIOLATION.test(message.text())) policyViolations.push(`${name}: ${message.text()}`)
  })
  page.on('pageerror', (error) => consoleLines.push(`[pageerror] ${error.message}`))
  page.on('close', () => void testInfo.attach(`${name}-console.log`, { body: consoleLines.join('\n'), contentType: 'text/plain' }))
  return page
}

export async function rename(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: /^Edit name/ }).click()
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Your name').press('Enter')
}

export async function safetyCodeInAbout(page: Page, name: string): Promise<string> {
  await page.getByRole('button', { name: 'About vmux' }).click()
  const code = page.getByRole('region', { name: 'This call' }).getByRole('region', { name }).locator('.safety-code')
  await expect(code).toHaveText(/\d{4} \d{4} \d{4}/)
  const text = (await code.textContent()) ?? ''
  await page.getByRole('button', { name: 'Close' }).click()
  return text
}

export async function screenshot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' })
}

export async function expectVideoPlaying(page: Page, label: string): Promise<void> {
  const video = page.getByLabel(label)
  await expect(video).toBeVisible()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.videoWidth), { timeout: 15_000 }).toBeGreaterThan(0)
}
