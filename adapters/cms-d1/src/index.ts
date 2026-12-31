import { and, asc, desc, eq } from 'drizzle-orm'
import type {
  CmsMedia,
  CmsMediaRepository,
  CmsNavigation,
  CmsNavigationRepository,
  CmsPage,
  CmsPageRepository,
} from '@junext/cms'
import { media, navigationItems, navigations, pages, type DatabaseClient } from '@junext/database'

export class D1CmsPageRepository implements CmsPageRepository {
  constructor(private readonly database: DatabaseClient) {}

  async findById(id: string): Promise<CmsPage | undefined> {
    return this.database.select().from(pages).where(eq(pages.id, id)).get()
  }

  async list(): Promise<readonly CmsPage[]> {
    return this.database.select().from(pages).orderBy(desc(pages.updatedAt), asc(pages.id)).all()
  }

  async findBySlugAndLocale(slug: string, locale: string): Promise<CmsPage | undefined> {
    const page = await this.database
      .select()
      .from(pages)
      .where(and(eq(pages.slug, slug), eq(pages.locale, locale)))
      .get()

    return page
  }

  async findPublishedBySlugAndLocale(slug: string, locale: string): Promise<CmsPage | undefined> {
    return this.database
      .select()
      .from(pages)
      .where(and(eq(pages.slug, slug), eq(pages.locale, locale), eq(pages.status, 'published')))
      .get()
  }

  async save(page: CmsPage): Promise<void> {
    await this.database
      .insert(pages)
      .values(page)
      .onConflictDoUpdate({
        target: pages.id,
        set: {
          slug: page.slug,
          locale: page.locale,
          title: page.title,
          content: page.content,
          publishedTitle: page.publishedTitle,
          publishedContent: page.publishedContent,
          status: page.status,
          updatedAt: page.updatedAt,
          publishedAt: page.publishedAt,
        },
      })
      .run()
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.database.delete(pages).where(eq(pages.id, id)).run()
    return result.meta.changes > 0
  }
}

export class D1CmsNavigationRepository implements CmsNavigationRepository {
  constructor(private readonly database: DatabaseClient) {}

  async findPublishedByKeyAndLocale(
    key: string,
    locale: string,
  ): Promise<CmsNavigation | undefined> {
    const navigation = await this.database
      .select()
      .from(navigations)
      .where(
        and(
          eq(navigations.key, key),
          eq(navigations.locale, locale),
          eq(navigations.status, 'published'),
        ),
      )
      .get()

    if (!navigation) {
      return undefined
    }

    const items = await this.database
      .select()
      .from(navigationItems)
      .where(eq(navigationItems.navigationId, navigation.id))
      .orderBy(asc(navigationItems.position), asc(navigationItems.id))
      .all()

    return { ...navigation, items }
  }
}

export class D1CmsMediaRepository implements CmsMediaRepository {
  constructor(private readonly database: DatabaseClient) {}

  async findById(id: string): Promise<CmsMedia | undefined> {
    return this.database.select().from(media).where(eq(media.id, id)).get()
  }
}
