import { createAuthForEvent } from '../../../server/runtime/auth-services'

export default defineEventHandler((event) => createAuthForEvent(event).handler(toWebRequest(event)))
