import { createPlatformAuthClient } from '@junext/auth/client'

export default defineNuxtRouteMiddleware(async () => {
  const authClient = createPlatformAuthClient()
  const { data: session } = await authClient.useSession(useFetch)

  if (!session.value?.user) {
    return navigateTo('/admin/login')
  }
})
