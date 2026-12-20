import { describe, expect, it } from 'vitest'
import { MAX_REQUEST_BYTES, type PostAnswer, type PostRequest } from '../shared/postSignaling.ts'
import { answerSignaling } from './postEndpoint.ts'

const mailbox = 'a3f09c1e5b7d4f6a8c2e0b9d1f3a5c7e'
const url = 'https://vmux.example/signaling'
const ours = { origin: 'https://vmux.example' }

const posted = (body: string, headers: Record<string, string> = ours) => new Request(url, { method: 'POST', body, headers })

const answering = (answer: PostAnswer) => {
  const asked: Array<{ request: PostRequest; address: string }> = []
  const ask = async (request: PostRequest, address: string) => {
    asked.push({ request, address })
    return answer
  }
  return { ask, asked }
}

describe('the signaling endpoint', () => {
  it('passes a request and the address it came from on, and answers with the mailbox that was opened', async () => {
    const { ask, asked } = answering({ outcome: 'opened', mailbox })
    const response = await answerSignaling(posted('{"type":"open"}'), '10.0.0.1', ask)
    expect(asked).toEqual([{ request: { type: 'open' }, address: '10.0.0.1' }])
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ mailbox })
  })

  it('answers a collection with its frames, never to be cached', async () => {
    const { ask } = answering({ outcome: 'collected', frames: ['{"type":"replaced"}'] })
    const response = await answerSignaling(posted(JSON.stringify({ type: 'collect', mailbox })), '10.0.0.1', ask)
    expect(await response.json()).toEqual({ frames: ['{"type":"replaced"}'] })
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it.each<[PostAnswer, number]>([
    [{ outcome: 'done' }, 200],
    [{ outcome: 'gone' }, 410],
    [{ outcome: 'addressFull' }, 429],
    [{ outcome: 'serverFull' }, 503],
  ])('answers %o with status %i', async (answer, status) => {
    const response = await answerSignaling(posted(JSON.stringify({ type: 'close', mailbox })), '10.0.0.1', answering(answer).ask)
    expect(response.status).toBe(status)
  })

  it('turns away anything that is not a POST', async () => {
    const { ask, asked } = answering({ outcome: 'done' })
    expect((await answerSignaling(new Request(url, { headers: ours }), '10.0.0.1', ask)).status).toBe(405)
    expect(asked).toEqual([])
  })

  it.each([
    ['from another site', { origin: 'https://evil.example' }],
    ['with an empty origin', { origin: '' }],
    ['with no origin', {}],
  ])('refuses a request %s', async (_what, headers) => {
    const { ask, asked } = answering({ outcome: 'done' })
    expect((await answerSignaling(posted('{"type":"open"}', headers), '10.0.0.1', ask)).status).toBe(403)
    expect(asked).toEqual([])
  })

  it('refuses a request larger than a signaling frame ever needs', async () => {
    const { ask, asked } = answering({ outcome: 'done' })
    const huge = JSON.stringify({ type: 'send', mailbox, frames: ['x'.repeat(MAX_REQUEST_BYTES)] })
    expect((await answerSignaling(posted(huge), '10.0.0.1', ask)).status).toBe(413)
    expect(asked).toEqual([])
  })

  it('refuses a request it cannot understand', async () => {
    const { ask, asked } = answering({ outcome: 'done' })
    expect((await answerSignaling(posted('not json'), '10.0.0.1', ask)).status).toBe(400)
    expect(asked).toEqual([])
  })
})
