import { sql } from 'drizzle-orm'
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const pages = sqliteTable(
  'pages',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    publishedTitle: text('published_title'),
    publishedContent: text('published_content'),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('draft'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('pages_slug_locale_unique').on(table.slug, table.locale),
    check('pages_status_check', sql`${table.status} in ('draft', 'published')`),
  ],
)

export {
  account,
  authAdminBootstrap,
  authAdminBootstrapAttempt,
  authRateLimit,
  session,
  user,
  verification,
} from './auth-schema.js'

export const navigations = sqliteTable(
  'navigations',
  {
    id: text('id').primaryKey(),
    key: text('key').notNull(),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('draft'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    uniqueIndex('navigations_key_locale_unique').on(table.key, table.locale),
    check('navigations_status_check', sql`${table.status} in ('draft', 'published')`),
  ],
)

export const navigationItems = sqliteTable(
  'navigation_items',
  {
    id: text('id').primaryKey(),
    navigationId: text('navigation_id')
      .notNull()
      .references(() => navigations.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    href: text('href').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    index('navigation_items_navigation_position_index').on(table.navigationId, table.position),
    check('navigation_items_position_check', sql`${table.position} >= 0`),
  ],
)

export const media = sqliteTable(
  'media',
  {
    id: text('id').primaryKey(),
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    altText: text('alt_text'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('media_storage_key_unique').on(table.storageKey),
    check('media_byte_size_check', sql`${table.byteSize} >= 0`),
  ],
)

export type PageRow = typeof pages.$inferSelect
export type NewPageRow = typeof pages.$inferInsert
