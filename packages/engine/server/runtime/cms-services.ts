import {
  D1CmsMediaRepository,
  D1CmsNavigationRepository,
  D1CmsPageRepository,
} from '@junext/cms-d1'
import {
  getMediaMetadata,
  getPublishedNavigation,
  getPublishedPage,
  type CmsMediaRepository,
  type CmsNavigationRepository,
  type CmsPageRepository,
  type CmsMedia,
  type CmsNavigation,
  type CmsPage,
} from '@junext/cms'
import type { GetPublishedNavigationResponse, GetPublishedPageResponse } from '@junext/contracts'
import { createDatabaseClient, type DatabaseBinding } from '@junext/database'

export function createCmsPageRepository(databaseBinding: DatabaseBinding): CmsPageRepository {
  return new D1CmsPageRepository(createDatabaseClient(databaseBinding))
}

export function createCmsNavigationRepository(
  databaseBinding: DatabaseBinding,
): CmsNavigationRepository {
  return new D1CmsNavigationRepository(createDatabaseClient(databaseBinding))
}

export function createCmsMediaRepository(databaseBinding: DatabaseBinding): CmsMediaRepository {
  return new D1CmsMediaRepository(createDatabaseClient(databaseBinding))
}

export async function getPublishedPageResponse(
  databaseBinding: DatabaseBinding,
  slug: string,
  locale: string,
): Promise<GetPublishedPageResponse> {
  const page = await getPublishedPage(slug, locale, createCmsPageRepository(databaseBinding))
  return { page: page ? toPublicPage(page) : null }
}

export async function getPublishedNavigationResponse(
  databaseBinding: DatabaseBinding,
  key: string,
  locale: string,
): Promise<GetPublishedNavigationResponse> {
  const navigation = await getPublishedNavigation(
    key,
    locale,
    createCmsNavigationRepository(databaseBinding),
  )
  return { navigation: navigation ? toPublicNavigation(navigation) : null }
}

export function getMediaMetadataForRequest(
  databaseBinding: DatabaseBinding,
  id: string,
): Promise<CmsMedia | undefined> {
  return getMediaMetadata(id, createCmsMediaRepository(databaseBinding))
}

export function toPublicPage(page: CmsPage) {
  return {
    id: page.id,
    slug: page.slug,
    locale: page.locale,
    title: page.title,
    content: page.content,
    publishedAt: page.publishedAt?.toISOString() ?? null,
  }
}

export function toAdminPage(page: CmsPage) {
  return {
    id: page.id,
    slug: page.slug,
    locale: page.locale,
    title: page.title,
    content: page.content,
    status: page.status,
    publishedAt: page.publishedAt?.toISOString() ?? null,
    hasUnpublishedChanges:
      page.status === 'published' &&
      (page.title !== page.publishedTitle || page.content !== page.publishedContent),
    updatedAt: page.updatedAt.toISOString(),
  }
}

export function toPublicNavigation(navigation: CmsNavigation) {
  return {
    id: navigation.id,
    key: navigation.key,
    locale: navigation.locale,
    title: navigation.title,
    items: navigation.items.map((item) => ({
      id: item.id,
      label: item.label,
      href: item.href,
      position: item.position,
    })),
    publishedAt: navigation.publishedAt?.toISOString() ?? null,
  }
}
