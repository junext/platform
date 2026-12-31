<script setup lang="ts">
const route = useRoute()
const slug = computed(() => {
  const value = route.params.slug
  return Array.isArray(value) ? value.join('/') : String(value ?? '')
})
const { data, error } = await usePublishedCmsPage(slug, 'en')

if (error.value) {
  throw error.value
}

if (!data.value?.page) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}
</script>

<template>
  <main>
    <PlaygroundNavigation />
    <article>
      <h1>{{ data.page.title }}</h1>
      <p>{{ data.page.content }}</p>
    </article>
  </main>
</template>
