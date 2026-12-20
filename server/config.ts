export type CloudflareTurnKey = { keyId: string; apiToken: string }

export type ServerConfig = { port: number; stunUrls: string[]; cloudflareTurn: CloudflareTurnKey | null }

type Environment = Record<string, string | undefined>

const DEFAULT_PORT = 5000
const HIGHEST_PORT = 65535

export function readConfig(env: Environment): ServerConfig {
  return {
    port: readPort(env.PORT),
    stunUrls: readList(env.STUN_URLS),
    cloudflareTurn: readCloudflareTurn(env),
  }
}

function readPort(value: string | undefined): number {
  if (value === undefined || value === '') return DEFAULT_PORT
  const port = Number(value)
  if (!Number.isInteger(port) || port < 0 || port > HIGHEST_PORT) {
    throw new Error(`PORT must be a number between 0 and ${HIGHEST_PORT}`)
  }
  return port
}

function readCloudflareTurn(env: Environment): CloudflareTurnKey | null {
  const keyId = env.CLOUDFLARE_TURN_KEY_ID
  const apiToken = env.CLOUDFLARE_TURN_API_TOKEN
  return keyId && apiToken ? { keyId, apiToken } : null
}

function readList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}
