export default defineNuxtConfig({
  extends: ['@junext/engine'],
  compatibilityDate: '2026-12-28',
  devtools: { enabled: true },
  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      nodeCompat: true,
      deployConfig: true,
    },
  },
})
