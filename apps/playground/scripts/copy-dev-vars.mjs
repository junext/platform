import { copyFile } from 'node:fs/promises'

try {
  await copyFile(
    new URL('../.dev.vars', import.meta.url),
    new URL('../.output/server/.dev.vars', import.meta.url),
  )
} catch (error) {
  if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
    throw new Error(
      'Create apps/playground/.dev.vars from .dev.vars.example before Worker preview',
      {
        cause: error,
      },
    )
  }
  throw error
}
