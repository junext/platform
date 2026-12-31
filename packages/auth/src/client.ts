import { createAuthClient } from 'better-auth/vue'

export function createPlatformAuthClient() {
  return createAuthClient({
    basePath: '/api/auth',
    fetchOptions: {
      credentials: 'same-origin',
    },
  })
}
