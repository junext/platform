# @junext/auth

Sdílené Auth a session mechanismy Junext Platform postavené na Better Auth. Obsahuje role a oprávnění, provider-neutral e-mailový port, password reset, e-mail verification, rate limiting a one-shot Initial Admin Bootstrap.

Konkrétní databázový binding, e-mailový provider, secrets a onboarding správcovského účtu vlastní konzumentská aplikace. Balíček neobsahuje vlastní HTTP server.

## Social sign-on

Google and Facebook OAuth are enabled independently when the consuming application supplies both runtime bindings for a provider:

- `BETTER_AUTH_GOOGLE_CLIENT_ID` and `BETTER_AUTH_GOOGLE_CLIENT_SECRET`
- `BETTER_AUTH_FACEBOOK_CLIENT_ID` and `BETTER_AUTH_FACEBOOK_CLIENT_SECRET`

An incomplete pair fails auth configuration. Client IDs and secrets belong to the consuming application and must be configured as that application's provider credentials. Keep each client secret in the application's secret storage; never expose it to the browser. Register callback URLs at `${BETTER_AUTH_URL}/api/auth/callback/google` and `${BETTER_AUTH_URL}/api/auth/callback/facebook` for providers the application enables.

The shared auth client exposes Better Auth's social sign-in method:

```ts
import { createPlatformAuthClient } from '@junext/auth/client'

const authClient = createPlatformAuthClient()
await authClient.signIn.social({ provider: 'google' })
await authClient.signIn.social({ provider: 'facebook' })
```

The package does not create provider applications or hold credentials. Both providers must return an email verified by the provider or by the platform email-verification flow before Better Auth creates a session. Facebook may omit email for some accounts; the platform requires an email and does not synthesize one for a user.
