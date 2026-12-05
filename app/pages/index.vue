<script setup lang="ts">
const { t } = useI18n();

const seoTitle = computed(() => t('site.title'));

usePageSeo(
  '/',
  () => seoTitle.value,
  () => t('site.description'),
);
</script>

<template>
  <div class="neoverse-page">
    <main id="main-content" class="site-main">
      <div class="view-shell">
        <HomeSection />
      </div>
    </main>
  </div>
</template>
