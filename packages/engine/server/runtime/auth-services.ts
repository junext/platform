import {
  createPlatformAuth,
  permissionsForRole,
  type AuthEmailProvider,
  type PlatformAuthEnvironment,
  type PlatformAuthRuntimeDependencies,
} from '@junext/auth'
import type { ApiRequestContext } from '@junext/gateway'
import type { H3Event } from 'h3'

interface PlatformEventContext {
  readonly cloudflare?: {
    readonly env?: PlatformAuthEnvironment
    readonly context?: { waitUntil?: (promise: Promise<unknown>) => void }
  }
  readonly junextAuthEmailProvider?: AuthEmailProvider
}

function getPlatformEventContext(event: H3Event): PlatformEventContext {
  return event.context as PlatformEventContext
}

export function getPlatformAuthEnvironment(event: H3Event): PlatformAuthEnvironment {
  const environment = getPlatformEventContext(event).cloudflare?.env

  if (!environment?.DB) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Authentication database binding is unavailable',
    })
  }

  return environment
}

export function getPlatformAuthRuntime(event: H3Event): PlatformAuthRuntimeDependencies {
  const eventContext = getPlatformEventContext(event)
  const emailProvider = eventContext.junextAuthEmailProvider

  if (!emailProvider) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Authentication email provider is unavailable',
    })
  }

  const workerContext = eventContext.cloudflare?.context
  return {
    emailProvider,
    waitUntil: (promise) => {
      if (workerContext?.waitUntil) {
        workerContext.waitUntil(promise)
      } else {
        void promise
      }
    },
  }
}

export function createAuthForEvent(event: H3Event) {
  return createPlatformAuth(getPlatformAuthEnvironment(event), getPlatformAuthRuntime(event))
}

export async function resolveApiRequestContext(event: H3Event): Promise<ApiRequestContext> {
  const cookie = getRequestHeader(event, 'cookie')
  if (!cookie?.includes('junext.session_token=')) {
    return {}
  }

  const auth = createAuthForEvent(event)
  const headers = new Headers(
    Object.entries(getRequestHeaders(event)).filter((entry): entry is [string, string] => {
      return typeof entry[1] === 'string'
    }),
  )
  const session = await auth.api.getSession({ headers })

  if (!session) {
    return {}
  }

  return {
    userId: session.user.id,
    permissions: permissionsForRole((session.user as typeof session.user & { role?: string }).role),
  }
}
