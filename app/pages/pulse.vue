<script setup lang="ts">
import { createEmptyPulse, SITE } from '#shared/constants';

const { t } = useI18n();
const { data: snapshot, status: snapshotStatus } = useFetch('/api/github/pulse/snapshot', {
  key: 'neoverse-pulse-snapshot',
  // SSR still includes the snapshot; client navigation never waits for it.
  lazy: true,
  default: createEmptyPulse,
});
const { data: pulse, status, error, refresh } = useGithubPulse();
const clientActive = ref(import.meta.client && !useNuxtApp().isHydrating);
onMounted(() => {
  clientActive.value = true;
});
const pulseData = computed(() =>
  pulse.value?.source === 'github' ? pulse.value : (snapshot.value ?? createEmptyPulse()),
);
const pulseDisplayLoading = computed(
  () =>
    clientActive.value &&
    pulseData.value.source !== 'github' &&
    (status.value === 'idle' || status.value === 'pending' || snapshotStatus.value === 'pending'),
);
const seoTitle = computed(() => `${t('pulse.title')} — ${SITE.name}`);

usePageSeo(
  '/pulse',
  () => seoTitle.value,
  () => t('pulse.description'),
);
</script>

<template>
  <div class="neoverse-page">
    <main id="main-content" class="site-main">
      <div class="view-shell">
        <PulseSection :pulse="pulseData" :loading="pulseDisplayLoading" :error="Boolean(error)" @retry="refresh" />
      </div>
    </main>
  </div>
</template>
