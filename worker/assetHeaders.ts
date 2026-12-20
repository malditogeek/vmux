import { PAGE_SECURITY_HEADERS } from '../server/securityHeaders.ts'

const FINGERPRINTED_ASSETS = { 'cache-control': 'public, max-age=31536000, immutable' }

export function assetHeadersFile(): string {
  return [rule('/*', PAGE_SECURITY_HEADERS), rule('/assets/*', FINGERPRINTED_ASSETS)].join('\n')
}

function rule(path: string, headers: Record<string, string>): string {
  return [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`), ''].join('\n')
}
