import { z } from 'zod'

export const apiMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const

export type ApiMethod = (typeof apiMethods)[number]

export type ApiAuthorizationRequirement =
  | { readonly type: 'public' }
  | { readonly type: 'authenticated' }
  | {
      readonly type: 'permissions'
      readonly permissions: readonly string[]
      readonly mode?: 'all' | 'any'
    }

export interface ApiOperationContract<
  ParamsSchema extends z.ZodType = z.ZodType,
  QuerySchema extends z.ZodType = z.ZodType,
  BodySchema extends z.ZodType = z.ZodType,
  ResponseSchema extends z.ZodType = z.ZodType,
> {
  readonly operationId: string
  readonly method: ApiMethod
  readonly path: string
  readonly paramsSchema: ParamsSchema
  readonly querySchema: QuerySchema
  readonly bodySchema: BodySchema
  readonly responseSchema: ResponseSchema
  readonly authorization: ApiAuthorizationRequirement
}

export function defineApiOperation<const Operation extends ApiOperationContract>(
  operation: Operation,
): Operation {
  return operation
}

export type ApiOperationInput<Operation extends ApiOperationContract> = {
  params: z.output<Operation['paramsSchema']>
  query: z.output<Operation['querySchema']>
  body: z.output<Operation['bodySchema']>
}

export type ApiOperationResponse<Operation extends ApiOperationContract> = z.output<
  Operation['responseSchema']
>

export const apiErrorDetailSchema = z
  .object({
    path: z.array(z.string()),
    code: z.string(),
  })
  .strict()

export const apiErrorSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        message: z.string(),
        details: z.array(apiErrorDetailSchema).optional(),
        requestId: z.string(),
      })
      .strict(),
  })
  .strict()

export type ApiErrorPayload = z.output<typeof apiErrorSchema>

const pathParameterPattern = /^:[A-Za-z][A-Za-z0-9_]*$/

function pathSegments(path: string, operationId: string): string[] {
  if (!path.startsWith('/api/v1/') || path.includes('?') || path.includes('#')) {
    throw new Error(`Invalid API path for operation ${operationId}`)
  }

  const segments = path.slice(1).split('/')
  if (segments.some((segment) => segment.length === 0)) {
    throw new Error(`Invalid API path for operation ${operationId}`)
  }

  const parameterNames = segments
    .filter((segment) => segment.startsWith(':'))
    .map((segment) => {
      if (!pathParameterPattern.test(segment)) {
        throw new Error(`Invalid path parameter in operation ${operationId}`)
      }
      return segment.slice(1)
    })

  if (new Set(parameterNames).size !== parameterNames.length) {
    throw new Error(`Duplicate path parameter in operation ${operationId}`)
  }

  return segments
}

function pathsMayOverlap(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((segment, index) => {
      const other = right[index]
      if (other === undefined) {
        return false
      }
      return segment.startsWith(':') || other.startsWith(':') || segment === other
    })
  )
}

export function assertValidApiRegistry(operations: readonly ApiOperationContract[]): void {
  const operationIds = new Set<string>()
  const parsedPaths = operations.map((operation) => ({
    operation,
    segments: pathSegments(operation.path, operation.operationId),
  }))

  for (const { operation, segments } of parsedPaths) {
    if (operationIds.has(operation.operationId)) {
      throw new Error(`Duplicate API operation ID: ${operation.operationId}`)
    }
    operationIds.add(operation.operationId)

    if (
      operation.authorization.type === 'permissions' &&
      operation.authorization.permissions.length === 0
    ) {
      throw new Error(`Permission requirement is empty for ${operation.operationId}`)
    }

    for (const other of parsedPaths) {
      if (
        other.operation.operationId !== operation.operationId &&
        other.operation.method === operation.method &&
        pathsMayOverlap(segments, other.segments)
      ) {
        throw new Error(
          `Ambiguous API route: ${operation.method} ${operation.path} overlaps ${other.operation.path}`,
        )
      }
    }
  }
}

export const healthOperation = defineApiOperation({
  operationId: 'system.health.get',
  method: 'GET',
  path: '/api/v1/health',
  paramsSchema: z.object({}).strict(),
  querySchema: z.object({}).strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      status: z.literal('ok'),
    })
    .strict(),
  authorization: { type: 'public' },
})

export const publicCmsPageSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    locale: z.string().min(2).max(16),
    title: z.string(),
    content: z.string(),
    publishedAt: z.iso.datetime().nullable(),
  })
  .strict()

export const getPublishedPageOperation = defineApiOperation({
  operationId: 'cms.page.getPublished',
  method: 'GET',
  path: '/api/v1/cms/pages/:slug',
  paramsSchema: z
    .object({
      slug: z.string().min(1),
    })
    .strict(),
  querySchema: z
    .object({
      locale: z.string().min(2).max(16),
    })
    .strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      page: publicCmsPageSchema.nullable(),
    })
    .strict(),
  authorization: { type: 'public' },
})

export const publicCmsNavigationItemSchema = z
  .object({
    id: z.string().min(1),
    label: z.string(),
    href: z.string().min(1),
    position: z.number().int().nonnegative(),
  })
  .strict()

export const publicCmsNavigationSchema = z
  .object({
    id: z.string().min(1),
    key: z.string().min(1),
    locale: z.string().min(2).max(16),
    title: z.string(),
    items: z.array(publicCmsNavigationItemSchema),
    publishedAt: z.iso.datetime().nullable(),
  })
  .strict()

export const getPublishedNavigationOperation = defineApiOperation({
  operationId: 'cms.navigation.getPublished',
  method: 'GET',
  path: '/api/v1/cms/navigation/:key',
  paramsSchema: z
    .object({
      key: z.string().min(1),
    })
    .strict(),
  querySchema: z
    .object({
      locale: z.string().min(2).max(16),
    })
    .strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      navigation: publicCmsNavigationSchema.nullable(),
    })
    .strict(),
  authorization: { type: 'public' },
})

export const adminCmsPageSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    locale: z.string().min(2).max(16),
    title: z.string(),
    content: z.string(),
    status: z.enum(['draft', 'published']),
    publishedAt: z.iso.datetime().nullable(),
    hasUnpublishedChanges: z.boolean(),
    updatedAt: z.iso.datetime(),
  })
  .strict()

const adminCmsPageInputSchema = z
  .object({
    slug: z.string().min(1).max(160),
    locale: z.string().min(2).max(16),
    title: z.string().min(1).max(240),
    content: z.string().max(200_000),
  })
  .strict()

export const listAdminCmsPagesOperation = defineApiOperation({
  operationId: 'admin.cms.pages.list',
  method: 'GET',
  path: '/api/v1/admin/cms/pages',
  paramsSchema: z.object({}).strict(),
  querySchema: z.object({}).strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      pages: z.array(adminCmsPageSchema),
    })
    .strict(),
  authorization: { type: 'permissions', permissions: ['cms:read'] },
})

export const createAdminCmsPageOperation = defineApiOperation({
  operationId: 'admin.cms.pages.create',
  method: 'POST',
  path: '/api/v1/admin/cms/pages',
  paramsSchema: z.object({}).strict(),
  querySchema: z.object({}).strict(),
  bodySchema: adminCmsPageInputSchema,
  responseSchema: z
    .object({
      page: adminCmsPageSchema,
    })
    .strict(),
  authorization: { type: 'permissions', permissions: ['cms:write'] },
})

export const updateAdminCmsPageOperation = defineApiOperation({
  operationId: 'admin.cms.pages.update',
  method: 'PATCH',
  path: '/api/v1/admin/cms/pages/:id',
  paramsSchema: z
    .object({
      id: z.string().min(1),
    })
    .strict(),
  querySchema: z.object({}).strict(),
  bodySchema: adminCmsPageInputSchema,
  responseSchema: z
    .object({
      page: adminCmsPageSchema,
    })
    .strict(),
  authorization: { type: 'permissions', permissions: ['cms:write'] },
})

export const deleteAdminCmsPageOperation = defineApiOperation({
  operationId: 'admin.cms.pages.delete',
  method: 'DELETE',
  path: '/api/v1/admin/cms/pages/:id',
  paramsSchema: z
    .object({
      id: z.string().min(1),
    })
    .strict(),
  querySchema: z.object({}).strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      deleted: z.literal(true),
    })
    .strict(),
  authorization: { type: 'permissions', permissions: ['cms:delete'] },
})

export const publishAdminCmsPageOperation = defineApiOperation({
  operationId: 'admin.cms.pages.publish',
  method: 'POST',
  path: '/api/v1/admin/cms/pages/:id/publish',
  paramsSchema: z
    .object({
      id: z.string().min(1),
    })
    .strict(),
  querySchema: z.object({}).strict(),
  bodySchema: z.undefined(),
  responseSchema: z
    .object({
      page: adminCmsPageSchema,
    })
    .strict(),
  authorization: { type: 'permissions', permissions: ['cms:publish'] },
})

export const apiOperations = [
  healthOperation,
  getPublishedPageOperation,
  getPublishedNavigationOperation,
  listAdminCmsPagesOperation,
  createAdminCmsPageOperation,
  updateAdminCmsPageOperation,
  deleteAdminCmsPageOperation,
  publishAdminCmsPageOperation,
] as const

export type AdminCmsPage = z.output<typeof adminCmsPageSchema>
export type GetPublishedPageResponse = ApiOperationResponse<typeof getPublishedPageOperation>
export type GetPublishedNavigationResponse = ApiOperationResponse<
  typeof getPublishedNavigationOperation
>

assertValidApiRegistry(apiOperations)
