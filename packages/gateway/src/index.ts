import {
  assertValidApiRegistry,
  type ApiAuthorizationRequirement,
  type ApiOperationContract,
  type ApiOperationInput,
  type ApiOperationResponse,
} from '@junext/contracts'

export interface ApiRequestContext {
  readonly userId?: string | null
  readonly permissions?: readonly string[]
}

export interface ApiDispatchRequest {
  readonly method: string
  readonly pathname: string
  readonly query?: unknown
  readonly body?: unknown
  readonly context?: ApiRequestContext
  readonly requestId?: string
}

export interface ApiDispatchResult {
  readonly status: number
  readonly headers: Readonly<Record<string, string>>
  readonly body: unknown
}

export type ApiOperationHandler<Operation extends ApiOperationContract> = (
  input: ApiOperationInput<Operation> & { context: ApiRequestContext },
) => ApiOperationResponse<Operation> | Promise<ApiOperationResponse<Operation>>

export type ApiHandlerMap<Operations extends readonly ApiOperationContract[]> = {
  [Operation in Operations[number] as Operation['operationId']]: ApiOperationHandler<Operation>
}

interface CompiledOperation {
  readonly operation: ApiOperationContract
  readonly segments: readonly string[]
}

function createRequestId(): string {
  return globalThis.crypto.randomUUID()
}

function failure(
  requestId: string,
  status: number,
  code: string,
  message: string,
  details?: readonly { path: readonly string[]; code: string }[],
  headers: Readonly<Record<string, string>> = {},
): ApiDispatchResult {
  return {
    status,
    headers: { 'x-request-id': requestId, ...headers },
    body: {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId,
      },
    },
  }
}

export function createApiFailure(
  status: number,
  code: string,
  message: string,
  requestId = createRequestId(),
): ApiDispatchResult {
  return failure(requestId, status, code, message)
}

export class ApiOperationError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiOperationError'
  }
}

function decodePath(pathname: string): string[] | undefined {
  const withoutTrailingSlash = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname
  const rawSegments = withoutTrailingSlash.slice(1).split('/')
  if (rawSegments.some((segment) => segment.length === 0)) {
    return undefined
  }

  try {
    return rawSegments.map((segment) => decodeURIComponent(segment))
  } catch {
    return undefined
  }
}

function matchPath(
  template: readonly string[],
  path: readonly string[],
): Record<string, string> | undefined {
  if (template.length !== path.length) {
    return undefined
  }

  const params: Record<string, string> = {}
  for (let index = 0; index < template.length; index += 1) {
    const expected = template[index]
    const actual = path[index]
    if (expected === undefined || actual === undefined) {
      return undefined
    }
    if (expected.startsWith(':')) {
      params[expected.slice(1)] = actual
    } else if (expected !== actual) {
      return undefined
    }
  }

  return params
}

function allowedMethods(operations: readonly CompiledOperation[]): string {
  const methods = new Set<string>(operations.map(({ operation }) => operation.method))
  if (methods.has('GET')) {
    methods.add('HEAD')
  }
  methods.add('OPTIONS')
  return [...methods].join(', ')
}

function authorizationFailure(
  requirement: ApiAuthorizationRequirement,
  context: ApiRequestContext,
  requestId: string,
): ApiDispatchResult | undefined {
  if (requirement.type === 'public') {
    return undefined
  }

  if (!context.userId) {
    return failure(requestId, 401, 'UNAUTHENTICATED', 'Authentication is required')
  }

  if (requirement.type === 'authenticated') {
    return undefined
  }

  const granted = new Set(context.permissions ?? [])
  const hasAccess =
    requirement.mode === 'any'
      ? requirement.permissions.some((permission) => granted.has(permission))
      : requirement.permissions.every((permission) => granted.has(permission))

  if (!hasAccess) {
    return failure(requestId, 403, 'FORBIDDEN', 'You are not allowed to perform this operation')
  }

  return undefined
}

function validationDetails(issues: readonly { path: PropertyKey[]; code: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String),
    code: issue.code,
  }))
}

export function createApiDispatcher<const Operations extends readonly ApiOperationContract[]>(
  operations: Operations,
  handlers: ApiHandlerMap<Operations>,
) {
  assertValidApiRegistry(operations)

  const compiled: CompiledOperation[] = operations.map((operation) => ({
    operation,
    segments: operation.path.slice(1).split('/'),
  }))

  return async function dispatch(request: ApiDispatchRequest): Promise<ApiDispatchResult> {
    const requestId = request.requestId ?? createRequestId()
    const method = request.method.toUpperCase()
    const path = decodePath(request.pathname)

    if (!path) {
      return failure(requestId, 400, 'INVALID_PATH', 'Request path is invalid')
    }

    const matched = compiled.flatMap((entry) => {
      const params = matchPath(entry.segments, path)
      return params ? [{ ...entry, params }] : []
    })

    if (matched.length === 0) {
      return failure(requestId, 404, 'NOT_FOUND', 'API operation was not found')
    }

    const allow = allowedMethods(matched)
    if (method === 'OPTIONS') {
      return {
        status: 204,
        headers: { Allow: allow, 'x-request-id': requestId },
        body: undefined,
      }
    }

    const route =
      matched.find(({ operation }) => operation.method === method) ??
      (method === 'HEAD' ? matched.find(({ operation }) => operation.method === 'GET') : undefined)

    if (!route) {
      return failure(
        requestId,
        405,
        'METHOD_NOT_ALLOWED',
        'HTTP method is not allowed',
        undefined,
        {
          Allow: allow,
        },
      )
    }

    const context = request.context ?? {}
    const authorizationError = authorizationFailure(
      route.operation.authorization,
      context,
      requestId,
    )
    if (authorizationError) {
      return authorizationError
    }

    const params = route.operation.paramsSchema.safeParse(route.params)
    if (!params.success) {
      return failure(
        requestId,
        400,
        'INVALID_PARAMS',
        'Path parameters are invalid',
        validationDetails(params.error.issues),
      )
    }

    const query = route.operation.querySchema.safeParse(request.query ?? {})
    if (!query.success) {
      return failure(
        requestId,
        400,
        'INVALID_QUERY',
        'Query parameters are invalid',
        validationDetails(query.error.issues),
      )
    }

    const body = route.operation.bodySchema.safeParse(request.body)
    if (!body.success) {
      return failure(
        requestId,
        400,
        'INVALID_BODY',
        'Request body is invalid',
        validationDetails(body.error.issues),
      )
    }

    const handler = handlers[route.operation.operationId as keyof typeof handlers] as
      ApiOperationHandler<typeof route.operation> | undefined
    if (!handler) {
      return failure(requestId, 500, 'HANDLER_NOT_CONFIGURED', 'API operation is unavailable')
    }

    try {
      const response = await handler({
        params: params.data,
        query: query.data,
        body: body.data,
        context,
      })
      const parsedResponse = route.operation.responseSchema.safeParse(response)
      if (!parsedResponse.success) {
        return failure(
          requestId,
          500,
          'INVALID_RESPONSE',
          'API operation returned an invalid response',
          validationDetails(parsedResponse.error.issues),
        )
      }

      return {
        status: 200,
        headers: { 'x-request-id': requestId },
        body: parsedResponse.data,
      }
    } catch (error) {
      if (error instanceof ApiOperationError) {
        return failure(requestId, error.status, error.code, error.message)
      }

      return failure(requestId, 500, 'INTERNAL_ERROR', 'An unexpected error occurred')
    }
  }
}
