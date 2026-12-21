import { runnerImport, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { cloudflare } from '@cloudflare/vite-plugin'
import prefresh from '@prefresh/vite'
import { appManifest } from './server/appManifest.ts'
import { crawlerFiles } from './server/crawlerFiles.ts'
import { APP_MANIFEST, HOME_PAGE, homePageFrom, pagesFrom, type ScreensAsMarkup } from './server/pages.ts'
import { vmuxSignaling } from './server/vitePlugin.ts'
import { assetHeadersFile } from './worker/assetHeaders.ts'
import { assetRewritesFile } from './worker/assetRewrites.ts'

const hotReload = process.env.VITEST ? [] : await prefresh()

const CLOUDFLARE = 'cloudflare'

const PREACT_JSX = { jsx: { runtime: 'automatic', importSource: 'preact' } } as const

const cloudflareAssetRules: Plugin = {
  name: 'vmux-cloudflare-asset-rules',
  applyToEnvironment: (environment) => environment.name === 'client',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: '_headers', source: assetHeadersFile() })
    this.emitFile({ type: 'asset', fileName: '_redirects', source: assetRewritesFile() })
  },
}

async function screensAsMarkup(): Promise<ScreensAsMarkup> {
  const { module } = await runnerImport<typeof import('./client/screens/screenMarkup.tsx')>('./client/screens/screenMarkup.tsx', {
    configFile: false,
    oxc: PREACT_JSX,
  })
  return { home: await module.homeMarkup(), faq: await module.faqMarkup() }
}

const pages: Plugin = {
  name: 'vmux-pages',
  enforce: 'post',
  applyToEnvironment: (environment) => environment.name === 'client',
  transformIndexHtml: (shell, { server }) => (server ? homePageFrom(shell) : shell),
  async generateBundle(_, bundle) {
    const shell = bundle[HOME_PAGE]
    if (shell?.type !== 'asset') return
    const files = { ...pagesFrom(String(shell.source), await screensAsMarkup()), ...crawlerFiles(), [APP_MANIFEST]: appManifest() }
    for (const [fileName, source] of Object.entries(files)) {
      if (fileName === HOME_PAGE) shell.source = source
      else this.emitFile({ type: 'asset', fileName, source })
    }
  },
}

export default defineConfig(({ mode }) => ({
  publicDir: 'client/public',
  define: { 'import.meta.env.VITE_SIGNALING': JSON.stringify(mode === CLOUDFLARE ? 'post' : 'websocket') },
  oxc: PREACT_JSX,
  plugins: [hotReload, pages, mode === CLOUDFLARE ? [cloudflare(), cloudflareAssetRules] : vmuxSignaling()],
  build: { outDir: 'dist' },
  server: { port: 5050, strictPort: true, host: true },
  test: {
    root: '.',
    projects: [
      {
        extends: true,
        test: { name: 'node', environment: 'node', include: ['shared/**/*.test.ts', 'server/**/*.test.ts', 'worker/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'client', environment: 'happy-dom', include: ['client/**/*.test.{ts,tsx}'], setupFiles: ['client/testing/setup.ts'] },
      },
    ],
  },
}))
