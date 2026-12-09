<script setup lang="ts">
import { presence, UiCard, UiEmptyState, UiProgress, UiSkeleton, UiTag } from '@neoverse-ui/vue';
import type { GithubPulse, RecentCommit } from '#shared/types/github';

const props = defineProps<{
  commits: RecentCommit[];
  repositoryPulse: GithubPulse['repositoryPulse'];
  loading: boolean;
}>();
const { t, locale } = useI18n();

const relativeTime = (value: string) => {
  const delta = new Date(value).getTime() - Date.now();
  const formatter = new Intl.RelativeTimeFormat(locale.value, { numeric: 'auto' });
  const minutes = Math.round(delta / 60_000);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
  const hours = Math.round(delta / 3_600_000);
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
  return formatter.format(Math.round(delta / 86_400_000), 'day');
};

const repositoryDistribution = computed(() => {
  const total = props.repositoryPulse.totalContributions ?? 0;
  if (props.repositoryPulse.scope === 'unavailable' || total === 0) return [];

  // 前 2 名仓库逐行展示，其余（含第 3 名）全部并入“其他”，保证占比总和为 100%。
  const topRepositories = props.repositoryPulse.repositories.slice(0, 2).map((repository) => ({
    key: repository.repositoryUrl,
    label: repository.repository,
    url: repository.repositoryUrl,
    contributions: repository.contributions,
    ratio: repository.contributions / total,
  }));
  const otherContributions = props.repositoryPulse.repositories
    .slice(2)
    .reduce((sum, repository) => sum + repository.contributions, 0);

  if (otherContributions > 0) {
    topRepositories.push({
      key: 'other',
      label: t('pulse.repositoryPulse.other'),
      url: '',
      contributions: otherContributions,
      ratio: otherContributions / total,
    });
  }

  return topRepositories;
});

const formatNumber = (value: number | null) => (value === null ? '—' : value.toLocaleString(locale.value));
const formatPercentage = (ratio: number) =>
  new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }).format(ratio);
</script>

<template>
  <div class="activity-grid">
    <UiCard as="section" surface="glass-elevated" class="activity-column" aria-labelledby="recent-commits-title">
      <h2 id="recent-commits-title">{{ t('pulse.projects.commitsTitle') }}</h2>
      <div class="loading-swap">
        <Transition
          name="nv"
          @before-leave="($event as HTMLElement).inert = true"
          @before-enter="($event as HTMLElement).inert = false"
        >
          <div v-if="loading" key="commits-loading" v-bind="presence('fade')" class="activity-list" aria-hidden="true">
            <div v-for="row in 3" :key="row" class="activity-row activity-row--skeleton">
              <UiSkeleton variant="circle" width="0.58rem" height="0.58rem" class="activity-row__skeleton-dot" />
              <span class="activity-row__copy">
                <UiSkeleton variant="text" width="85%" />
                <UiSkeleton variant="text" width="48%" />
              </span>
            </div>
          </div>
          <ul v-else-if="commits.length" key="commits-data" v-bind="presence('fade')" class="activity-list">
            <li v-for="commit in commits.slice(0, 3)" :key="commit.id">
              <a
                class="activity-row"
                :href="commit.url"
                target="_blank"
                rel="noreferrer"
                :aria-label="t('pulse.projects.viewCommit', { message: commit.message })"
              >
                <span class="activity-row__dot activity-row__dot--commit" aria-hidden="true" />
                <span class="activity-row__copy">
                  <strong>{{ commit.message }}</strong>
                  <small class="activity-row__meta">
                    <UiTag size="sm">{{ commit.repository }}</UiTag>
                    <time :datetime="commit.date">{{ relativeTime(commit.date) }}</time>
                  </small>
                </span>
                <span class="activity-row__external" aria-hidden="true">↗</span>
              </a>
            </li>
          </ul>
          <UiEmptyState
            v-else
            key="commits-empty"
            v-bind="presence('fade')"
            class="activity-empty"
            variant="compact"
            :title="t('pulse.projects.emptyCommits')"
          />
        </Transition>
      </div>
    </UiCard>

    <UiCard as="section" surface="glass-elevated" class="activity-column" aria-labelledby="repository-pulse-title">
      <header class="repository-pulse__header">
        <h2 id="repository-pulse-title">{{ t('pulse.repositoryPulse.title') }}</h2>
        <span>{{ t('pulse.repositoryPulse.scope') }}</span>
      </header>

      <div class="loading-swap">
        <Transition
          name="nv"
          @before-leave="($event as HTMLElement).inert = true"
          @before-enter="($event as HTMLElement).inert = false"
        >
          <div v-if="loading" key="pulse-projects-loading" v-bind="presence('fade')">
            <!-- 静态文案直接展示，只为未知数值占位，避免满屏碎块。 -->
            <dl class="repository-metrics" aria-hidden="true">
              <div>
                <dt>{{ t('pulse.repositoryPulse.activeRepositories') }}</dt>
                <dd><UiSkeleton variant="title" width="3.5rem" height="var(--text-display-sm)" /></dd>
              </div>
              <div>
                <dt>{{ t(repositoryPulse.scope === 'search' ? 'pulse.repositoryPulse.publicCommits' : 'pulse.repositoryPulse.commitContributions') }}</dt>
                <dd><UiSkeleton variant="title" width="3.5rem" height="var(--text-display-sm)" /></dd>
              </div>
            </dl>
            <div class="repository-distribution" aria-hidden="true">
              <h3>{{ t('pulse.repositoryPulse.mostActive') }}</h3>
              <ul>
                <li v-for="(row, index) in 3" :key="index">
                  <UiSkeleton variant="text" :width="`${[58, 34, 44][index]}%`" />
                  <UiSkeleton
                    variant="rect"
                    :width="`${[88, 62, 74][index]}%`"
                    height="var(--neoverse-progress-track-size-sm)"
                    radius="var(--radius-pill)"
                  />
                </li>
              </ul>
            </div>
          </div>

          <div v-else-if="repositoryPulse.scope !== 'unavailable'" key="pulse-projects-data" v-bind="presence('fade')">
            <dl class="repository-metrics">
              <div>
                <dt>{{ t('pulse.repositoryPulse.activeRepositories') }}</dt>
                <dd>{{ formatNumber(repositoryPulse.activeRepositories) }}</dd>
              </div>
              <div>
                <dt>{{ t(repositoryPulse.scope === 'search' ? 'pulse.repositoryPulse.publicCommits' : 'pulse.repositoryPulse.commitContributions') }}</dt>
                <dd>{{ formatNumber(repositoryPulse.totalContributions) }}</dd>
              </div>
            </dl>

            <div class="repository-distribution">
              <h3>{{ t('pulse.repositoryPulse.mostActive') }}</h3>
              <ul v-if="repositoryDistribution.length">
                <li v-for="repository in repositoryDistribution" :key="repository.key">
                  <div class="repository-distribution__label">
                    <a
                      v-if="repository.url"
                      :href="repository.url"
                      target="_blank"
                      rel="noreferrer"
                    >{{ repository.label }}</a>
                    <span v-else>{{ repository.label }}</span>
                    <span>{{ formatPercentage(repository.ratio) }}</span>
                  </div>
                  <UiProgress
                    size="sm"
                    :value="repository.ratio * 100"
                    :max="100"
                    :aria-label="`${repository.label} ${formatPercentage(repository.ratio)}`"
                  />
                </li>
              </ul>
              <UiEmptyState
                v-else
                class="repository-distribution__empty"
                variant="compact"
                :title="t('pulse.repositoryPulse.empty')"
              />
            </div>
            <p v-if="repositoryPulse.scope === 'search'" class="repository-pulse__source">
              {{ t('pulse.repositoryPulse.searchNote') }}
            </p>
          </div>

          <UiEmptyState
            v-else
            key="pulse-projects-unavailable"
            v-bind="presence('fade')"
            class="activity-empty repository-pulse__unavailable"
            variant="compact"
            :title="t('pulse.repositoryPulse.unavailable')"
          />
        </Transition>
      </div>
    </UiCard>
  </div>
</template>

<style scoped>
.activity-grid {
  display: grid;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(0.7rem, 1.4vw, 1.1rem);
}
.activity-column {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: clamp(0.85rem, 1.6vw, 1.35rem);
}
.activity-column h2 {
  margin: 0 0 0.5rem;
  color: var(--text-primary);
  font-size: var(--text-card-title);
  font-weight: var(--weight-bold);
  letter-spacing: -0.03em;
}
.activity-list {
  display: grid;
  align-content: start;
  margin: 0;
  padding: 0;
  list-style: none;
}
.activity-row {
  display: grid;
  min-width: 0;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.72rem;
  border-top: 1px solid var(--border-subtle);
  padding: 0.62rem 0;
  color: inherit;
  text-decoration: none;
}
.activity-list li:first-child .activity-row,
.activity-row--skeleton:first-child {
  border-top: 0;
}
.activity-row__dot {
  width: 0.58rem;
  height: 0.58rem;
  margin-top: 0.32rem;
  border-radius: var(--radius-pill);
  background: var(--accent-primary);
  box-shadow: 0 0 0 0.26rem color-mix(in srgb, var(--accent-primary) 10%, transparent);
}
.activity-row__copy {
  display: grid;
  min-width: 0;
  gap: 0.28rem;
}
.activity-row strong {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
  line-height: 1.35;
  text-overflow: ellipsis;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.activity-row__meta {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.45rem;
  overflow: hidden;
  color: var(--text-muted);
  font-size: var(--text-xs);
  line-height: 1.35;
  white-space: nowrap;
}
.activity-row__meta time {
  flex: none;
}
.activity-row__external {
  margin-top: 0.04rem;
  color: var(--text-muted);
  font-size: var(--text-md);
  transition:
    color var(--motion-fast) var(--motion-ease-standard),
    transform var(--motion-fast) var(--motion-ease-standard);
}
.activity-row:hover strong,
.activity-row:hover .activity-row__external {
  color: var(--accent-primary);
}
.activity-row:hover .activity-row__external {
  transform: translate(0.08rem, -0.08rem);
}
.activity-row:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) {
  border-radius: var(--radius-control);
  outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring);
  outline-offset: var(--neoverse-focus-ring-offset);
}
.activity-row--skeleton {
  min-height: 3.98rem;
  grid-template-columns: auto minmax(0, 1fr);
}
.activity-row__skeleton-dot {
  margin-top: 0.32rem;
}
.activity-empty {
  min-height: 7rem;
  justify-content: center;
}
.repository-pulse__header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}
.repository-pulse__header h2 {
  margin-bottom: 0;
}
.repository-pulse__header > span {
  flex: none;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
.repository-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0.72rem 0 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
}
.repository-metrics div {
  min-width: 0;
  padding: 0.72rem 0;
}
.repository-metrics div + div {
  border-left: 1px solid var(--border-subtle);
  padding-left: 1rem;
}
.repository-metrics dt {
  overflow: hidden;
  color: var(--text-muted);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.repository-metrics dd {
  margin: 0.25rem 0 0;
  color: var(--text-primary);
  font-size: var(--text-display-sm);
  font-weight: var(--weight-display);
  letter-spacing: -0.05em;
  line-height: 1;
}
.repository-distribution {
  display: grid;
  align-content: start;
  gap: 0.58rem;
  padding-top: 0.76rem;
}
.repository-distribution h3 {
  margin: 0;
  color: var(--text-secondary);
  font-size: var(--text-sm);
  font-weight: var(--weight-bold);
  letter-spacing: 0.01em;
}
.repository-distribution ul {
  display: grid;
  gap: 0.56rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.repository-distribution li {
  display: grid;
  min-width: 0;
  gap: 0.28rem;
}
.repository-distribution__label {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: var(--text-muted);
  font-size: var(--text-xs);
}
.repository-distribution__label a,
.repository-distribution__label > span:first-child {
  overflow: hidden;
  color: var(--text-secondary);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.repository-distribution__label a:hover {
  color: var(--accent-primary);
}
.repository-distribution__empty {
  min-height: 4.5rem;
  justify-content: center;
}
.repository-pulse__source {
  margin: 0.75rem 0 0;
  color: var(--text-muted);
  font-size: var(--text-xs);
  line-height: 1.6;
}
.repository-pulse__unavailable {
  min-height: 11rem;
}
@media (min-width: 981px) and (min-height: 640px) {
  .activity-grid {
    gap: clamp(0.75rem, 1.4vw, 1.1rem);
  }
  .activity-column {
    padding: 0.95rem clamp(1rem, 1.6vw, 1.3rem);
  }
  .activity-column h2 {
    margin-bottom: 0.42rem;
  }
  .activity-row {
    padding: 0.52rem 0;
  }
  .activity-row--skeleton {
    min-height: 3.6rem;
  }
  .repository-metrics {
    margin-top: 0.6rem;
  }
  .repository-metrics div {
    padding: 0.56rem 0;
  }
  .repository-metrics div + div {
    padding-left: 1rem;
  }
  .repository-distribution {
    gap: 0.48rem;
    padding-top: 0.62rem;
  }
  .repository-distribution ul {
    gap: 0.48rem;
  }
  .repository-pulse__source {
    margin-top: 0.55rem;
    line-height: 1.45;
  }
}
@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .activity-column {
    padding: 0.78rem 1rem;
  }
  .activity-row {
    padding: 0.42rem 0;
  }
  .activity-row strong {
    -webkit-line-clamp: 1;
  }
  .repository-metrics div {
    padding: 0.44rem 0;
  }
  .repository-distribution {
    gap: 0.36rem;
    padding-top: 0.48rem;
  }
  .repository-distribution ul {
    gap: 0.38rem;
  }
}
@media (max-width: 900px) {
  .activity-row--skeleton:nth-child(even) { min-height: 5.15rem; }
}
@media (max-width: 720px) {
  .activity-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 380px) {
  .activity-row--skeleton { min-height: 5.15rem; }
}
@media (max-width: 380px) {
  .repository-pulse__header {
    align-items: flex-start;
    flex-direction: column;
    gap: 0.15rem;
  }
  .repository-metrics div + div {
    padding-left: 0.65rem;
  }
}
</style>
