<script setup lang="ts">
import { createPlatformAuthClient } from '@junext/auth/client'

defineOptions({ name: 'AdminResetPasswordPage' })

const authClient = createPlatformAuthClient()
const route = useRoute()
const password = ref('')
const confirmPassword = ref('')
const notice = ref('')
const errorMessage = ref('')
const busy = ref(false)
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))

async function resetPassword() {
  errorMessage.value = ''
  notice.value = ''
  if (!token.value) {
    errorMessage.value = 'Odkaz pro změnu hesla není platný.'
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Zadaná hesla se neshodují.'
    return
  }

  busy.value = true
  try {
    const result = await authClient.resetPassword({
      newPassword: password.value,
      token: token.value,
    })
    if (result.error) {
      errorMessage.value = 'Odkaz vypršel nebo už byl použit.'
      return
    }
    notice.value = 'Heslo bylo změněno. Nyní se můžete přihlásit.'
  } catch {
    errorMessage.value = 'Heslo se nepodařilo změnit.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="auth-panel">
    <h1>Nastavit nové heslo</h1>
    <form @submit.prevent="resetPassword">
      <label>
        Nové heslo
        <input
          v-model="password"
          autocomplete="new-password"
          type="password"
          minlength="12"
          required
        />
      </label>
      <label>
        Potvrdit heslo
        <input
          v-model="confirmPassword"
          autocomplete="new-password"
          type="password"
          minlength="12"
          required
        />
      </label>
      <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <button :disabled="busy || !token" type="submit">Změnit heslo</button>
      <NuxtLink to="/admin/login">Zpět na přihlášení</NuxtLink>
    </form>
  </main>
</template>
