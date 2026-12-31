import type { AuthEmailProvider } from '@junext/auth'

export default defineNitroPlugin((nitroApp) => {
  const localEmailProvider: AuthEmailProvider = {
    async send(message) {
      console.info(`[local auth email] ${message.kind}: ${message.url}`)
    },
  }

  nitroApp.hooks.hook('request', (event) => {
    event.context.junextAuthEmailProvider = localEmailProvider
  })
})
