import { describe, expect, it } from 'vitest'
import type { ServerConfig } from './config.ts'
import { CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS, iceServerSource } from './iceServers.ts'

const stunOnly: ServerConfig = { port: 5000, stunUrls: ['stun:stun.example:3478'], cloudflareTurn: null }
const withCloudflare: ServerConfig = { ...stunOnly, cloudflareTurn: { keyId: 'key-id', apiToken: 'api-token' } }

const cloudflareTurn = { urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' }

type Request = { url: string; init: RequestInit | undefined }

function cloudflareAnswering(status: number, body: unknown): typeof fetch & { requests: Request[] } {
  const requests: Request[] = []
  const answer = async (url: string | URL | globalThis.Request, init?: RequestInit) => {
    requests.push({ url: String(url), init })
    return new Response(JSON.stringify(body), { status })
  }
  return Object.assign(answer, { requests })
}

describe('ice servers', () => {
  it('offer only the configured STUN servers without Cloudflare', async () => {
    expect(await iceServerSource(stunOnly)()).toEqual([{ urls: ['stun:stun.example:3478'] }])
  })

  it('offer nothing when nothing is configured', async () => {
    expect(await iceServerSource({ ...stunOnly, stunUrls: [] })()).toEqual([])
  })

  it('ask Cloudflare for day-long TURN credentials with the key', async () => {
    const cloudflare = cloudflareAnswering(201, { iceServers: [cloudflareTurn] })
    await iceServerSource(withCloudflare, cloudflare)()
    const [request] = cloudflare.requests
    expect(request?.url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/key-id/credentials/generate-ice-servers')
    expect(request?.init?.method).toBe('POST')
    expect(new Headers(request?.init?.headers).get('authorization')).toBe('Bearer api-token')
    expect(JSON.parse(String(request?.init?.body))).toEqual({ ttl: CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS })
    expect(CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS).toBe(24 * 60 * 60)
  })

  it('add the servers Cloudflare hands out after the configured STUN servers', async () => {
    const cloudflare = cloudflareAnswering(201, { iceServers: [cloudflareTurn] })
    expect(await iceServerSource(withCloudflare, cloudflare)()).toEqual([{ urls: ['stun:stun.example:3478'] }, cloudflareTurn])
  })

  it('accept a single server object from Cloudflare', async () => {
    const cloudflare = cloudflareAnswering(201, { iceServers: cloudflareTurn })
    expect(await iceServerSource({ ...withCloudflare, stunUrls: [] }, cloudflare)()).toEqual([cloudflareTurn])
  })

  it('fall back to STUN when Cloudflare refuses', async () => {
    const cloudflare = cloudflareAnswering(401, { error: 'nope' })
    expect(await iceServerSource(withCloudflare, cloudflare)()).toEqual([{ urls: ['stun:stun.example:3478'] }])
  })

  it('fall back to STUN when Cloudflare answers with something unusable', async () => {
    const cloudflare = cloudflareAnswering(201, { iceServers: [{ urls: 42 }] })
    expect(await iceServerSource(withCloudflare, cloudflare)()).toEqual([{ urls: ['stun:stun.example:3478'] }])
  })

  it('fall back to STUN when Cloudflare cannot be reached', async () => {
    const unreachable: typeof fetch = async () => {
      throw new TypeError('fetch failed')
    }
    expect(await iceServerSource(withCloudflare, unreachable)()).toEqual([{ urls: ['stun:stun.example:3478'] }])
  })
})
