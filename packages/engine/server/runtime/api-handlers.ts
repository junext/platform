import {
  type apiOperations,
  createAdminCmsPageOperation,
  deleteAdminCmsPageOperation,
  getPublishedNavigationOperation,
  getPublishedPageOperation,
  healthOperation,
  listAdminCmsPagesOperation,
  publishAdminCmsPageOperation,
  updateAdminCmsPageOperation,
} from '@junext/contracts'
import { ApiOperationError, type ApiHandlerMap } from '@junext/gateway'
import {
  CmsPageAlreadyExistsError,
  CmsPageNotFoundError,
  createDraftPage,
  deleteCmsPage,
  listCmsPages,
  publishPage,
  updateCmsPage,
} from '@junext/cms'
import type { DatabaseBinding } from '@junext/database'
import {
  createCmsPageRepository,
  getPublishedNavigationResponse,
  getPublishedPageResponse,
  toAdminPage,
} from './cms-services'

function requireDatabaseBinding(binding: DatabaseBinding | undefined): DatabaseBinding {
  if (!binding) {
    throw new Error('D1 binding is unavailable in this runtime')
  }
  return binding
}

async function mapCmsError<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (error) {
    if (error instanceof CmsPageNotFoundError) {
      throw new ApiOperationError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page was not found')
    }
    if (error instanceof CmsPageAlreadyExistsError) {
      throw new ApiOperationError(
        409,
        'CMS_PAGE_ALREADY_EXISTS',
        'A page already exists for this locale and slug',
      )
    }
    if (error instanceof Error && error.message === 'Page slug, locale, and title are required') {
      throw new ApiOperationError(400, 'INVALID_CMS_PAGE', error.message)
    }
    throw error
  }
}

export function createPlatformApiHandlers(databaseBinding?: DatabaseBinding) {
  const binding = databaseBinding

  return {
    [healthOperation.operationId]: () => ({ status: 'ok' as const }),
    [getPublishedPageOperation.operationId]: ({ params, query }) =>
      getPublishedPageResponse(requireDatabaseBinding(binding), params.slug, query.locale),
    [getPublishedNavigationOperation.operationId]: ({ params, query }) =>
      getPublishedNavigationResponse(requireDatabaseBinding(binding), params.key, query.locale),
    [listAdminCmsPagesOperation.operationId]: async () => ({
      pages: (await listCmsPages(createCmsPageRepository(requireDatabaseBinding(binding)))).map(
        toAdminPage,
      ),
    }),
    [createAdminCmsPageOperation.operationId]: async ({ body }) => {
      const repository = createCmsPageRepository(requireDatabaseBinding(binding))
      const page = await mapCmsError(() => createDraftPage(body, repository))
      return { page: toAdminPage(page) }
    },
    [updateAdminCmsPageOperation.operationId]: async ({ params, body }) => {
      const repository = createCmsPageRepository(requireDatabaseBinding(binding))
      const page = await mapCmsError(() => updateCmsPage({ ...body, id: params.id }, repository))
      return { page: toAdminPage(page) }
    },
    [deleteAdminCmsPageOperation.operationId]: async ({ params }) => {
      const deleted = await deleteCmsPage(
        params.id,
        createCmsPageRepository(requireDatabaseBinding(binding)),
      )
      if (!deleted) {
        throw new ApiOperationError(404, 'CMS_PAGE_NOT_FOUND', 'CMS page was not found')
      }
      return { deleted: true as const }
    },
    [publishAdminCmsPageOperation.operationId]: async ({ params }) => {
      const repository = createCmsPageRepository(requireDatabaseBinding(binding))
      const page = await mapCmsError(() => publishPage(params.id, repository))
      return { page: toAdminPage(page) }
    },
  } satisfies ApiHandlerMap<typeof apiOperations>
}
