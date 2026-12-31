import { betterAuth } from 'better-auth'
import { platformAuthSchemaOptions } from './src/index'

export const auth = betterAuth({
  ...platformAuthSchemaOptions,
  baseURL: 'http://localhost:8787',
  trustedOrigins: ['http://localhost:8787'],
})
