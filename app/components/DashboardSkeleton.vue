<script setup lang="ts">
import { UiCard, UiSkeleton } from '@neoverse-ui/vue';
import { createEmptyPulse, FOCUS_DOMAINS, type ViewId } from '#shared/constants';

defineProps<{ view: ViewId }>();
const { t } = useI18n();
const emptyPulse = createEmptyPulse();
</script>

<template>
  <div
    class="dashboard-loading"
    :class="{
      'dashboard-loading--orbit': view === 'projects' || view === 'focus' || view === 'pulse',
      'dashboard-loading--home': view === 'home',
    }"
    role="status"
    aria-live="polite"
    :aria-label="t('common.loading')"
  >
    <span class="dashboard-loading__label">{{ t('common.loading') }}</span>
    <div class="dashboard-loading__shell">
      <HomeSection v-if="view === 'home'" skeleton />

      <div v-else-if="view === 'projects'" class="view-shell">
        <ProjectSection skeleton />
      </div>

      <section v-else-if="view === 'focus'" class="dashboard-loading__panel dashboard-loading__panel--focus">
        <div class="dashboard-loading__panel-heading dashboard-loading__panel-heading--focus" data-neoverse-layout-handoff="focus-heading">
          <div class="dashboard-loading__panel-heading-copy">
            <UiSkeleton variant="rect" class="dashboard-loading__heading-line dashboard-loading__heading-line--title" />
            <div class="dashboard-loading__heading-description">
              <UiSkeleton variant="rect" class="dashboard-loading__heading-line dashboard-loading__heading-line--description" />
              <UiSkeleton variant="rect" class="dashboard-loading__heading-line dashboard-loading__heading-line--description dashboard-loading__heading-line--description-2" />
            </div>
          </div>
        </div>

        <div class="dashboard-loading__focus-stage">
          <UiCard surface="glass-elevated" class="dashboard-loading__focus-orbit" data-neoverse-layout-handoff="focus-orbit">
            <div class="dashboard-loading__focus-bar">
              <UiSkeleton variant="rect" class="dashboard-loading__focus-command" />
              <UiSkeleton variant="rect" class="dashboard-loading__focus-meta" />
            </div>
            <div class="dashboard-loading__focus-orbit-wrap">
              <div class="dashboard-loading__focus-orbit-viewport" aria-hidden="true">
                <span
                  v-for="ring in 4"
                  :key="ring"
                  class="dashboard-loading__orbit-ring"
                  :class="`dashboard-loading__orbit-ring--${ring}`"
                />
                <UiSkeleton
                  v-for="(domain, index) in FOCUS_DOMAINS"
                  :key="domain.id"
                  variant="circle"
                  class="dashboard-loading__orbit-node"
                  :class="`dashboard-loading__orbit-node--${index + 1}`"
                />
              </div>
            </div>
            <div class="dashboard-loading__focus-orbit-readout">
              <UiSkeleton variant="rect" class="dashboard-loading__inspector-icon" />
              <UiSkeleton variant="rect" class="dashboard-loading__inspector-label" />
              <UiSkeleton variant="rect" class="dashboard-loading__inspector-stage" />
            </div>
          </UiCard>

          <UiCard surface="glass-elevated" class="dashboard-loading__focus-inspector" data-neoverse-layout-handoff="focus-inspector">
            <div class="dashboard-loading__focus-bar">
              <UiSkeleton variant="rect" class="dashboard-loading__focus-command" />
              <UiSkeleton variant="rect" class="dashboard-loading__focus-meta" />
            </div>
            <div class="dashboard-loading__inspector-list">
              <div v-for="domain in FOCUS_DOMAINS" :key="domain.id" class="dashboard-loading__inspector-card">
                <div class="dashboard-loading__inspector-head">
                  <UiSkeleton variant="rect" class="dashboard-loading__inspector-icon" />
                  <UiSkeleton variant="rect" class="dashboard-loading__inspector-label" />
                  <UiSkeleton variant="rect" class="dashboard-loading__inspector-stage" />
                </div>
                <div class="dashboard-loading__inspector-stages">
                  <UiSkeleton v-for="stage in 4" :key="stage" variant="rect" />
                </div>
                <div class="dashboard-loading__inspector-items">
                  <UiSkeleton v-for="item in 4" :key="item" variant="rect" />
                </div>
              </div>
            </div>
          </UiCard>
        </div>

        <UiCard surface="glass-elevated" class="dashboard-loading__focus-interests" data-neoverse-layout-handoff="focus-interests">
          <div class="dashboard-loading__focus-interests-main">
            <div class="dashboard-loading__focus-interests-head">
              <UiSkeleton variant="circle" class="dashboard-loading__focus-interests-icon" />
              <UiSkeleton variant="rect" class="dashboard-loading__focus-interests-label" />
            </div>
            <div class="dashboard-loading__focus-interests-list">
              <UiSkeleton v-for="topic in 4" :key="topic" variant="rect" />
            </div>
          </div>
          <div class="dashboard-loading__focus-footnote">
            <UiSkeleton variant="rect" />
          </div>
        </UiCard>
      </section>

      <section v-else-if="view === 'pulse'" class="dashboard-loading__panel dashboard-loading__panel--pulse">
        <PulseSection :pulse="emptyPulse" :loading="true" skeleton />
      </section>
    </div>
  </div>
</template>

<style scoped>
.dashboard-loading {
  /* Follow document scroll restoration, just like the page being revealed. */
  position: absolute;
  z-index: 120;
  inset: 0 0 auto;
  overflow: hidden;
  padding: 0;
  background: var(--background-primary);
}

.dashboard-loading--orbit { background: transparent; }
.dashboard-loading--home { background: transparent; }

.dashboard-loading__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.dashboard-loading__shell {
  display: grid;
  width: 100%;
  min-height: 100svh;
  align-items: start;
  margin-inline: auto;
  grid-template-columns: 1fr;
}

.dashboard-loading__panel {
  min-height: 0;
  border: 0;
  border-radius: 0;
  padding: var(--page-block-start) var(--page-inline) var(--dock-safe-space);
  background: var(--surface-elevated);
  box-shadow: none;
}

:is(.dashboard-loading__panel--focus, .dashboard-loading__panel--pulse) {
  background: transparent;
}

.dashboard-loading__panel--focus {
  display: flex;
  flex-direction: column;
}

.dashboard-loading__panel--pulse {
  display: flex;
  flex-direction: column;
}
.dashboard-loading__panel--pulse > .pulse-panel { flex: 1; min-height: 0; padding: 0; background: transparent; }

.dashboard-loading__panel-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.25rem 1.2rem;
  align-items: center;
  margin-bottom: clamp(0.85rem, 1.8vw, 1.4rem);
}

.dashboard-loading__panel-heading-copy {
  display: contents;
}

.dashboard-loading__heading-line {
  border-radius: var(--radius-control);
}

.dashboard-loading__heading-line--title {
  grid-column: 1;
  grid-row: 1;
  width: 10rem;
  height: clamp(1.43rem, 1.9vw, 1.98rem);
}

.dashboard-loading__heading-description {
  display: grid;
  grid-column: 1 / -1;
  grid-row: 2;
  width: 100%;
  max-width: 56rem;
  gap: 0;
}

.dashboard-loading__heading-line--description {
  width: 100%;
  height: clamp(1.22rem, 1.45vw, 1.36rem);
}

.dashboard-loading__heading-line--description-2 { display: none; }

.dashboard-loading__panel-heading--focus,
.dashboard-loading__focus-stage,
.dashboard-loading__focus-interests {
  width: 100%;
  max-width: var(--focus-content-max);
  margin-inline: auto;
}

.dashboard-loading__panel-heading--focus .dashboard-loading__heading-line--title { width: 7rem; }

.dashboard-loading__focus-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(20rem, 1fr);
  gap: 1rem;
  align-items: stretch;
}

.dashboard-loading__focus-orbit,
.dashboard-loading__focus-inspector,
.dashboard-loading__focus-interests {
  display: flex;
  min-height: 0;
  flex-direction: column;
  padding: 0;
}

.dashboard-loading__focus-orbit { justify-content: space-between; }

.dashboard-loading__focus-bar {
  display: flex;
  min-height: 2.75rem;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid var(--border-subtle);
  padding: 0.72rem 1.15rem;
}

.dashboard-loading__focus-command { width: 7.5rem; height: 0.82rem; border-radius: var(--radius-control); }
.dashboard-loading__focus-meta { width: 6.4rem; height: 0.72rem; border-radius: var(--radius-control); }

.dashboard-loading__focus-orbit-wrap {
  display: grid;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
  place-items: center;
  overflow: hidden;
}

.dashboard-loading__focus-orbit-viewport {
  position: relative;
  width: 100%;
  flex: 1 1 auto;
  aspect-ratio: 600 / 428;
  overflow: hidden;
  padding: 0.35rem;
}

.dashboard-loading__orbit-ring {
  position: absolute;
  top: 50%;
  left: 50%;
  aspect-ratio: 1;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  transform: translate(-50%, -50%);
}

.dashboard-loading__orbit-ring--1 { width: 56%; }
.dashboard-loading__orbit-ring--2 { width: 42.667%; }
.dashboard-loading__orbit-ring--3 { width: 29.333%; }
.dashboard-loading__orbit-ring--4 { width: 16%; }

.dashboard-loading__orbit-node {
  position: absolute;
  width: 0.9rem;
  height: 0.9rem;
  transform: translate(-50%, -50%);
}

.dashboard-loading__orbit-node--1 { left: 30.667%; top: 37.36%; }
.dashboard-loading__orbit-node--2 { left: 63.6%; top: 57.71%; }
.dashboard-loading__orbit-node--3 { left: 31.267%; top: 79.159%; }

.dashboard-loading__focus-orbit-readout {
  display: none;
  align-items: center;
  gap: 0.5rem;
  border-top: 1px solid var(--border-subtle);
  padding: 0.62rem 0.9rem;
}

.dashboard-loading__inspector-list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: center;
  gap: 0.72rem;
  padding: 0.95rem 1.05rem;
}

.dashboard-loading__inspector-card {
  display: flex;
  flex-direction: column;
  gap: 0.58rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: 0.85rem 0.95rem;
  background: color-mix(in srgb, var(--surface-subtle) 58%, transparent);
}

.dashboard-loading__inspector-head { display: flex; min-width: 0; align-items: center; gap: 0.55rem; }
.dashboard-loading__inspector-icon { width: 1.15rem; height: 1.15rem; flex: 0 0 auto; border-radius: var(--radius-control); }
.dashboard-loading__inspector-label { width: min(7.5rem, 42%); height: 0.82rem; border-radius: var(--radius-control); }
.dashboard-loading__inspector-stage { width: 3.6rem; height: 1.25rem; flex: 0 0 auto; margin-left: auto; border-radius: var(--radius-pill); }

.dashboard-loading__inspector-stages {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.3rem;
}

.dashboard-loading__inspector-stages span { width: 100%; height: 0.22rem; border-radius: var(--radius-pill); }

.dashboard-loading__inspector-items { display: flex; flex-wrap: wrap; gap: 0.32rem 0.42rem; }
.dashboard-loading__inspector-items span { width: 3.4rem; height: 1.25rem; border-radius: var(--radius-xs); }
.dashboard-loading__inspector-items span:nth-child(2) { width: 4.3rem; }
.dashboard-loading__inspector-items span:nth-child(3) { width: 2.9rem; }
.dashboard-loading__inspector-items span:nth-child(4) { width: 4.8rem; }

.dashboard-loading__focus-interests {
  margin-top: 1rem;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem 1.25rem;
  padding: 0.78rem 1.15rem;
}

.dashboard-loading__focus-interests-main {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.9rem;
}

.dashboard-loading__focus-interests-head { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 0.48rem; }
.dashboard-loading__focus-interests-icon { width: 0.95rem; height: 0.95rem; flex: 0 0 auto; }
.dashboard-loading__focus-interests-label { width: 5.5rem; height: 0.78rem; border-radius: var(--radius-control); }
.dashboard-loading__focus-interests-list { display: flex; flex-wrap: wrap; gap: 0.4rem 0.5rem; }
.dashboard-loading__focus-interests-list span { width: 4.5rem; height: 1.55rem; border-radius: var(--radius-pill); }
.dashboard-loading__focus-interests-list span:nth-child(2) { width: 4.5rem; }
.dashboard-loading__focus-interests-list span:nth-child(3) { width: 5.5rem; }
.dashboard-loading__focus-interests-list span:nth-child(4) { width: 3.4rem; }

.dashboard-loading__focus-footnote { flex: 0 0 auto; }
.dashboard-loading__focus-footnote span { display: block; width: 12.5rem; height: 0.72rem; border-radius: var(--radius-control); }


@media (min-width: 981px) and (min-height: 640px) {
  .dashboard-loading__shell {
    height: 100svh;
    align-items: stretch;
  }
  .dashboard-loading__panel {
    height: 100%;
    min-height: 0;
  }
  :is(.dashboard-loading__panel--focus, .dashboard-loading__panel--pulse) {
    justify-content: safe center;
  }
  .dashboard-loading__panel--pulse > .pulse-panel {
    flex: 0 1 auto;
    height: auto;
    padding: 0;
  }
  .dashboard-loading__panel-heading {
    flex: 0 0 auto;
    margin-bottom: clamp(0.6rem, 1.4svh, 1.05rem);
  }
  .dashboard-loading__focus-stage {
    flex: 0 1 auto;
    min-height: 0;
    gap: clamp(0.75rem, 1.4vw, 1rem);
  }
  .dashboard-loading__focus-orbit,
  .dashboard-loading__focus-inspector {
    min-height: 0;
  }
  .dashboard-loading__focus-bar {
    min-height: 0;
    padding: 0.62rem clamp(0.95rem, 1.4vw, 1.15rem);
  }
  .dashboard-loading__focus-orbit-wrap {
    container-type: size;
    padding: 0.35rem;
  }
  .dashboard-loading__focus-orbit-viewport {
    flex: 0 0 auto;
    width: min(100cqi, calc(100cqb * 600 / 428));
    height: auto;
    overflow: visible;
    padding: 0;
  }
  .dashboard-loading__inspector-list {
    min-height: 0;
    justify-content: flex-start;
    gap: 0.6rem;
    padding: 0.8rem clamp(0.85rem, 1.3vw, 1rem);
  }
  .dashboard-loading__inspector-card {
    gap: 0.46rem;
    padding: 0.72rem 0.95rem;
  }
  .dashboard-loading__focus-interests {
    flex: 0 0 auto;
    margin-top: clamp(0.7rem, 1.3svh, 1rem);
    padding: 0.68rem clamp(0.95rem, 1.4vw, 1.15rem);
  }
}

@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .dashboard-loading__focus-bar {
    padding: 0.5rem 0.95rem;
  }
  .dashboard-loading__inspector-list {
    gap: 0.46rem;
    padding: 0.62rem 0.85rem;
  }
  .dashboard-loading__inspector-card {
    gap: 0.34rem;
    padding: 0.54rem 0.88rem;
  }
  .dashboard-loading__focus-interests {
    padding: 0.55rem 0.95rem;
  }
}

@media (max-width: 980px) {
  .dashboard-loading__focus-stage { grid-template-columns: minmax(0, 1fr); }
  .dashboard-loading__focus-orbit-viewport { max-width: 38rem; margin-inline: auto; }
}

@media (max-width: 700px) {
  .dashboard-loading__panel-heading { gap: 0.65rem; }
}

@media (max-width: 760px) {
  .dashboard-loading__focus-bar { min-height: 2.5rem; padding: 0.62rem 0.9rem; }
  .dashboard-loading__inspector-list { padding: 0.85rem 0.9rem; }
  .dashboard-loading__inspector-card { padding: 0.78rem 0.85rem; }
  .dashboard-loading__focus-interests { padding: 0.72rem 0.9rem; }
  .dashboard-loading__focus-footnote { width: 100%; border-top: 1px solid var(--border-subtle); padding-top: 0.58rem; }
}

@media (max-width: 620px) {
  .dashboard-loading__heading-line--description-2 { display: block; width: 92%; }
  .dashboard-loading__panel-heading--focus .dashboard-loading__heading-line--description-2 { display: none; }
}

@media (max-width: 560px) {
  .dashboard-loading__focus-orbit-viewport { padding: 0; }
  .dashboard-loading__focus-orbit-readout { display: flex; }
}

@media (max-width: 420px) {
  .dashboard-loading__focus-meta { display: none; }
}
</style>
