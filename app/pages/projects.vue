<script setup lang="ts">
import { SITE } from '#shared/constants';

const { t } = useI18n();
const seoTitle = computed(() => `${t('projects.title')} — ${SITE.name}`);

usePageSeo(
  '/projects',
  () => seoTitle.value,
  () => t('projects.description'),
);
</script>

<template>
  <div class="neoverse-page">
    <main id="main-content" class="site-main">
      <div class="view-shell"><ProjectSection /></div>
    </main>
  </div>
</template>
