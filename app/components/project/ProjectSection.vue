<script setup lang="ts">
import { presence, UiBadge, UiCard, UiIconButton, UiSkeleton, UiTooltipSurface } from '@neoverse-ui/vue';
import { createEmptyProjectPreviews, PRACTICE_PROJECTS, PROJECTS } from '#shared/constants';
import IconSimpleIconsGithub from '~icons/simple-icons/github';

const props = withDefaults(defineProps<{ skeleton?: boolean }>(), { skeleton: false });
const practiceProjects = PRACTICE_PROJECTS;
const { t } = useI18n();
const previewRequest = props.skeleton ? null : useProjectPreviews();
const emptyPreviews = createEmptyProjectPreviews();
const previews = computed(() => previewRequest?.data.value ?? emptyPreviews);
const previewLoading = computed(
  () => previewRequest?.status.value === 'idle' || previewRequest?.status.value === 'pending',
);
const PRACTICE_SKELETON_LINE_COUNTS: Record<(typeof practiceProjects)[number]['id'], number> = {
  ui: 3,
  nexus: 6,
  xca: 5,
};
const demoTooltipVisible = ref(false);
const demoTooltipPosition = ref({ left: '0px', top: '0px' });
const PRACTICE_LINK_LABELS: Record<(typeof practiceProjects)[number]['id'], string> = {
  ui: 'projects.viewShowcase',
  nexus: 'projects.viewSource',
  xca: 'projects.viewSource',
};

function setPracticeLinkUnderlineOrigin(event: MouseEvent) {
  const link = event.currentTarget;
  if (!(link instanceof HTMLElement)) return;
  const bounds = link.getBoundingClientRect();
  link.classList.toggle('is-underline-from-right', event.clientX >= bounds.left + bounds.width / 2);
}

function showDemoTooltip(event: MouseEvent) {
  const trigger = event.currentTarget;
  if (!(trigger instanceof HTMLElement)) return;
  const bounds = trigger.getBoundingClientRect();
  demoTooltipPosition.value = { left: `${bounds.left}px`, top: `${bounds.top}px` };
  demoTooltipVisible.value = true;
}
</script>

<template>
  <section
    :id="skeleton ? undefined : 'projects'"
    class="dashboard-panel project-panel"
    :aria-labelledby="skeleton ? undefined : 'projects-title'"
    :aria-hidden="skeleton || undefined"
  >
    <header class="panel-header" data-neoverse-layout-handoff="projects-heading">
      <component :is="skeleton ? 'div' : 'h1'" :id="skeleton ? undefined : 'projects-title'" class="panel-title">
        <UiSkeleton v-if="skeleton" variant="rect" class="project-panel__title-skeleton" />
        <template v-else>{{ t('projects.title') }}</template>
      </component>
      <p class="panel-description">
        <template v-if="skeleton">
          <UiSkeleton variant="rect" class="project-panel__description-skeleton" />
          <UiSkeleton variant="rect" class="project-panel__description-skeleton project-panel__description-skeleton--second" />
        </template>
        <template v-else>{{ t('projects.description') }}</template>
      </p>
    </header>

    <div class="project-panel__list">
      <ProjectCard
        v-for="project in PROJECTS"
        :key="project.id"
        :project="project"
        :preview="project.id === 'docs' ? previews.docs : previews.blog"
        :loading="previewLoading"
        :skeleton="skeleton"
      />
    </div>

    <section class="project-panel__practice">
      <div class="project-panel__practice-list">
        <UiCard
          v-for="project in practiceProjects"
          :key="project.id"
          as="article"
          surface="glass-elevated"
          class="project-panel__practice-card"
          :data-neoverse-layout-handoff="`practice-${project.id}`"
          data-neoverse-layout-handoff-resize
        >
          <template v-if="skeleton">
            <div class="project-panel__practice-top">
              <UiSkeleton variant="rect" class="project-panel__practice-category-skeleton" />
              <UiSkeleton
                variant="rect"
                class="project-panel__practice-status-skeleton"
                :class="`project-panel__practice-status-skeleton--${project.id}`"
              />
            </div>
            <UiSkeleton variant="rect" class="project-panel__practice-card-title-skeleton" />
            <p class="project-panel__practice-description-skeleton">
              <UiSkeleton
                variant="rect"
                v-for="line in PRACTICE_SKELETON_LINE_COUNTS[project.id]"
                :key="line"
              />
            </p>
            <div v-if="project.href || project.demoUnavailable || project.repoHref" class="project-panel__practice-footer">
              <UiSkeleton v-if="project.href || project.demoUnavailable" variant="rect" class="project-panel__practice-link-skeleton" />
              <UiSkeleton v-if="project.repoHref" variant="rect" class="project-panel__practice-repo-skeleton" />
            </div>
          </template>
          <template v-else>
            <div class="project-panel__practice-top">
              <span class="project-panel__practice-category">{{ t(`projects.practice.${project.id}.category`) }}</span>
              <span class="project-panel__practice-status">
                <UiBadge class="project-panel__practice-status-sizer" variant="neutral" size="sm" aria-hidden="true" data-size-motion-ignore>{{ t(`projects.practiceStatus.${project.status}`) }}</UiBadge>
                <UiBadge class="project-panel__practice-status-badge" variant="neutral" size="sm">{{ t(`projects.practiceStatus.${project.status}`) }}</UiBadge>
              </span>
            </div>
            <h2>{{ t(`projects.practice.${project.id}.title`) }}</h2>
            <p>{{ t(`projects.practice.${project.id}.description`) }}</p>
            <div v-if="project.href || project.demoUnavailable || project.repoHref" class="project-panel__practice-footer">
              <div class="project-panel__practice-links">
                <a
                  v-if="project.href"
                  class="project-panel__practice-link"
                  :href="project.href"
                  target="_blank"
                  rel="noreferrer"
                  @mouseenter="setPracticeLinkUnderlineOrigin"
                  @mouseleave="setPracticeLinkUnderlineOrigin"
                >
                  {{ t(PRACTICE_LINK_LABELS[project.id]) }} <span aria-hidden="true">↗</span>
                </a>
                <span
                  v-else-if="project.demoUnavailable"
                  class="project-panel__practice-link project-panel__practice-link--disabled"
                  :aria-label="`${t('projects.viewDemo')} — ${t('projects.demoUnavailable')}`"
                  aria-disabled="true"
                  @mouseenter="showDemoTooltip"
                  @mouseleave="demoTooltipVisible = false"
                >
                  {{ t('projects.viewDemo') }}
                  <Teleport to="body">
                    <UiTooltipSurface
                      v-if="demoTooltipVisible"
                      class="project-panel__practice-tooltip"
                      :style="demoTooltipPosition"
                      variant="neutral"
                      role="tooltip"
                    >
                      <div v-bind="presence('veil')" class="nv-appear">
                        {{ t('projects.demoUnavailable') }}
                      </div>
                    </UiTooltipSurface>
                  </Teleport>
                </span>
              </div>
              <UiIconButton
                v-if="project.repoHref"
                class="project-panel__practice-repo"
                as="a"
                variant="secondary"
                size="sm"
                :label="t('projects.viewSource')"
                :href="project.repoHref"
                target="_blank"
                rel="noreferrer"
                :title="t('projects.viewSource')"
              >
                <IconSimpleIconsGithub class="project-panel__practice-repo-icon" aria-hidden="true" />
              </UiIconButton>
            </div>
          </template>
        </UiCard>
      </div>
    </section>
  </section>
</template>

<style scoped>
/* 主项目宽屏双列，实践项目最多三列；窄屏自动降列。标题与内容共享限宽并居中。 */
.project-panel {
  display: flex;
  min-height: 0;
  flex-direction: column;
}
.project-panel > .panel-header,
.project-panel__list,
.project-panel__practice {
  width: 100%;
  max-width: var(--focus-content-max);
  margin-inline: auto;
}
.project-panel__list {
  display: grid;
  align-content: start;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
  gap: clamp(1rem, 1.8vw, 1.5rem);
}
.project-panel__practice { margin-top: clamp(2rem, 4vw, 3rem); }
.project-panel__practice-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); gap: clamp(0.75rem, 1.4vw, 1.15rem); }
.project-panel__practice-card { display: flex; min-width: 0; min-height: 16rem; flex-direction: column; gap: 0.8rem; padding: clamp(1.25rem, 1.7vw, 1.5rem); }
.project-panel__practice-top { display: flex; min-width: 0; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
.project-panel__practice-status { position: relative; display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: flex-end; }
.project-panel__practice-status-sizer { visibility: hidden; pointer-events: none; }
.project-panel__practice-status-badge { position: absolute; right: 0; }
.project-panel__practice-category { min-width: 0; flex: 1 1 auto; color: var(--accent-primary); font-size: var(--text-xs); font-weight: var(--weight-semibold); line-height: 1.35; }
.project-panel__practice-footer { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 0.75rem; }
.project-panel__practice-links { display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 0.45rem 0.8rem; }
.project-panel__practice-link.project-panel__practice-link--disabled { color: var(--text-muted); cursor: not-allowed; }
.project-panel__practice-tooltip {
  position: fixed;
  z-index: var(--neoverse-layout-layer-overlay);
  transform: translateY(calc(-100% - var(--neoverse-space-1)));
  white-space: nowrap;
  pointer-events: none;
  --ui-tooltip-arrow-left: var(--neoverse-space-4);
}
.project-panel__practice-repo-icon { fill: currentColor; stroke: none; }
.project-panel__practice-repo-skeleton { width: 2rem; height: 2rem; flex: 0 0 auto; border-radius: var(--radius-control); }
.project-panel__practice-card h2 { margin: 0; color: var(--text-primary); font-size: var(--text-card-title); font-weight: var(--weight-bold); }
.project-panel__practice-card p { flex: 1; margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.55; }
.project-panel__practice-link {
  position: relative;
  display: inline-flex;
  align-self: start;
  align-items: center;
  gap: 0.22rem;
  color: var(--accent-primary);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  text-decoration: none;
}
.project-panel__practice-link::after {
  position: absolute;
  right: auto;
  bottom: -0.14em;
  left: 0;
  width: 0;
  height: var(--neoverse-border-width-thin);
  border-radius: var(--radius-pill);
  background: currentColor;
  content: '';
  transition: width var(--neoverse-motion-state-duration) var(--neoverse-motion-state-easing);
}
.project-panel__practice-link.is-underline-from-right::after {
  right: 0;
  left: auto;
}
.project-panel__practice-link:not(.project-panel__practice-link--disabled):is(:hover, :focus-visible:not(:where([data-neoverse-focus-origin='pointer'])))::after { width: 100%; }
@media (prefers-reduced-motion: reduce) {
  .project-panel__practice-link::after { transition: none; }
}
.project-panel__practice-link:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) { outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring); outline-offset: var(--neoverse-focus-ring-offset); border-radius: var(--radius-control-inner); }
.project-panel__title-skeleton { display: block; width: 10rem; height: 1.1em; }
.project-panel__description-skeleton { display: block; width: min(100%, 40rem); height: 0.8rem; }
.project-panel__description-skeleton--second { display: none; width: 74%; }
.project-panel__practice-category-skeleton { width: 8.4rem; height: 0.7rem; }
.project-panel__practice-status-skeleton { width: 8.5rem; height: 1.45rem; border-radius: var(--radius-pill); }
.project-panel__practice-status-skeleton--nexus { width: 6.2rem; }
.project-panel__practice-status-skeleton--xca { width: 6.8rem; }
.project-panel__practice-card-title-skeleton { width: 10rem; height: 1.25rem; }
.project-panel__practice-description-skeleton { display: grid; gap: 0.8rem; }
.project-panel__practice-description-skeleton span { display: block; width: 100%; height: 0.72rem; }
.project-panel__practice-description-skeleton span:last-child { width: 68%; }
.project-panel__practice-link-skeleton { width: 6rem; height: var(--text-sm); }
@media (min-width: 981px) and (min-height: 640px) {
  .project-panel__list {
    flex: 0 1 auto;
    min-height: 0;
    align-items: stretch;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(0.85rem, 1.5vw, 1.25rem);
  }
  .project-panel__practice {
    flex: 0 0 auto;
    margin-top: clamp(0.75rem, 1.4svh, 1.1rem);
  }
  .project-panel__practice-list {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(0.75rem, 1.3vw, 1.1rem);
  }
  .project-panel__practice-card {
    min-height: 0;
    gap: 0.45rem;
    padding: 0.9rem clamp(0.95rem, 1.4vw, 1.2rem);
  }
  .project-panel__practice-card h2 {
    font-size: var(--text-card-title-sm);
    line-height: 1.25;
  }
  .project-panel__practice-card p {
    font-size: var(--text-card-description);
    line-height: 1.48;
  }
  .project-panel__practice-description-skeleton {
    gap: 0.45rem;
  }
  .project-panel__practice-description-skeleton span:nth-child(n + 4) {
    display: none;
  }
}
@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .project-panel__practice-card {
    gap: 0.3rem;
    padding: 0.68rem 0.95rem;
  }
  .project-panel__practice-card p {
    font-size: var(--text-xs);
    line-height: 1.42;
  }
}
@media (max-width: 620px) {
  .project-panel__description-skeleton--second { display: block; }
}
</style>

