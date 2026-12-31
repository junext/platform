import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  apiErrorSchema,
  apiOperations,
  assertValidApiRegistry,
  defineApiOperation,
  healthOperation,
} from '../src/index'

describe('API contracts', () => {
  it('registers the public health operation with every contract field', () => {
    expect(apiOperations).toContain(healthOperation)
    expect(healthOperation).toMatchObject({
      operationId: 'system.health.get',
      method: 'GET',
      path: '/api/v1/health',
      authorization: { type: 'public' },
    })
    expect(healthOperation.paramsSchema.safeParse({}).success).toBe(true)
    expect(healthOperation.querySchema.safeParse({}).success).toBe(true)
    expect(healthOperation.bodySchema.safeParse(undefined).success).toBe(true)
    expect(healthOperation.bodySchema.safeParse({}).success).toBe(false)
    expect(healthOperation.responseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' })
    expect(healthOperation.responseSchema.safeParse({ status: 'down' }).success).toBe(false)
  })

  it('rejects duplicate operation IDs and overlapping method paths', () => {
    const operation = defineApiOperation({
      operationId: 'test.item.get',
      method: 'GET',
      path: '/api/v1/items/:id',
      paramsSchema: z.object({ id: z.string() }).strict(),
      querySchema: z.object({}).strict(),
      bodySchema: z.undefined(),
      responseSchema: z.object({ id: z.string() }).strict(),
      authorization: { type: 'public' },
    })

    expect(() => assertValidApiRegistry([operation, operation])).toThrow(
      /Duplicate API operation ID/,
    )
    expect(() =>
      assertValidApiRegistry([
        operation,
        { ...operation, operationId: 'test.item.by-slug', path: '/api/v1/items/:slug' },
      ]),
    ).toThrow(/Ambiguous API route/)
  })

  it('defines a safe structured API error payload', () => {
    expect(
      apiErrorSchema.parse({
        error: {
          code: 'INVALID_QUERY',
          message: 'Query parameters are invalid',
          details: [{ path: ['limit'], code: 'invalid_type' }],
          requestId: 'request-1',
        },
      }).error.code,
    ).toBe('INVALID_QUERY')
  })
})
