<script setup lang="ts">
import { SITE } from '#shared/constants';

const { t } = useI18n();
const seoTitle = computed(() => `${t('focus.title')} — ${SITE.name}`);

usePageSeo(
  '/focus',
  () => seoTitle.value,
  () => t('focus.description'),
);
</script>

<template>
  <div class="neoverse-page">
    <main id="main-content" class="site-main">
      <div class="view-shell"><FocusSection /></div>
    </main>
  </div>
</template>
