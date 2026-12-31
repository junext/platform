<script setup lang="ts">
import {
  createAdminCmsPageOperation,
  deleteAdminCmsPageOperation,
  listAdminCmsPagesOperation,
  publishAdminCmsPageOperation,
  updateAdminCmsPageOperation,
  type AdminCmsPage,
} from '@junext/contracts'
import { ApiClientError, createApiClient } from '@junext/api'
import { createPlatformAuthClient } from '@junext/auth/client'

defineOptions({ name: 'AdminCmsPage' })

definePageMeta({ middleware: 'cms-admin' })

const authClient = createPlatformAuthClient()
const pages = ref<AdminCmsPage[]>([])
const selectedId = ref<string>()
const form = reactive({ slug: '', locale: 'cs', title: '', content: '' })
const errorMessage = ref('')
const notice = ref('')
const busy = ref(false)

function apiClient() {
  return createApiClient({ baseUrl: window.location.origin, credentials: 'same-origin' })
}

function showError(error: unknown) {
  errorMessage.value =
    error instanceof ApiClientError
      ? `${error.message} (${error.status})`
      : 'Požadavek se nezdařil.'
}

async function refreshPages() {
  errorMessage.value = ''
  try {
    const result = await apiClient().request(listAdminCmsPagesOperation)
    pages.value = result.pages
  } catch (error) {
    showError(error)
  }
}

function editPage(page: AdminCmsPage) {
  selectedId.value = page.id
  form.slug = page.slug
  form.locale = page.locale
  form.title = page.title
  form.content = page.content
  notice.value = ''
}

function clearForm() {
  selectedId.value = undefined
  form.slug = ''
  form.locale = 'cs'
  form.title = ''
  form.content = ''
}

async function savePage() {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  const body = { ...form }
  try {
    if (selectedId.value) {
      await apiClient().request(updateAdminCmsPageOperation, {
        params: { id: selectedId.value },
        body,
      })
      notice.value = 'Draft uložen. Veřejná verze se nezměnila.'
    } else {
      const { page } = await apiClient().request(createAdminCmsPageOperation, { body })
      selectedId.value = page.id
      notice.value = 'Draft vytvořen.'
    }
    await refreshPages()
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
  }
}

async function publishPage(page: AdminCmsPage) {
  busy.value = true
  errorMessage.value = ''
  notice.value = ''
  try {
    await apiClient().request(publishAdminCmsPageOperation, { params: { id: page.id } })
    notice.value = `Stránka /${page.slug} byla publikována.`
    await refreshPages()
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
  }
}

async function removePage(page: AdminCmsPage) {
  if (!window.confirm(`Smazat stránku /${page.slug}?`)) {
    return
  }
  busy.value = true
  errorMessage.value = ''
  try {
    await apiClient().request(deleteAdminCmsPageOperation, { params: { id: page.id } })
    if (selectedId.value === page.id) clearForm()
    await refreshPages()
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
  }
}

async function signOut() {
  await authClient.signOut()
  await navigateTo('/admin/login')
}

onMounted(refreshPages)
</script>

<template>
  <main class="admin-panel">
    <header>
      <h1>Správa CMS</h1>
      <button type="button" @click="signOut">Odhlásit</button>
    </header>

    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>

    <section aria-labelledby="page-form-heading">
      <h2 id="page-form-heading">{{ selectedId ? 'Upravit stránku' : 'Nová stránka' }}</h2>
      <form @submit.prevent="savePage">
        <label>
          Slug
          <input v-model="form.slug" required />
        </label>
        <label>
          Jazyk
          <input v-model="form.locale" maxlength="16" required />
        </label>
        <label>
          Titulek
          <input v-model="form.title" maxlength="240" required />
        </label>
        <label>
          Obsah
          <textarea v-model="form.content" rows="8" maxlength="200000" />
        </label>
        <div class="actions">
          <button :disabled="busy" type="submit">Uložit draft</button>
          <button v-if="selectedId" :disabled="busy" type="button" @click="clearForm">
            Nová stránka
          </button>
        </div>
      </form>
    </section>

    <section aria-labelledby="page-list-heading">
      <h2 id="page-list-heading">Stránky</h2>
      <ul>
        <li v-for="page in pages" :key="page.id">
          <div>
            <strong>{{ page.title }}</strong>
            <div class="admin-page-meta">
              <span class="admin-page-meta__slug">/{{ page.slug }}</span>
              <span>{{ page.locale }}</span>
              <span
                class="admin-status"
                :class="
                  page.status === 'published' ? 'admin-status--published' : 'admin-status--draft'
                "
              >
                {{ page.status === 'published' ? 'Publikováno' : 'Draft' }}
              </span>
              <span v-if="page.hasUnpublishedChanges" class="admin-status admin-status--pending">
                Čeká na publikaci
              </span>
            </div>
          </div>
          <div class="actions">
            <button type="button" @click="editPage(page)">Upravit</button>
            <button :disabled="busy" type="button" @click="publishPage(page)">Publikovat</button>
            <button :disabled="busy" type="button" @click="removePage(page)">Smazat</button>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.admin-panel {
  --admin-ink: #14353b;
  --admin-muted: #627473;
  --admin-border: #dce5df;
  --admin-paper: #fffefa;
  box-sizing: border-box;
  width: min(calc(100% - 2rem), 76rem);
  margin: clamp(2rem, 5vw, 4rem) auto;
  color: var(--admin-ink);
}

.admin-panel > header,
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

.admin-panel > header {
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 1.8rem;
}

.admin-panel > header h1 {
  margin: 0;
  color: var(--admin-ink);
  font-size: clamp(2rem, 4vw, 3rem);
  font-weight: 650;
  letter-spacing: -0.06em;
  line-height: 1.08;
}

.admin-panel > header button,
.admin-panel .actions button {
  display: inline-flex;
  min-height: 2.7rem;
  align-items: center;
  justify-content: center;
  padding: 0.6rem 0.85rem;
  border: 1px solid #cbd8d1;
  border-radius: 0.65rem;
  background: #f4f6f1;
  color: #24464b;
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 680;
  line-height: 1.2;
  text-align: center;
  transition:
    background-color 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.admin-panel > header button:hover,
.admin-panel .actions button:hover:not(:disabled) {
  border-color: #9db5a5;
  background: #eaf0e7;
}

.admin-panel .actions button:disabled {
  cursor: wait;
  opacity: 0.55;
}

.admin-panel > header button:focus-visible,
.admin-panel .actions button:focus-visible,
.admin-panel input:focus-visible,
.admin-panel textarea:focus-visible {
  outline: 3px solid rgb(93 141 98 / 28%);
  outline-offset: 2px;
}

.admin-panel > p {
  margin: 0 0 1rem;
  padding: 0.8rem 1rem;
  border: 1px solid transparent;
  border-radius: 0.75rem;
  font-size: 0.88rem;
  line-height: 1.5;
}

.admin-panel > p[role='alert'] {
  border-color: #efc6bd;
  background: #fff1ed;
  color: #87392c;
}

.admin-panel > p[role='status'] {
  border-color: #cbdcaa;
  background: #f1f7e5;
  color: #355a36;
}

.admin-panel > section {
  min-width: 0;
  margin-top: 1.2rem;
  padding: clamp(1.1rem, 2.4vw, 1.65rem);
  border: 1px solid var(--admin-border);
  border-radius: 1.2rem;
  background: var(--admin-paper);
  box-shadow: 0 1rem 3rem rgb(20 53 59 / 6%);
}

.admin-panel > section h2 {
  margin: 0 0 1.2rem;
  color: var(--admin-ink);
  font-size: 1.35rem;
  font-weight: 650;
  letter-spacing: -0.035em;
}

form,
label {
  display: grid;
  gap: 0.55rem;
}

form {
  max-width: none;
  gap: 1rem;
}

label {
  color: #24464b;
  font-size: 0.86rem;
  font-weight: 650;
}

input,
textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 2.9rem;
  padding: 0.65rem 0.8rem;
  border: 1px solid #cbd8d1;
  border-radius: 0.65rem;
  background: #fff;
  color: var(--admin-ink);
  font: inherit;
  font-size: 0.92rem;
  transition:
    border-color 150ms ease,
    box-shadow 150ms ease;
}

input:hover,
textarea:hover {
  border-color: #8ca99a;
}

textarea {
  min-height: 19rem;
  padding: 0.8rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.8rem;
  line-height: 1.55;
  resize: vertical;
  tab-size: 2;
}

.admin-panel > section:first-of-type .actions button[type='submit'] {
  min-height: 2.9rem;
  padding-inline: 1rem;
  border-color: var(--admin-ink);
  background: var(--admin-ink);
  color: #fff;
}

.admin-panel > section:first-of-type .actions button[type='submit']:hover:not(:disabled) {
  border-color: #28575c;
  background: #28575c;
}

.admin-panel > section:last-of-type .actions button:nth-child(2) {
  border-color: #bfd4a4;
  background: #edf5e1;
  color: #355a36;
}

.admin-panel > section:last-of-type .actions button:nth-child(2):hover:not(:disabled) {
  border-color: #a9c48a;
  background: #e1edcf;
}

.admin-panel > section:last-of-type .actions button:nth-child(3) {
  border-color: #e8c9c1;
  background: #fff5f1;
  color: #8b3c30;
}

.admin-panel > section:last-of-type .actions button:nth-child(3):hover:not(:disabled) {
  border-color: #d9a99d;
  background: #fbe9e3;
}

.admin-panel ul {
  display: grid;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
  padding: 1rem 0;
  border-top: 1px solid #e8ede8;
}

.admin-panel li:first-child {
  border-top: 0;
  padding-top: 0;
}

.admin-panel li strong {
  display: inline-block;
  margin-right: 0.4rem;
  overflow-wrap: anywhere;
  color: var(--admin-ink);
  font-size: 0.95rem;
  line-height: 1.4;
}

.admin-page-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.55rem;
  margin-top: 0.35rem;
  color: var(--admin-muted);
  font-size: 0.76rem;
  line-height: 1.5;
}

.admin-page-meta__slug {
  overflow-wrap: anywhere;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.admin-status {
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.4;
}

.admin-status--published {
  background: #edf5e1;
  color: #355a36;
}

.admin-status--draft {
  background: #f1f0eb;
  color: #65655b;
}

.admin-status--pending {
  background: #fff1d9;
  color: #795116;
}

@media (max-width: 64rem) {
  li {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 38rem) {
  .admin-panel {
    width: min(calc(100% - 1rem), 76rem);
    margin-block: 1rem 2rem;
  }

  .admin-panel > header {
    align-items: flex-start;
  }

  .admin-panel > header button {
    width: 100%;
  }

  .admin-panel > section {
    padding: 1rem;
  }

  textarea {
    min-height: 16rem;
  }

  li .actions button {
    flex: 1 1 calc(50% - 0.6rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .admin-panel button,
  .admin-panel input,
  .admin-panel textarea {
    transition: none;
  }
}
</style>
