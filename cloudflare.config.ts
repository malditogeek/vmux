import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './worker/main.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'vmux',
    compatibilityDate: '2026-12-19',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint,
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/signaling', '/new'] },
    domains: ['vmux.co'],
    observability: { logs: { enabled: true, invocationLogs: false } },
    env: {
      STUN_URLS: bindings.text('stun:stun.cloudflare.com:3478'),
      CLOUDFLARE_TURN_KEY_ID: bindings.secret(),
      CLOUDFLARE_TURN_API_TOKEN: bindings.secret(),
    },
    exports: { Signaling: exports.durableObject({ storage: 'sqlite' }) },
  },
})
