/// <reference types="@cloudflare/workers-types" />

import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema.js'

export function createDatabaseClient(binding: D1Database) {
  return drizzle(binding, { schema })
}

export type DatabaseBinding = D1Database
export type DatabaseClient = ReturnType<typeof createDatabaseClient>
