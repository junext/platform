import { fileURLToPath } from 'node:url'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'
import { describe, expect, it } from 'vitest'

describe('Nuxt/H3 API catch-all', async () => {
  await setup({
    rootDir: fileURLToPath(new URL('../..', import.meta.url)),
    dev: true,
  })

  it('serves the registered health operation', async () => {
    await expect($fetch('/api/v1/health')).resolves.toEqual({ status: 'ok' })
  })

  it('matches encoded path segments and a trailing slash', async () => {
    const encoded = await fetch('/api/v1/%68ealth')
    const trailingSlash = await fetch('/api/v1/health/')

    expect(encoded.status).toBe(200)
    expect(await encoded.json()).toEqual({ status: 'ok' })
    expect(trailingSlash.status).toBe(200)
  })

  it('returns a safe not-found error for unknown API paths', async () => {
    const response = await fetch('/api/v1/missing')

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'NOT_FOUND', message: 'API operation was not found' },
    })
  })

  it('rejects unsupported methods and validates query parameters', async () => {
    const unsupportedMethod = await fetch('/api/v1/health', { method: 'POST' })
    const invalidQuery = await fetch('/api/v1/health?extra=unexpected')
    const invalidJson = await fetch('/api/v1/health', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    })

    expect(unsupportedMethod.status).toBe(405)
    expect(unsupportedMethod.headers.get('allow')).toContain('GET')
    expect(invalidQuery.status).toBe(400)
    expect(invalidJson.status).toBe(400)
    await expect(invalidQuery.json()).resolves.toMatchObject({
      error: { code: 'INVALID_QUERY' },
    })
    await expect(invalidJson.json()).resolves.toMatchObject({
      error: { code: 'INVALID_JSON' },
    })
  })

  it('supports HEAD without a response body and derives OPTIONS from the registry', async () => {
    const head = await fetch('/api/v1/health', { method: 'HEAD' })
    const options = await fetch('/api/v1/health', { method: 'OPTIONS' })

    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
    expect(options.status).toBe(204)
    expect(options.headers.get('allow')).toContain('HEAD')
    expect(options.headers.get('allow')).toContain('OPTIONS')
  })
})
