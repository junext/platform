import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { defineApiOperation } from '@junext/contracts'
import { createApiDispatcher, type ApiHandlerMap } from '../src/index'

const paramsSchema = z.object({ id: z.string().min(2) }).strict()
const querySchema = z.object({ q: z.string().optional() }).strict()
const emptyBodySchema = z.undefined()
const bodySchema = z.object({ value: z.string().min(1) }).strict()

const getItem = defineApiOperation({
  operationId: 'test.item.get',
  method: 'GET',
  path: '/api/v1/items/:id',
  paramsSchema,
  querySchema,
  bodySchema: emptyBodySchema,
  responseSchema: z
    .object({ method: z.literal('GET'), id: z.string(), q: z.string().optional() })
    .strict(),
  authorization: { type: 'public' },
})

const postItem = defineApiOperation({
  operationId: 'test.item.post',
  method: 'POST',
  path: '/api/v1/items/:id',
  paramsSchema,
  querySchema,
  bodySchema,
  responseSchema: z
    .object({ method: z.literal('POST'), id: z.string(), value: z.string() })
    .strict(),
  authorization: { type: 'public' },
})

const putItem = defineApiOperation({
  operationId: 'test.item.put',
  method: 'PUT',
  path: '/api/v1/items/:id',
  paramsSchema,
  querySchema,
  bodySchema,
  responseSchema: z
    .object({ method: z.literal('PUT'), id: z.string(), value: z.string() })
    .strict(),
  authorization: { type: 'public' },
})

const patchItem = defineApiOperation({
  operationId: 'test.item.patch',
  method: 'PATCH',
  path: '/api/v1/items/:id',
  paramsSchema,
  querySchema,
  bodySchema,
  responseSchema: z
    .object({ method: z.literal('PATCH'), id: z.string(), value: z.string() })
    .strict(),
  authorization: { type: 'public' },
})

const deleteItem = defineApiOperation({
  operationId: 'test.item.delete',
  method: 'DELETE',
  path: '/api/v1/items/:id',
  paramsSchema,
  querySchema,
  bodySchema: emptyBodySchema,
  responseSchema: z.object({ deleted: z.boolean() }).strict(),
  authorization: { type: 'public' },
})

const protectedItem = defineApiOperation({
  operationId: 'test.item.protected',
  method: 'GET',
  path: '/api/v1/private/:id',
  paramsSchema,
  querySchema,
  bodySchema: emptyBodySchema,
  responseSchema: z.object({ id: z.string() }).strict(),
  authorization: { type: 'permissions', permissions: ['items:read'] },
})

const operations = [getItem, postItem, putItem, patchItem, deleteItem] as const

const handlers = {
  [getItem.operationId]: ({ params, query }) => ({ method: 'GET', id: params.id, q: query.q }),
  [postItem.operationId]: ({ params, body }) => ({
    method: 'POST',
    id: params.id,
    value: body.value,
  }),
  [putItem.operationId]: ({ params, body }) => ({
    method: 'PUT',
    id: params.id,
    value: body.value,
  }),
  [patchItem.operationId]: ({ params, body }) => ({
    method: 'PATCH',
    id: params.id,
    value: body.value,
  }),
  [deleteItem.operationId]: () => ({ deleted: true }),
} satisfies ApiHandlerMap<typeof operations>

describe('API dispatcher', () => {
  const dispatch = createApiDispatcher(operations, handlers)

  it.each([
    ['GET', { method: 'GET', id: '42', q: 'ok' }],
    ['POST', { method: 'POST', id: '42', value: 'new' }],
    ['PUT', { method: 'PUT', id: '42', value: 'new' }],
    ['PATCH', { method: 'PATCH', id: '42', value: 'new' }],
    ['DELETE', { deleted: true }],
  ] as const)('dispatches %s through its registered operation', async (method, expected) => {
    const result = await dispatch({
      method,
      pathname: '/api/v1/items/42',
      query: { q: 'ok' },
      body: method === 'GET' || method === 'DELETE' ? undefined : { value: 'new' },
    })

    expect(result.status).toBe(200)
    expect(result.body).toEqual(expected)
  })

  it('matches encoded path segments and a trailing slash', async () => {
    const encoded = await dispatch({ method: 'GET', pathname: '/api/v1/items/folder%2Fname' })
    const trailingSlash = await dispatch({ method: 'GET', pathname: '/api/v1/items/42/' })

    expect(encoded.body).toEqual({ method: 'GET', id: 'folder/name', q: undefined })
    expect(trailingSlash.status).toBe(200)
  })

  it('implements HEAD and OPTIONS from the registered method set', async () => {
    const head = await dispatch({ method: 'HEAD', pathname: '/api/v1/items/42' })
    const options = await dispatch({ method: 'OPTIONS', pathname: '/api/v1/items/42' })

    expect(head.status).toBe(200)
    expect(head.body).toEqual({ method: 'GET', id: '42', q: undefined })
    expect(options.status).toBe(204)
    expect(options.headers.Allow).toContain('GET')
    expect(options.headers.Allow).toContain('HEAD')
    expect(options.headers.Allow).toContain('OPTIONS')
  })

  it('returns safe 404, 405, and invalid path errors', async () => {
    const missing = await dispatch({ method: 'GET', pathname: '/api/v1/missing' })
    const unsupported = await dispatch({ method: 'TRACE', pathname: '/api/v1/items/42' })
    const malformedPath = await dispatch({ method: 'GET', pathname: '/api/v1/items/%E0%A4%A' })

    expect(missing).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND' } } })
    expect(unsupported).toMatchObject({
      status: 405,
      body: { error: { code: 'METHOD_NOT_ALLOWED' } },
    })
    expect(malformedPath).toMatchObject({
      status: 400,
      body: { error: { code: 'INVALID_PATH' } },
    })
  })

  it('validates params, query, and body before calling a handler', async () => {
    const invalidParams = await dispatch({ method: 'GET', pathname: '/api/v1/items/x' })
    const invalidQuery = await dispatch({
      method: 'GET',
      pathname: '/api/v1/items/42',
      query: { extra: 'unexpected' },
    })
    const invalidBody = await dispatch({
      method: 'DELETE',
      pathname: '/api/v1/items/42',
      body: { value: 'not allowed' },
    })

    expect(invalidParams).toMatchObject({
      status: 400,
      body: { error: { code: 'INVALID_PARAMS' } },
    })
    expect(invalidQuery).toMatchObject({ status: 400, body: { error: { code: 'INVALID_QUERY' } } })
    expect(invalidBody).toMatchObject({ status: 400, body: { error: { code: 'INVALID_BODY' } } })
  })

  it('enforces authorization from the operation contract', async () => {
    const protectedOperations = [protectedItem] as const
    const protectedHandlers = {
      [protectedItem.operationId]: ({ params }) => ({ id: params.id }),
    } satisfies ApiHandlerMap<typeof protectedOperations>
    const protectedDispatch = createApiDispatcher(protectedOperations, protectedHandlers)

    const unauthenticated = await protectedDispatch({
      method: 'GET',
      pathname: '/api/v1/private/42',
    })
    const forbidden = await protectedDispatch({
      method: 'GET',
      pathname: '/api/v1/private/42',
      context: { userId: 'user-1', permissions: [] },
    })
    const permitted = await protectedDispatch({
      method: 'GET',
      pathname: '/api/v1/private/42',
      context: { userId: 'user-1', permissions: ['items:read'] },
    })

    expect(unauthenticated).toMatchObject({
      status: 401,
      body: { error: { code: 'UNAUTHENTICATED' } },
    })
    expect(forbidden).toMatchObject({ status: 403, body: { error: { code: 'FORBIDDEN' } } })
    expect(permitted).toMatchObject({ status: 200, body: { id: '42' } })
  })

  it('validates handler responses and hides thrown errors', async () => {
    const invalidResponse = createApiDispatcher(
      [getItem] as const,
      {
        [getItem.operationId]: () => ({ method: 'GET', id: '42', extra: 'secret' }),
      } as unknown as ApiHandlerMap<readonly [typeof getItem]>,
    )
    const throwingHandler = createApiDispatcher(
      [getItem] as const,
      {
        [getItem.operationId]: () => {
          throw new Error('private database details')
        },
      } as unknown as ApiHandlerMap<readonly [typeof getItem]>,
    )

    const invalid = await invalidResponse({ method: 'GET', pathname: '/api/v1/items/42' })
    const thrown = await throwingHandler({ method: 'GET', pathname: '/api/v1/items/42' })

    expect(invalid).toMatchObject({ status: 500, body: { error: { code: 'INVALID_RESPONSE' } } })
    expect(JSON.stringify(thrown.body)).not.toContain('private database details')
    expect(thrown).toMatchObject({ status: 500, body: { error: { code: 'INTERNAL_ERROR' } } })
  })

  it('returns a request ID for every outcome', async () => {
    const result = await dispatch({
      method: 'GET',
      pathname: '/api/v1/items/42',
      requestId: 'test-request-id',
    })

    expect(result.headers['x-request-id']).toBe('test-request-id')
  })
})
