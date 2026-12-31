# @junext/engine

Sdílený Nuxt 4 layer pro aplikace postavené na Junext Platform. Poskytuje Nuxt UI, klientské composables a serverovou kompozici pro API, CMS a Auth.

## Použití

```sh
pnpm add @junext/engine
```

```ts
export default defineNuxtConfig({
  extends: ['@junext/engine'],
})
```

Aplikace vlastní svůj Nuxt/Nitro Worker config, bindings, secrets a deployment workflow. Balíček sám žádný Worker nenasazuje ani nevytváří Cloudflare resources. Podporovaný základ je Nuxt 4.7.1+ a Vue 3.5+.
