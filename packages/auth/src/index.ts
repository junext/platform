import { betterAuth, type BetterAuthOptions } from 'better-auth'
import type { AuthEmailMessage, AuthEmailProvider } from './email.js'

export type { AuthEmailKind, AuthEmailMessage, AuthEmailProvider } from './email.js'

export const platformRoles = ['viewer', 'editor', 'admin'] as const

export type PlatformRole = (typeof platformRoles)[number]

export const permissionsByRole: Readonly<Record<PlatformRole, readonly string[]>> = {
  viewer: ['cms:read'],
  editor: ['cms:read', 'cms:write'],
  admin: ['cms:read', 'cms:write', 'cms:publish', 'cms:delete'],
}

export interface PlatformAuthEnvironment {
  readonly DB: D1Database
  readonly BETTER_AUTH_SECRET: string
  readonly BETTER_AUTH_URL: string
  readonly BETTER_AUTH_ALLOW_SIGN_UP?: string
  readonly BETTER_AUTH_GOOGLE_CLIENT_ID?: string
  readonly BETTER_AUTH_GOOGLE_CLIENT_SECRET?: string
  readonly BETTER_AUTH_FACEBOOK_CLIENT_ID?: string
  readonly BETTER_AUTH_FACEBOOK_CLIENT_SECRET?: string
  readonly JUNEXT_INITIAL_ADMIN_SECRET?: string
}

export interface PlatformAuthRuntimeDependencies {
  readonly emailProvider: AuthEmailProvider
  readonly waitUntil: (promise: Promise<unknown>) => void
}

export const platformAuthSchemaOptions = {
  appName: 'junext',
  basePath: '/api/auth',
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    requireEmailVerification: true,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
  },
  user: {
    fields: {
      emailVerified: 'email_verified',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    additionalFields: {
      role: {
        type: [...platformRoles],
        required: true,
        defaultValue: 'viewer',
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    fields: {
      expiresAt: 'expires_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      ipAddress: 'ip_address',
      userAgent: 'user_agent',
      userId: 'user_id',
    },
  },
  account: {
    fields: {
      accountId: 'account_id',
      providerId: 'provider_id',
      userId: 'user_id',
      accessToken: 'access_token',
      refreshToken: 'refresh_token',
      idToken: 'id_token',
      accessTokenExpiresAt: 'access_token_expires_at',
      refreshTokenExpiresAt: 'refresh_token_expires_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
  },
  verification: {
    fields: {
      expiresAt: 'expires_at',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
  },
  advanced: {
    cookiePrefix: 'junext',
    ipAddress: {
      ipAddressHeaders: ['cf-connecting-ip'],
    },
  },
  rateLimit: {
    enabled: true,
    storage: 'database',
    modelName: 'auth_rate_limit',
    fields: {
      lastRequest: 'last_request',
    },
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-in/social': { window: 60, max: 5 },
      '/sign-up/email': { window: 60 * 60, max: 5 },
      '/request-password-reset': { window: 60 * 60, max: 3 },
      '/send-verification-email': { window: 60 * 60, max: 3 },
      '/reset-password': { window: 10 * 60, max: 5 },
    },
  },
} satisfies BetterAuthOptions

function parseBaseUrl(value: string): URL {
  let url: URL

  try {
    url = new URL(value)
  } catch {
    throw new Error('BETTER_AUTH_URL must be an absolute HTTP(S) URL')
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('BETTER_AUTH_URL must use HTTP or HTTPS')
  }

  return url
}

export function generatePlatformSecret(): string {
  const bytes = new Uint8Array(32)
  globalThis.crypto.getRandomValues(bytes)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

export async function platformSecretsEqual(presented: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const presentedBytes = encoder.encode(presented)
  const expectedBytes = encoder.encode(expected)
  const [presentedDigest, expectedDigest] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', presentedBytes),
    globalThis.crypto.subtle.digest('SHA-256', expectedBytes),
  ])

  const actual = new Uint8Array(presentedDigest)
  const target = new Uint8Array(expectedDigest)
  let difference = presentedBytes.length ^ expectedBytes.length
  for (let index = 0; index < actual.length; index += 1) {
    difference |= actual[index]! ^ target[index]!
  }
  return difference === 0
}

function getSocialProviderCredentials(
  provider: 'Google' | 'Facebook',
  clientId: string | undefined,
  clientSecret: string | undefined,
): { clientId: string; clientSecret: string } | undefined {
  const hasClientId = Boolean(clientId?.trim())
  const hasClientSecret = Boolean(clientSecret?.trim())

  if (!hasClientId && !hasClientSecret) return undefined
  if (!hasClientId || !hasClientSecret) {
    throw new Error(
      `BETTER_AUTH_${provider.toUpperCase()}_CLIENT_ID and BETTER_AUTH_${provider.toUpperCase()}_CLIENT_SECRET must be configured together`,
    )
  }

  return { clientId: clientId!, clientSecret: clientSecret! }
}

function scheduleEmail(runtime: PlatformAuthRuntimeDependencies, message: AuthEmailMessage): void {
  const delivery = runtime.emailProvider.send(message).catch(() => {
    // Keep provider errors and bearer URLs out of auth responses and logs.
    console.error(`Auth ${message.kind} email delivery failed`)
  })
  runtime.waitUntil(delivery)
}

export function createPlatformAuthOptions(
  environment: PlatformAuthEnvironment,
  runtime: PlatformAuthRuntimeDependencies,
): BetterAuthOptions {
  if (environment.BETTER_AUTH_SECRET.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters')
  }

  const baseUrl = parseBaseUrl(environment.BETTER_AUTH_URL)
  const google = getSocialProviderCredentials(
    'Google',
    environment.BETTER_AUTH_GOOGLE_CLIENT_ID,
    environment.BETTER_AUTH_GOOGLE_CLIENT_SECRET,
  )
  const facebook = getSocialProviderCredentials(
    'Facebook',
    environment.BETTER_AUTH_FACEBOOK_CLIENT_ID,
    environment.BETTER_AUTH_FACEBOOK_CLIENT_SECRET,
  )
  const socialProviders: NonNullable<BetterAuthOptions['socialProviders']> = {}
  if (google) socialProviders.google = { ...google, requireEmailVerification: true }
  if (facebook) socialProviders.facebook = { ...facebook, requireEmailVerification: true }

  return {
    ...platformAuthSchemaOptions,
    baseURL: baseUrl.origin,
    secret: environment.BETTER_AUTH_SECRET,
    database: environment.DB,
    trustedOrigins: [baseUrl.origin],
    ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
    emailAndPassword: {
      ...platformAuthSchemaOptions.emailAndPassword,
      disableSignUp: environment.BETTER_AUTH_ALLOW_SIGN_UP !== 'true',
      sendResetPassword: async ({ user, url }) => {
        scheduleEmail(runtime, {
          kind: 'password-reset',
          to: user.email,
          userName: user.name,
          url,
        })
      },
    },
    emailVerification: {
      ...platformAuthSchemaOptions.emailVerification,
      sendVerificationEmail: async ({ user, url }) => {
        scheduleEmail(runtime, {
          kind: 'email-verification',
          to: user.email,
          userName: user.name,
          url,
        })
      },
    },
    advanced: {
      ...platformAuthSchemaOptions.advanced,
      useSecureCookies: baseUrl.protocol === 'https:',
      backgroundTasks: { handler: runtime.waitUntil },
    },
  }
}

export function createPlatformAuth(
  environment: PlatformAuthEnvironment,
  runtime: PlatformAuthRuntimeDependencies,
) {
  return betterAuth(createPlatformAuthOptions(environment, runtime))
}

const bootstrapRateWindowMs = 10 * 60 * 1000
const bootstrapRateLimit = 5

export async function consumeInitialAdminBootstrapAttempt(
  database: D1Database,
  now = Date.now(),
): Promise<boolean> {
  const result = await database
    .prepare(
      `INSERT INTO auth_admin_bootstrap_attempt (id, window_start, count)
       VALUES ('initial', ?1, 1)
       ON CONFLICT (id) DO UPDATE SET
         window_start = CASE
           WHEN auth_admin_bootstrap_attempt.window_start <= ?2 THEN excluded.window_start
           ELSE auth_admin_bootstrap_attempt.window_start
         END,
         count = CASE
           WHEN auth_admin_bootstrap_attempt.window_start <= ?2 THEN 1
           ELSE auth_admin_bootstrap_attempt.count + 1
         END
       WHERE auth_admin_bootstrap_attempt.window_start <= ?2
          OR auth_admin_bootstrap_attempt.count < ?3
       RETURNING count`,
    )
    .bind(now, now - bootstrapRateWindowMs, bootstrapRateLimit)
    .first<{ count: number }>()

  return result !== null
}

/** Promotes only the verified session owner and permanently consumes the one-shot row. */
export async function bootstrapInitialAdmin(
  database: D1Database,
  userId: string,
  now = Date.now(),
): Promise<boolean> {
  const results = await database.batch([
    database.prepare(
      `INSERT INTO auth_admin_bootstrap (id, consumed_at)
       SELECT 'initial', NULL
       WHERE NOT EXISTS (SELECT 1 FROM user WHERE role = 'admin')
       ON CONFLICT (id) DO NOTHING`,
    ),
    database
      .prepare(
        `UPDATE user SET role = 'admin'
         WHERE id = ?1
           AND email_verified = 1
           AND EXISTS (
             SELECT 1 FROM auth_admin_bootstrap
             WHERE id = 'initial' AND consumed_at IS NULL
           )
           AND NOT EXISTS (SELECT 1 FROM user WHERE role = 'admin')`,
      )
      .bind(userId),
    database
      .prepare(
        `UPDATE auth_admin_bootstrap SET consumed_at = ?1
         WHERE id = 'initial'
           AND consumed_at IS NULL
           AND EXISTS (SELECT 1 FROM user WHERE id = ?2 AND role = 'admin')`,
      )
      .bind(now, userId),
  ])

  return (results[1]?.meta.changes ?? 0) === 1 && (results[2]?.meta.changes ?? 0) === 1
}

export function permissionsForRole(role: string | null | undefined): readonly string[] {
  return role && role in permissionsByRole ? permissionsByRole[role as PlatformRole] : []
}
