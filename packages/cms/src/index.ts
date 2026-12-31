export type CmsPageStatus = 'draft' | 'published'

export interface CmsPage {
  readonly id: string
  readonly slug: string
  readonly locale: string
  readonly title: string
  readonly content: string
  readonly publishedTitle: string | null
  readonly publishedContent: string | null
  readonly status: CmsPageStatus
  readonly createdAt: Date
  readonly updatedAt: Date
  readonly publishedAt: Date | null
}

export interface CreateDraftPageInput {
  readonly slug: string
  readonly locale: string
  readonly title: string
  readonly content: string
}

export interface UpdatePageInput {
  readonly id: string
  readonly slug: string
  readonly locale: string
  readonly title: string
  readonly content: string
}

export interface CmsPageRepository {
  findById(id: string): Promise<CmsPage | undefined>
  list(): Promise<readonly CmsPage[]>
  findBySlugAndLocale(slug: string, locale: string): Promise<CmsPage | undefined>
  findPublishedBySlugAndLocale(slug: string, locale: string): Promise<CmsPage | undefined>
  save(page: CmsPage): Promise<void>
  delete(id: string): Promise<boolean>
}

export class CmsPageAlreadyExistsError extends Error {
  constructor(slug: string, locale: string) {
    super(`A page already exists for ${locale}/${slug}`)
    this.name = 'CmsPageAlreadyExistsError'
  }
}

export class CmsPageNotFoundError extends Error {
  constructor(id: string) {
    super(`Page ${id} was not found`)
    this.name = 'CmsPageNotFoundError'
  }
}

export async function createDraftPage(
  input: CreateDraftPageInput,
  repository: CmsPageRepository,
): Promise<CmsPage> {
  const slug = input.slug.trim()
  const locale = input.locale.trim()
  const title = input.title.trim()

  if (!slug || !locale || !title) {
    throw new Error('Page slug, locale, and title are required')
  }

  if (await repository.findBySlugAndLocale(slug, locale)) {
    throw new CmsPageAlreadyExistsError(slug, locale)
  }

  const now = new Date()
  const page: CmsPage = {
    id: globalThis.crypto.randomUUID(),
    slug,
    locale,
    title,
    content: input.content,
    publishedTitle: null,
    publishedContent: null,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
  }

  await repository.save(page)
  return page
}

export async function publishPage(
  id: string,
  repository: CmsPageRepository,
  now = new Date(),
): Promise<CmsPage> {
  const page = await repository.findById(id)
  if (!page) {
    throw new CmsPageNotFoundError(id)
  }

  const publishedPage: CmsPage = {
    ...page,
    status: 'published',
    publishedTitle: page.title,
    publishedContent: page.content,
    updatedAt: now,
    publishedAt: now,
  }

  await repository.save(publishedPage)
  return publishedPage
}

export function getPageBySlug(
  slug: string,
  locale: string,
  repository: CmsPageRepository,
): Promise<CmsPage | undefined> {
  return repository.findBySlugAndLocale(slug, locale)
}

export function listCmsPages(repository: CmsPageRepository): Promise<readonly CmsPage[]> {
  return repository.list()
}

export async function updateCmsPage(
  input: UpdatePageInput,
  repository: CmsPageRepository,
  now = new Date(),
): Promise<CmsPage> {
  const page = await repository.findById(input.id)
  if (!page) {
    throw new CmsPageNotFoundError(input.id)
  }

  const slug = input.slug.trim()
  const locale = input.locale.trim()
  const title = input.title.trim()
  if (!slug || !locale || !title) {
    throw new Error('Page slug, locale, and title are required')
  }

  const existing = await repository.findBySlugAndLocale(slug, locale)
  if (existing && existing.id !== page.id) {
    throw new CmsPageAlreadyExistsError(slug, locale)
  }

  const updatedPage: CmsPage = {
    ...page,
    slug,
    locale,
    title,
    content: input.content,
    updatedAt: now,
  }
  await repository.save(updatedPage)
  return updatedPage
}

export async function deleteCmsPage(id: string, repository: CmsPageRepository): Promise<boolean> {
  return repository.delete(id)
}

export function getPublishedPage(
  slug: string,
  locale: string,
  repository: CmsPageRepository,
): Promise<CmsPage | undefined> {
  return repository.findPublishedBySlugAndLocale(slug, locale).then((page) => {
    if (!page || page.publishedTitle === null || page.publishedContent === null) {
      return undefined
    }

    return {
      ...page,
      title: page.publishedTitle,
      content: page.publishedContent,
    }
  })
}

export type CmsNavigationStatus = 'draft' | 'published'

export interface CmsNavigationItem {
  readonly id: string
  readonly label: string
  readonly href: string
  readonly position: number
}

export interface CmsNavigation {
  readonly id: string
  readonly key: string
  readonly locale: string
  readonly title: string
  readonly status: CmsNavigationStatus
  readonly publishedAt: Date | null
  readonly items: readonly CmsNavigationItem[]
}

export interface CmsNavigationRepository {
  findPublishedByKeyAndLocale(key: string, locale: string): Promise<CmsNavigation | undefined>
}

export class CmsNavigationInvalidHrefError extends Error {
  constructor(navigationKey: string) {
    super(`Navigation ${navigationKey} contains an unsupported link target`)
    this.name = 'CmsNavigationInvalidHrefError'
  }
}

function isSafeNavigationHref(href: string): boolean {
  if (href.startsWith('#')) {
    return true
  }

  if (href.startsWith('/') && !href.startsWith('//')) {
    return true
  }

  try {
    const url = new URL(href)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export async function getPublishedNavigation(
  key: string,
  locale: string,
  repository: CmsNavigationRepository,
): Promise<CmsNavigation | undefined> {
  const navigation = await repository.findPublishedByKeyAndLocale(key, locale)
  if (navigation?.items.some((item) => !isSafeNavigationHref(item.href))) {
    throw new CmsNavigationInvalidHrefError(key)
  }
  return navigation
}

export interface CmsMedia {
  readonly id: string
  readonly storageKey: string
  readonly fileName: string
  readonly contentType: string
  readonly byteSize: number
  readonly altText: string | null
  readonly createdAt: Date
}

export interface CmsMediaRepository {
  findById(id: string): Promise<CmsMedia | undefined>
}

export function getMediaMetadata(
  id: string,
  repository: CmsMediaRepository,
): Promise<CmsMedia | undefined> {
  return repository.findById(id)
}
