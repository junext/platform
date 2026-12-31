import {
  bootstrapInitialAdmin,
  consumeInitialAdminBootstrapAttempt,
  platformSecretsEqual,
} from '@junext/auth'
import {
  getPlatformAuthEnvironment,
  createAuthForEvent,
} from '../../../server/runtime/auth-services'

export default defineEventHandler(async (event) => {
  const environment = getPlatformAuthEnvironment(event)
  const expectedSecret = environment.JUNEXT_INITIAL_ADMIN_SECRET

  if (!expectedSecret) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  if (expectedSecret.length < 32) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Initial admin bootstrap is misconfigured',
    })
  }

  const auth = createAuthForEvent(event)
  const headers = new Headers(
    Object.entries(getRequestHeaders(event)).filter((entry): entry is [string, string] => {
      return typeof entry[1] === 'string'
    }),
  )
  const session = await auth.api.getSession({ headers })

  if (!session) {
    throw createError({ statusCode: 401, statusMessage: 'Authentication required' })
  }
  if (!session.user.emailVerified) {
    throw createError({ statusCode: 403, statusMessage: 'Verified email required' })
  }
  if (!(await consumeInitialAdminBootstrapAttempt(environment.DB))) {
    throw createError({ statusCode: 429, statusMessage: 'Too many bootstrap attempts' })
  }

  const authorization = getRequestHeader(event, 'authorization')
  const presentedSecret = authorization?.match(/^Bearer (.+)$/u)?.[1] ?? ''
  if (!(await platformSecretsEqual(presentedSecret, expectedSecret))) {
    throw createError({ statusCode: 403, statusMessage: 'Bootstrap credentials are invalid' })
  }

  const promoted = await bootstrapInitialAdmin(environment.DB, session.user.id)
  if (!promoted) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Initial admin bootstrap is unavailable or consumed',
    })
  }

  return { status: 'admin-bootstrap-complete' }
})
