import { apiOperations } from '@junext/contracts'
import { createApiDispatcher, createApiFailure, type ApiRequestContext } from '@junext/gateway'
import { createPlatformApiHandlers } from '../../runtime/api-handlers'
import { resolveApiRequestContext } from '../../runtime/auth-services'
const methodsWithBodies = new Set(['POST', 'PUT', 'PATCH'])

export default defineEventHandler(async (event) => {
  const dispatch = createApiDispatcher(
    apiOperations,
    createPlatformApiHandlers(event.context.cloudflare?.env?.DB),
  )
  const method = getMethod(event)
  let body: unknown

  if (methodsWithBodies.has(method)) {
    try {
      body = await readBody(event)
    } catch {
      const invalidBody = createApiFailure(
        400,
        'INVALID_JSON',
        'Request body must contain valid JSON',
      )
      setResponseStatus(event, invalidBody.status)
      for (const [name, value] of Object.entries(invalidBody.headers)) {
        setResponseHeader(event, name, value)
      }
      return invalidBody.body
    }
  }

  const result = await dispatch({
    method,
    pathname: getRequestURL(event).pathname,
    query: getQuery(event),
    body,
    context: (await resolveApiRequestContext(event)) as ApiRequestContext | undefined,
  })

  setResponseStatus(event, result.status)
  for (const [name, value] of Object.entries(result.headers)) {
    setResponseHeader(event, name, value)
  }

  if (result.status === 204) {
    return undefined
  }

  return result.body
})
