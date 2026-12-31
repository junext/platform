import {
  apiErrorSchema,
  type ApiOperationContract,
  type ApiOperationInput,
  type ApiOperationResponse,
} from '@junext/contracts'

export interface ApiClientConfig {
  readonly baseUrl: string
  readonly credentials?: RequestCredentials
  readonly headers?: HeadersInit
  readonly fetch?: typeof globalThis.fetch
}

export interface ApiClientRequest<Operation extends ApiOperationContract> {
  readonly params?: ApiOperationInput<Operation>['params']
  readonly query?: ApiOperationInput<Operation>['query']
  readonly body?: ApiOperationInput<Operation>['body']
}

export class ApiClientError extends Error {
  readonly code: string
  readonly status: number
  readonly requestId?: string
  readonly details?: readonly { path: readonly string[]; code: string }[]

  constructor(options: {
    code: string
    message: string
    status: number
    requestId?: string
    details?: readonly { path: readonly string[]; code: string }[]
  }) {
    super(options.message)
    this.name = 'ApiClientError'
    this.code = options.code
    this.status = options.status
    this.requestId = options.requestId
    this.details = options.details
  }
}

function serializePath(path: string, params: unknown): string {
  const values = (params ?? {}) as Record<string, unknown>
  return path.replace(/:([A-Za-z][A-Za-z0-9_]*)/g, (placeholder, key: string) => {
    const value = values[key]
    if (value === undefined || value === null) {
      throw new ApiClientError({
        code: 'INVALID_PARAMS',
        message: `Missing path parameter: ${key}`,
        status: 400,
      })
    }
    return encodeURIComponent(String(value))
  })
}

function serializeQuery(url: URL, query: unknown): void {
  if (!query || typeof query !== 'object') {
    return
  }

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue
    }

    if (Array.isArray(value)) {
      for (const entry of value) {
        url.searchParams.append(key, String(entry))
      }
    } else {
      url.searchParams.set(key, String(value))
    }
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new ApiClientError({
      code: 'INVALID_RESPONSE',
      message: 'Server returned an invalid response',
      status: response.status,
      requestId: response.headers.get('x-request-id') ?? undefined,
    })
  }
}

function validationDetails(issues: readonly { path: PropertyKey[]; code: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String),
    code: issue.code,
  }))
}

export function createApiClient(config: ApiClientConfig) {
  const fetcher = config.fetch ?? globalThis.fetch

  return {
    async request<const Operation extends ApiOperationContract>(
      operation: Operation,
      input: ApiClientRequest<Operation> = {},
    ): Promise<ApiOperationResponse<Operation>> {
      const params = operation.paramsSchema.safeParse(input.params ?? {})
      if (!params.success) {
        throw new ApiClientError({
          code: 'INVALID_PARAMS',
          message: 'Path parameters are invalid',
          status: 400,
          details: validationDetails(params.error.issues),
        })
      }

      const query = operation.querySchema.safeParse(input.query ?? {})
      if (!query.success) {
        throw new ApiClientError({
          code: 'INVALID_QUERY',
          message: 'Query parameters are invalid',
          status: 400,
          details: validationDetails(query.error.issues),
        })
      }

      const body = operation.bodySchema.safeParse(input.body)
      if (!body.success) {
        throw new ApiClientError({
          code: 'INVALID_BODY',
          message: 'Request body is invalid',
          status: 400,
          details: validationDetails(body.error.issues),
        })
      }

      const path = serializePath(operation.path, params.data)
      const url = new URL(path, config.baseUrl)
      serializeQuery(url, query.data)

      const headers = new Headers(config.headers)
      headers.set('accept', 'application/json')
      const hasBody = body.data !== undefined
      if (hasBody) {
        headers.set('content-type', 'application/json')
      }

      const response = await fetcher(url, {
        method: operation.method,
        credentials: config.credentials ?? 'same-origin',
        headers,
        ...(hasBody ? { body: JSON.stringify(body.data) } : {}),
      })

      const payload = response.status === 204 ? undefined : await readJson(response)
      if (!response.ok) {
        const parsedError = apiErrorSchema.safeParse(payload)
        if (parsedError.success) {
          throw new ApiClientError({
            code: parsedError.data.error.code,
            message: parsedError.data.error.message,
            status: response.status,
            requestId: parsedError.data.error.requestId,
            details: parsedError.data.error.details,
          })
        }

        throw new ApiClientError({
          code: 'HTTP_ERROR',
          message: 'API request failed',
          status: response.status,
          requestId: response.headers.get('x-request-id') ?? undefined,
        })
      }

      const parsedResponse = operation.responseSchema.safeParse(payload)
      if (!parsedResponse.success) {
        throw new ApiClientError({
          code: 'INVALID_RESPONSE',
          message: 'Server returned a response that does not match the API contract',
          status: response.status,
          requestId: response.headers.get('x-request-id') ?? undefined,
          details: validationDetails(parsedResponse.error.issues),
        })
      }

      return parsedResponse.data as ApiOperationResponse<Operation>
    },
  }
}
