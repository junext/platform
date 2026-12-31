<script setup lang="ts">
const { data, error } = await usePublishedCmsNavigation('main', 'en')

if (error.value) {
  throw error.value
}
</script>

<template>
  <nav v-if="data?.navigation" aria-label="Main navigation">
    <NuxtLink v-for="item in data.navigation.items" :key="item.id" :to="item.href">
      {{ item.label }}
    </NuxtLink>
  </nav>
</template>
