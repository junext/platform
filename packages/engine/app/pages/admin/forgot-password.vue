<script setup lang="ts">
import { createPlatformAuthClient } from '@junext/auth/client'

defineOptions({ name: 'AdminForgotPasswordPage' })

const authClient = createPlatformAuthClient()
const email = ref('')
const notice = ref('')
const errorMessage = ref('')
const busy = ref(false)

async function requestReset() {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    const result = await authClient.requestPasswordReset({
      email: email.value,
      redirectTo: new URL('/admin/reset-password', window.location.origin).toString(),
    })
    if (result.error) {
      errorMessage.value = 'Požadavek se nepodařilo zpracovat.'
      return
    }
    notice.value = 'Pokud účet existuje, pošleme odkaz pro změnu hesla.'
  } catch {
    errorMessage.value = 'Požadavek se nepodařilo zpracovat.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="auth-panel">
    <h1>Obnovení hesla</h1>
    <form @submit.prevent="requestReset">
      <label>
        E-mail
        <input v-model="email" autocomplete="username" type="email" required />
      </label>
      <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <button :disabled="busy" type="submit">Poslat odkaz</button>
      <NuxtLink to="/admin/login">Zpět na přihlášení</NuxtLink>
    </form>
  </main>
</template>
