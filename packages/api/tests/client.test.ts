import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { defineApiOperation, healthOperation } from '@junext/contracts'
import { ApiClientError, createApiClient } from '../src/index'

const updateItem = defineApiOperation({
  operationId: 'test.item.update',
  method: 'PUT',
  path: '/api/v1/items/:id',
  paramsSchema: z.object({ id: z.string() }).strict(),
  querySchema: z.object({ mode: z.enum(['full', 'partial']) }).strict(),
  bodySchema: z.object({ value: z.string() }).strict(),
  responseSchema: z.object({ saved: z.boolean() }).strict(),
  authorization: { type: 'authenticated' },
})

describe('API client', () => {
  it('uses the operation contract to build a GET request and validate its response', async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    )
    const client = createApiClient({ baseUrl: 'https://platform.example', fetch: fetcher })

    await expect(client.request(healthOperation)).resolves.toEqual({ status: 'ok' })
    expect(fetcher).toHaveBeenCalledWith(
      new URL('https://platform.example/api/v1/health'),
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    )
  })

  it('serializes path params, query and JSON body from the same operation', async () => {
    let requestUrl: URL | undefined
    let requestInit: RequestInit | undefined
    const fetcher: typeof fetch = async (input, init) => {
      requestUrl = new URL(String(input))
      requestInit = init
      return new Response(JSON.stringify({ saved: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    const client = createApiClient({ baseUrl: 'https://platform.example', fetch: fetcher })

    await expect(
      client.request(updateItem, {
        params: { id: 'folder/item' },
        query: { mode: 'full' },
        body: { value: 'updated' },
      }),
    ).resolves.toEqual({ saved: true })

    expect(requestUrl?.pathname).toBe('/api/v1/items/folder%2Fitem')
    expect(requestUrl?.searchParams.get('mode')).toBe('full')
    expect(requestInit).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ value: 'updated' }),
    })
    expect(new Headers(requestInit?.headers).get('content-type')).toBe('application/json')
  })

  it('normalizes server API errors without exposing unknown payloads', async () => {
    const fetcher: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 'FORBIDDEN',
            message: 'You are not allowed to perform this operation',
            requestId: 'request-1',
          },
        }),
        { status: 403, headers: { 'content-type': 'application/json' } },
      )
    const client = createApiClient({ baseUrl: 'https://platform.example', fetch: fetcher })

    await expect(client.request(healthOperation)).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'FORBIDDEN',
      status: 403,
      requestId: 'request-1',
    })
  })

  it('rejects responses that do not match the operation schema', async () => {
    const fetcher: typeof fetch = async () =>
      new Response(JSON.stringify({ status: 'not-ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    const client = createApiClient({ baseUrl: 'https://platform.example', fetch: fetcher })

    await expect(client.request(healthOperation)).rejects.toBeInstanceOf(ApiClientError)
    await expect(client.request(healthOperation)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      status: 200,
    })
  })
})
