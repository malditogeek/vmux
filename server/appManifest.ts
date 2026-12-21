import { NEW_ROOM_PATH } from '../shared/roomName.ts'
import { HOME_DESCRIPTION } from './pages.ts'

const CANVAS_BASE = '#262521'
const SMALL_ICON = icon('/icons/icon-192.png', 192)

const INSTALLED_APP = {
  id: '/',
  name: 'vmux',
  short_name: 'vmux',
  description: HOME_DESCRIPTION,
  lang: 'en',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  theme_color: CANVAS_BASE,
  background_color: CANVAS_BASE,
  icons: [SMALL_ICON, icon('/icons/icon-512.png', 512), { ...icon('/icons/icon-maskable-512.png', 512), purpose: 'maskable' }],
  shortcuts: [{ name: 'New call', url: NEW_ROOM_PATH, icons: [SMALL_ICON] }],
}

export function appManifest(): string {
  return JSON.stringify(INSTALLED_APP, null, 2)
}

function icon(src: string, size: number) {
  return { src, sizes: `${size}x${size}`, type: 'image/png' }
}
