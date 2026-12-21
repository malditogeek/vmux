import { extname, resolve, sep } from 'node:path'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
}

export function pathOf(url: string): string {
  return url.split('?')[0] ?? '/'
}

export function resolveStaticPath(root: string, urlPath: string): string | null {
  const decoded = decodePath(pathOf(urlPath))
  if (decoded === null) return null
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded
  const absoluteRoot = resolve(root)
  const absolute = resolve(absoluteRoot, `.${relative}`)
  return absolute.startsWith(absoluteRoot + sep) ? absolute : null
}

export function contentTypeOf(path: string): string {
  return CONTENT_TYPES[extname(path)] ?? 'application/octet-stream'
}

function decodePath(path: string): string | null {
  try {
    return decodeURIComponent(path)
  } catch {
    return null
  }
}
