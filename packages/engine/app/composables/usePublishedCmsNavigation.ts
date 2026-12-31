import {
  getPublishedNavigationOperation,
  type GetPublishedNavigationResponse,
} from '@junext/contracts'
import { createApiClient } from '@junext/api'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

export function usePublishedCmsNavigation(
  key: MaybeRefOrGetter<string>,
  locale: MaybeRefOrGetter<string> = 'en',
) {
  return useAsyncData(
    computed(() => `cms:published-navigation:${toValue(locale)}:${toValue(key)}`),
    async (): Promise<GetPublishedNavigationResponse> => {
      const currentKey = toValue(key)
      const currentLocale = toValue(locale)

      if (import.meta.server) {
        const event = useRequestEvent()
        const binding = event?.context.cloudflare?.env?.DB
        if (!binding) {
          throw createError({ statusCode: 500, statusMessage: 'D1 binding is unavailable' })
        }

        const [{ getPublishedNavigation }, { createCmsNavigationRepository, toPublicNavigation }] =
          await Promise.all([
            import('@junext/cms'),
            import('@junext/engine/server/runtime/cms-services'),
          ])
        const navigation = await getPublishedNavigation(
          currentKey,
          currentLocale,
          createCmsNavigationRepository(binding),
        )

        return { navigation: navigation ? toPublicNavigation(navigation) : null }
      }

      const client = createApiClient({ baseUrl: window.location.origin })
      return client.request(getPublishedNavigationOperation, {
        params: { key: currentKey },
        query: { locale: currentLocale },
      })
    },
  )
}
