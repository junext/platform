import type { BetterAuthOptions } from 'better-auth'
import { describe, expect, it } from 'vitest'
import {
  bootstrapInitialAdmin,
  consumeInitialAdminBootstrapAttempt,
  createPlatformAuthOptions,
  generatePlatformSecret,
  permissionsForRole,
  platformAuthSchemaOptions,
  platformSecretsEqual,
  type AuthEmailMessage,
  type PlatformAuthEnvironment,
} from '../src'

function makeEnvironment(overrides: Partial<PlatformAuthEnvironment> = {}) {
  return {
    DB: {} as D1Database,
    BETTER_AUTH_SECRET: 'a-platform-auth-secret-with-at-least-32-characters',
    BETTER_AUTH_URL: 'https://auth.example.test',
    ...overrides,
  }
}

describe('platform auth security configuration', () => {
  it('generates high-entropy URL-safe secrets and compares them safely', async () => {
    const first = generatePlatformSecret()
    const second = generatePlatformSecret()

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/u)
    expect(second).not.toBe(first)
    await expect(platformSecretsEqual(first, first)).resolves.toBe(true)
    await expect(platformSecretsEqual(first, `${first.slice(0, -1)}x`)).resolves.toBe(false)
    await expect(platformSecretsEqual('short', first)).resolves.toBe(false)
  })

  it('requires verified email and keeps role assignment outside user input', () => {
    const options = platformAuthSchemaOptions

    expect(options.emailAndPassword.requireEmailVerification).toBe(true)
    expect(options.emailAndPassword.autoSignIn).toBe(false)
    expect(options.emailVerification.sendOnSignUp).toBe(true)
    expect(options.emailVerification.sendOnSignIn).toBe(true)
    expect(options.user.additionalFields.role.input).toBe(false)
    expect(options.user.additionalFields.role.defaultValue).toBe('viewer')
  })

  it('uses persistent database rate limiting with stricter authentication rules', () => {
    const rateLimit = platformAuthSchemaOptions.rateLimit

    expect(rateLimit.enabled).toBe(true)
    expect(rateLimit.storage).toBe('database')
    expect(rateLimit.modelName).toBe('auth_rate_limit')
    expect(rateLimit.customRules['/sign-in/email']).toEqual({ window: 60, max: 5 })
    expect(rateLimit.customRules['/sign-in/social']).toEqual({ window: 60, max: 5 })
    expect(rateLimit.customRules['/request-password-reset']).toEqual({ window: 3600, max: 3 })
    expect(rateLimit.customRules['/send-verification-email']).toEqual({ window: 3600, max: 3 })
  })

  it('disables sign-up unless a consumer enables it explicitly', () => {
    const runtime = { emailProvider: { send: async () => undefined }, waitUntil: () => undefined }
    const defaultOptions = createPlatformAuthOptions(makeEnvironment(), runtime)
    const enabledOptions = createPlatformAuthOptions(
      makeEnvironment({ BETTER_AUTH_ALLOW_SIGN_UP: 'true' }),
      runtime,
    )

    expect(defaultOptions.emailAndPassword?.disableSignUp).toBe(true)
    expect(enabledOptions.emailAndPassword?.disableSignUp).toBe(false)
  })

  it('enables Google and Facebook only when each consumer supplies a complete credential pair', () => {
    const runtime = { emailProvider: { send: async () => undefined }, waitUntil: () => undefined }
    const disabledOptions = createPlatformAuthOptions(makeEnvironment(), runtime)
    const googleOnlyOptions = createPlatformAuthOptions(
      makeEnvironment({
        BETTER_AUTH_GOOGLE_CLIENT_ID: 'google-client-id',
        BETTER_AUTH_GOOGLE_CLIENT_SECRET: 'google-client-secret',
      }),
      runtime,
    )
    const facebookOnlyOptions = createPlatformAuthOptions(
      makeEnvironment({
        BETTER_AUTH_FACEBOOK_CLIENT_ID: 'facebook-client-id',
        BETTER_AUTH_FACEBOOK_CLIENT_SECRET: 'facebook-client-secret',
      }),
      runtime,
    )
    const configuredOptions = createPlatformAuthOptions(
      makeEnvironment({
        BETTER_AUTH_GOOGLE_CLIENT_ID: 'google-client-id',
        BETTER_AUTH_GOOGLE_CLIENT_SECRET: 'google-client-secret',
        BETTER_AUTH_FACEBOOK_CLIENT_ID: 'facebook-client-id',
        BETTER_AUTH_FACEBOOK_CLIENT_SECRET: 'facebook-client-secret',
      }),
      runtime,
    )

    expect(disabledOptions.socialProviders).toBeUndefined()
    expect(googleOnlyOptions.socialProviders).toEqual({
      google: {
        clientId: 'google-client-id',
        clientSecret: 'google-client-secret',
        requireEmailVerification: true,
      },
    })
    expect(facebookOnlyOptions.socialProviders).toEqual({
      facebook: {
        clientId: 'facebook-client-id',
        clientSecret: 'facebook-client-secret',
        requireEmailVerification: true,
      },
    })
    expect(configuredOptions.socialProviders).toEqual({
      google: {
        clientId: 'google-client-id',
        clientSecret: 'google-client-secret',
        requireEmailVerification: true,
      },
      facebook: {
        clientId: 'facebook-client-id',
        clientSecret: 'facebook-client-secret',
        requireEmailVerification: true,
      },
    })
  })

  it('rejects incomplete social provider credentials without exposing their values', () => {
    const runtime = { emailProvider: { send: async () => undefined }, waitUntil: () => undefined }

    expect(() =>
      createPlatformAuthOptions(
        makeEnvironment({ BETTER_AUTH_GOOGLE_CLIENT_ID: 'configured-google-client-id' }),
        runtime,
      ),
    ).toThrow(
      'BETTER_AUTH_GOOGLE_CLIENT_ID and BETTER_AUTH_GOOGLE_CLIENT_SECRET must be configured together',
    )
    expect(() =>
      createPlatformAuthOptions(
        makeEnvironment({
          BETTER_AUTH_FACEBOOK_CLIENT_SECRET: 'configured-facebook-client-secret',
        }),
        runtime,
      ),
    ).toThrow(
      'BETTER_AUTH_FACEBOOK_CLIENT_ID and BETTER_AUTH_FACEBOOK_CLIENT_SECRET must be configured together',
    )
  })

  it('sends verification and reset messages through the injected provider and worker lifetime hook', async () => {
    const sent: AuthEmailMessage[] = []
    const deferred: Promise<unknown>[] = []
    const options = createPlatformAuthOptions(makeEnvironment(), {
      emailProvider: { send: async (message) => void sent.push(message) },
      waitUntil: (promise) => void deferred.push(promise),
    })
    const user = {
      id: 'user-1',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      email: 'person@example.test',
      emailVerified: false,
      name: 'Person',
    }
    const verification = options.emailVerification?.sendVerificationEmail
    const reset = options.emailAndPassword?.sendResetPassword

    expect(verification).toBeDefined()
    expect(reset).toBeDefined()
    await verification?.({
      user,
      url: 'https://example.test/verify?token=verify-token',
      token: 'verify-token',
    })
    await reset?.({
      user,
      url: 'https://example.test/reset?token=reset-token',
      token: 'reset-token',
    })
    await Promise.all(deferred)

    expect(sent.map((message) => message.kind)).toEqual(['email-verification', 'password-reset'])
    expect(sent.map((message) => message.to)).toEqual([
      'person@example.test',
      'person@example.test',
    ])
    expect(deferred).toHaveLength(2)
  })

  it('accepts only known authorization roles', () => {
    expect(permissionsForRole('viewer')).toEqual(['cms:read'])
    expect(permissionsForRole('editor')).toContain('cms:write')
    expect(permissionsForRole('admin')).toContain('cms:delete')
    expect(permissionsForRole('super-admin')).toEqual([])
    expect(permissionsForRole(undefined)).toEqual([])
  })

  it('uses the pinned Better Auth option type without adding standalone runtime versions', () => {
    const options: BetterAuthOptions = platformAuthSchemaOptions
    expect(options.appName).toBe('junext')
  })
})

describe('initial admin bootstrap guards', () => {
  it('uses one D1 batch guarded by verified owner and no existing admin', async () => {
    const prepared: Array<{ sql: string; bindings: unknown[] }> = []
    const database = {
      prepare(sql: string) {
        const statement = {
          sql,
          bindings: [] as unknown[],
          bind(...bindings: unknown[]) {
            this.bindings = bindings
            prepared.push(this)
            return this
          },
        }
        if (!sql.includes('UPDATE user')) prepared.push(statement)
        return statement
      },
      async batch(statements: Array<{ sql: string }>) {
        expect(statements).toHaveLength(3)
        return [
          { success: true, meta: { changes: 1 } },
          { success: true, meta: { changes: 1 } },
          { success: true, meta: { changes: 1 } },
        ]
      },
    } as unknown as D1Database

    await expect(bootstrapInitialAdmin(database, 'verified-user', 1000)).resolves.toBe(true)

    const sql = prepared.map((statement) => statement.sql).join('\n')
    expect(sql).toContain("role = 'admin'")
    expect(sql).toContain('email_verified = 1')
    expect(sql).toContain('consumed_at IS NULL')
    expect(sql).toContain('ON CONFLICT (id) DO NOTHING')
    expect(prepared.some((statement) => statement.bindings.includes('verified-user'))).toBe(true)
  })

  it('enforces a shared five-attempt rolling window in D1', async () => {
    let query = ''
    let bindings: unknown[] = []
    const database = {
      prepare(sql: string) {
        query = sql
        return {
          bind(...values: unknown[]) {
            bindings = values
            return this
          },
          async first() {
            return { count: 5 }
          },
        }
      },
    } as unknown as D1Database

    await expect(consumeInitialAdminBootstrapAttempt(database, 1_000_000)).resolves.toBe(true)
    expect(query).toContain('ON CONFLICT (id) DO UPDATE')
    expect(query).toContain('RETURNING count')
    expect(bindings.at(-1)).toBe(5)
  })

  it('rejects a rate-limited bootstrap attempt when the atomic D1 statement returns no row', async () => {
    const database = {
      prepare() {
        return { bind: () => ({ first: async () => null }) }
      },
    } as unknown as D1Database

    await expect(consumeInitialAdminBootstrapAttempt(database, 1_000_000)).resolves.toBe(false)
  })
})
