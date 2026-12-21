import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NEW_ROOM_PATH } from '../shared/roomName.ts'
import { appManifest } from './appManifest.ts'
import { APP_MANIFEST, HOME_DESCRIPTION } from './pages.ts'

type Icon = { src: string; sizes: string; type: string; purpose?: string }

const manifest = JSON.parse(appManifest()) as {
  [key: string]: unknown
  icons: Icon[]
  shortcuts: { name: string; url: string; icons: Icon[] }[]
}

const PUBLIC_FILES = join(import.meta.dirname, '..', 'client', 'public')

describe('what a phone installs', () => {
  it('lives at the address browsers look for', () => {
    expect(APP_MANIFEST).toBe('manifest.webmanifest')
  })

  it('is vmux, opening at the home page and owning the whole site', () => {
    expect(manifest).toMatchObject({ name: 'vmux', short_name: 'vmux', id: '/', start_url: '/', scope: '/', lang: 'en' })
  })

  it('describes itself the way the home page does', () => {
    expect(manifest['description']).toBe(HOME_DESCRIPTION)
  })

  it('opens in its own window, without the browser around it', () => {
    expect(manifest['display']).toBe('standalone')
  })

  it('wears the colour of the canvas while it opens', () => {
    expect(manifest['theme_color']).toBe('#262521')
    expect(manifest['background_color']).toBe('#262521')
  })

  it('gives the home screen an icon in every size phones ask for, and one they can shape', () => {
    expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose ?? 'any'}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  })

  it('offers a new call from the icon', () => {
    expect(manifest.shortcuts).toEqual([expect.objectContaining({ name: 'New call', url: NEW_ROOM_PATH })])
  })

  it('names only icons the site serves', () => {
    const icons = [...manifest.icons, ...manifest.shortcuts.flatMap((shortcut) => shortcut.icons)]
    for (const icon of icons) {
      expect(icon.type).toBe('image/png')
      expect(existsSync(join(PUBLIC_FILES, icon.src)), icon.src).toBe(true)
    }
  })
})
