import { getPublishedPageOperation, type GetPublishedPageResponse } from '@junext/contracts'
import { createApiClient } from '@junext/api'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'

export function usePublishedCmsPage(
  slug: MaybeRefOrGetter<string>,
  locale: MaybeRefOrGetter<string> = 'en',
) {
  return useAsyncData(
    computed(() => `cms:published-page:${toValue(locale)}:${toValue(slug)}`),
    async (): Promise<GetPublishedPageResponse> => {
      const currentSlug = toValue(slug)
      const currentLocale = toValue(locale)

      if (import.meta.server) {
        const event = useRequestEvent()
        const binding = event?.context.cloudflare?.env?.DB
        if (!binding) {
          throw createError({ statusCode: 500, statusMessage: 'D1 binding is unavailable' })
        }

        const [{ getPublishedPage }, { createCmsPageRepository, toPublicPage }] = await Promise.all(
          [import('@junext/cms'), import('@junext/engine/server/runtime/cms-services')],
        )
        const page = await getPublishedPage(
          currentSlug,
          currentLocale,
          createCmsPageRepository(binding),
        )

        return { page: page ? toPublicPage(page) : null }
      }

      const client = createApiClient({ baseUrl: window.location.origin })
      return client.request(getPublishedPageOperation, {
        params: { slug: currentSlug },
        query: { locale: currentLocale },
      })
    },
  )
}
