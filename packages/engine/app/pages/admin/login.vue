<script setup lang="ts">
import { createPlatformAuthClient } from '@junext/auth/client'

defineOptions({ name: 'AdminLoginPage' })

const authClient = createPlatformAuthClient()
const route = useRoute()
const email = ref('')
const password = ref('')
const errorMessage = ref('')
const notice = ref('')
const busy = ref(false)

function safeRedirectPath(): string {
  const value = route.query.redirect
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return '/admin'
  }
  return value
}

async function signIn() {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    const result = await authClient.signIn.email({
      email: email.value,
      password: password.value,
      callbackURL: safeRedirectPath(),
    })
    if (result.error) {
      errorMessage.value =
        result.error.status === 403
          ? 'Před přihlášením ověřte e-mailovou adresu.'
          : (result.error.message ?? 'Přihlášení se nezdařilo.')
      return
    }
    await navigateTo(safeRedirectPath())
  } catch {
    errorMessage.value = 'Přihlášení se nezdařilo.'
  } finally {
    busy.value = false
  }
}

async function signUp() {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    const result = await authClient.signUp.email({
      name: email.value.split('@')[0] ?? 'Editor',
      email: email.value,
      password: password.value,
    })
    if (result.error) {
      errorMessage.value = result.error.message ?? 'Vytvoření účtu se nezdařilo.'
      return
    }
    notice.value = 'Pokud lze účet vytvořit, pošleme odkaz pro ověření e-mailu.'
  } catch {
    errorMessage.value = 'Vytvoření účtu se nezdařilo.'
  } finally {
    busy.value = false
  }
}

async function resendVerification() {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    const result = await authClient.sendVerificationEmail({
      email: email.value,
      callbackURL: '/admin/login?verified=1',
    })
    if (result.error) {
      errorMessage.value = 'Odeslání ověřovacího e-mailu se nezdařilo.'
      return
    }
    notice.value = 'Pokud účet existuje a není ověřený, pošleme nový ověřovací odkaz.'
  } catch {
    errorMessage.value = 'Odeslání ověřovacího e-mailu se nezdařilo.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="auth-panel">
    <p class="auth-panel__eyebrow">Administrace</p>
    <h1>Přihlášení do správy</h1>
    <p class="auth-panel__intro">
      Přihlaste se k úpravám obsahu, nebo vytvořte účet, pokud je registrace povolená.
    </p>
    <form @submit.prevent="signIn">
      <label>
        E-mail
        <input v-model="email" autocomplete="username" type="email" required />
      </label>
      <label>
        Heslo
        <input
          v-model="password"
          autocomplete="current-password"
          type="password"
          minlength="12"
          required
        />
      </label>
      <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
      <p v-if="notice" role="status">{{ notice }}</p>
      <button :disabled="busy" type="submit">Přihlásit se</button>
      <button :disabled="busy" type="button" @click="signUp">
        Vytvořit účet (pokud je registrace povolena)
      </button>
      <button :disabled="busy" type="button" @click="resendVerification">
        Znovu poslat ověřovací e-mail
      </button>
      <NuxtLink to="/admin/forgot-password">Zapomenuté heslo</NuxtLink>
    </form>
  </main>
</template>
