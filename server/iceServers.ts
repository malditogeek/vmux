import { readIceServers, type IceServer } from '../shared/messages.ts'
import type { CloudflareTurnKey, ServerConfig } from './config.ts'

export const CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS = 24 * 60 * 60
const CLOUDFLARE_TIMEOUT_MS = 3000

export type IceServerSource = () => Promise<IceServer[]>

export function iceServerSource(config: ServerConfig, fetchFromCloudflare: typeof fetch = fetch): IceServerSource {
  const stun: IceServer[] = config.stunUrls.length > 0 ? [{ urls: config.stunUrls }] : []
  const { cloudflareTurn } = config
  if (!cloudflareTurn) return async () => stun
  return async () => [...stun, ...(await cloudflareIceServers(cloudflareTurn, fetchFromCloudflare))]
}

async function cloudflareIceServers(key: CloudflareTurnKey, fetchFromCloudflare: typeof fetch): Promise<IceServer[]> {
  try {
    const response = await fetchFromCloudflare(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(key.keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${key.apiToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: CLOUDFLARE_CREDENTIAL_LIFETIME_SECONDS }),
        signal: AbortSignal.timeout(CLOUDFLARE_TIMEOUT_MS),
      },
    )
    if (!response.ok) return []
    return iceServersIn(await response.json())
  } catch {
    return []
  }
}

function iceServersIn(body: unknown): IceServer[] {
  if (typeof body !== 'object' || body === null || !('iceServers' in body)) return []
  const { iceServers } = body
  return readIceServers(Array.isArray(iceServers) ? iceServers : [iceServers]) ?? []
}
