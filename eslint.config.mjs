import { createConfigForNuxt } from '@nuxt/eslint-config'

export default createConfigForNuxt(
  {
    dirs: {
      src: ['./apps/playground/app'],
    },
  },
  {
    rules: {
      'vue/html-self-closing': ['error', { html: { void: 'any' } }],
    },
  },
)
