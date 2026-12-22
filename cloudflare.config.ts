import {defineConfig, exports, triggers} from 'cf/config'
export default defineConfig({
  worker: {
    name: 'lab-aura-index', compatibilityDate: '2026-12-01',
    workersDev: true, previewUrls: false,
    entrypoint: './worker/main.mjs',
    assets: {notFoundHandling: 'none'},
    triggers: [triggers.scheduled({schedule:'7,22,37,52 * * * *'})],
    exports: {Observations: exports.durableObject({storage:'sqlite'})}
  }
})
