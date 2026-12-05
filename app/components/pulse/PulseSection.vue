<script setup lang="ts">
import { captureLayoutHandoff, prefersReducedMotion } from '@neoverse-ui/motion';
import { UiAction, UiBadge, UiEmptyState } from '@neoverse-ui/vue';
import { SITE } from '#shared/constants';
import type { GithubPulse } from '#shared/types/github';
import { cancelLayoutHandoff, playLayoutHandoff } from '~/utils/layoutHandoff';
import IconLucideCloudOff from '~icons/lucide/cloud-off';

const props = defineProps<{ pulse: GithubPulse; loading: boolean; error?: boolean; skeleton?: boolean }>();
defineEmits<{ retry: [] }>();
const appLink = resolveComponent('NuxtLink');
const { t, locale } = useI18n();
const localePath = useLocalePath();
const panel = useTemplateRef<HTMLElement>('panel');

// The request can settle after the app shell has already handed off to Pulse.
// Reconcile this swap once instead of retargeting on every descendant mutation.
watch(
  () => props.loading,
  async (loading) => {
    const root = panel.value;
    if (!root || root.closest('[inert]') || document.hidden || prefersReducedMotion()) return;

    const previous = captureLayoutHandoff(root);
    await nextTick();
    if (panel.value === root && props.loading === loading) playLayoutHandoff(root, previous);
  },
);
onBeforeUnmount(() => cancelLayoutHandoff(panel.value));

const updatedLabel = computed(() => {
  if (!props.pulse.updatedAt) return t('pulse.notUpdated');
  return t('pulse.updated', {
    date: new Intl.DateTimeFormat(locale.value, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(props.pulse.updatedAt)),
  });
});
</script>

<template>
  <section ref="panel"  :id="skeleton ? undefined : 'pulse'" class="dashboard-panel pulse-panel" :aria-labelledby="skeleton ? undefined : 'pulse-title'" :aria-hidden="skeleton || undefined" :aria-busy="loading">
    <header class="panel-header" data-neoverse-layout-handoff="pulse-heading">
      <component :is="skeleton ? 'div' : 'h1'" :id="skeleton ? undefined : 'pulse-title'" class="panel-title">{{ t('pulse.title') }}</component>
      <div class="panel-header__side pulse-panel__source">
        <UiBadge
          v-if="!loading || pulse.source === 'github'"
          :variant="pulse.source === 'github' ? 'success' : 'neutral'"
          size="md"
        >
          {{ t(`pulse.source.${pulse.source}`) }}
        </UiBadge>
        <small v-if="pulse.updatedAt">{{ updatedLabel }}</small>
      </div>
      <p class="panel-description">{{ t('pulse.description') }}</p>
    </header>

    <div
      class="pulse-panel__state loading-swap"
      data-neoverse-layout-handoff="pulse-state"
      data-neoverse-layout-handoff-resize
    >
      <Transition
        name="pulse-state"
        @before-leave="($event as HTMLElement).inert = true"
        @before-enter="($event as HTMLElement).inert = false"
      >
        <UiEmptyState
          v-if="!loading && pulse.source === 'unavailable'"
          class="pulse-panel__empty"
          variant="default"
          :title="t(error ? 'pulse.errorTitle' : 'pulse.unavailableTitle')"
          :description="t('pulse.retryHint')"
          role="status"
        >
          <template #icon>
            <IconLucideCloudOff aria-hidden="true" />
          </template>
          <template #action>
            <UiAction as="button" type="button" variant="primary" size="sm" @click="$emit('retry')">
              {{ t('pulse.retry') }}
            </UiAction>
            <UiAction
              :as="appLink"
              :to="localePath('/projects')"
              variant="secondary"
              size="sm"
            >
              {{ t('pulse.fallbackProjects') }}
            </UiAction>
            <UiAction
              as="a"
              :href="SITE.github"
              target="_blank"
              rel="noreferrer"
              variant="ghost"
              size="sm"
            >
              {{ t('pulse.fallbackGithub') }}
              <template #trailing>
                <span aria-hidden="true">↗</span>
              </template>
            </UiAction>
          </template>
        </UiEmptyState>
      </Transition>

      <Transition name="pulse-state">
        <div
          v-show="loading || pulse.source !== 'unavailable'"
          class="pulse-panel__body"
          :inert="!loading && pulse.source === 'unavailable'"
          :aria-hidden="!loading && pulse.source === 'unavailable'"
        >
          <PulseContributionLandscape :contributions="pulse.contributions" :loading="loading" />
          <PulseContributionProjects
            :commits="pulse.recentCommits"
            :repository-pulse="pulse.repositoryPulse"
            :loading="loading"
          />
        </div>
      </Transition>
    </div>
  </section>
</template>

<style scoped>
/* 常规屏幕保持紧凑；矮屏由页面自然滚动，Dock 安全区始终保留。
   标题与内容一起限宽居中，保证左缘对齐（同 Focus 页模式）。 */
.pulse-panel { display: flex; min-height: 0; flex-direction: column; }
.pulse-panel__source { justify-items: end; gap: 0.4rem; text-align: right; }
.pulse-panel__source small { color: var(--text-muted); font-size: var(--text-xs); white-space: nowrap; }
.pulse-panel > .panel-header,
.pulse-panel__state { width: 100%; max-width: var(--focus-content-max); margin-inline: auto; }
.pulse-panel__body { display: flex; min-width: 0; min-height: 0; flex-direction: column; gap: clamp(0.85rem, 1.6svh, 1.15rem); }
/* Keep real glass ancestors fully opaque; only their foreground changes fade.
   The incoming state alone determines layout while the outgoing copy retires. */
.pulse-state-enter-active {
  --pulse-state-duration: var(--motion-loading-reveal);
  --pulse-state-direction: normal;
  --pulse-state-easing: var(--motion-ease-emphasized);
  transition: visibility var(--pulse-state-duration) step-start;
}
.pulse-state-leave-active {
  position: absolute;
  inset: 0 0 auto;
  --pulse-state-duration: var(--motion-loading-exit);
  --pulse-state-direction: reverse;
  --pulse-state-easing: var(--motion-ease-standard);
  transition: visibility var(--pulse-state-duration) step-end;
  pointer-events: none;
}
.pulse-state-enter-from,
.pulse-state-leave-to { visibility: hidden; }
:is(.pulse-state-enter-active, .pulse-state-leave-active) :deep(:is(.ui-empty-state__icon, .ui-empty-state__content, .ui-empty-state__action, .contribution-card__header-main, .contribution-card__chart-content > .loading-swap, .contribution-stats, .activity-column > h3, .activity-column > .loading-swap, .repository-pulse__header)) {
  animation: boot-content-reveal var(--pulse-state-duration) var(--pulse-state-easing) var(--pulse-state-direction) both;
}
@media (prefers-reduced-motion: reduce) {
  .pulse-state-enter-active,
  .pulse-state-leave-active { --pulse-state-duration: var(--motion-reduced-feedback); }
}
.pulse-panel__empty {
  width: 100%;
  align-self: start;
}
@media (min-width: 981px) and (min-height: 640px) {
  .pulse-panel__state {
    flex: 0 1 auto;
    min-height: 0;
  }
  .pulse-panel__body {
    gap: clamp(0.75rem, 1.4svh, 1.1rem);
  }
}
@media (max-width: 540px) { .pulse-panel__source small { display: none; } }
</style>
