<script setup lang="ts">
import { attachEdgeSpringScroll } from '@neoverse-ui/motion';
import {
  presence,
  UiCard,
  UiEmptyState,
  UiScrollbar,
  UiSkeleton,
  UiTooltipSurface,
  useAnchoredTooltip,
} from '@neoverse-ui/vue';
import type { GithubPulse } from '#shared/types/github';

const props = defineProps<{ contributions: GithubPulse['contributions']; loading: boolean }>();
const { t, locale } = useI18n();
type ContributionDay = GithubPulse['contributions']['days'][number];

const { activeTrigger, triggerProps, tooltipProps, dismiss } = useAnchoredTooltip();
const chartScroller = ref<HTMLElement | null>(null);
const chartContent = ref<HTMLElement | null>(null);
let detachScroll: (() => void) | undefined;
let latestAlignmentFrame: number | undefined;
let chartInteractionStarted = false;
let chartContentObserver: MutationObserver | undefined;
let chartLayoutObserver: ResizeObserver | undefined;

const firstDayOffset = computed(() => {
  const firstDay = props.contributions.days[0]?.date;
  return firstDay ? new Date(`${firstDay}T00:00:00Z`).getUTCDay() : 0;
});

const cells = computed(() => {
  const days = props.contributions.days;
  if (!days.length) return [];
  return [...Array.from({ length: firstDayOffset.value }, () => null), ...days];
});

const columnCount = computed(() => Math.max(1, Math.ceil(cells.value.length / 7)));

const months = computed(() => {
  const formatter = new Intl.DateTimeFormat(locale.value, { month: 'short', timeZone: 'UTC' });
  const found = new Map<string, { key: string; label: string; column: number }>();
  props.contributions.days.forEach((day, index) => {
    const month = day.date.slice(0, 7);
    if (!found.has(month)) {
      found.set(month, {
        key: month,
        label: formatter.format(new Date(`${day.date}T00:00:00Z`)),
        column: Math.floor((index + firstDayOffset.value) / 7) + 1,
      });
    }
  });
  return [...found.values()];
});

const scopeLabel = computed(() => t(`pulse.landscape.scope.${props.contributions.scope}`));
const dateFormatter = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }));
const formatDayDate = (date: string) => dateFormatter.value.format(new Date(`${date}T00:00:00Z`));
const dayLabel = (day: ContributionDay) =>
  t('pulse.landscape.dayLabel', { count: day.count, date: formatDayDate(day.date) });

const activeDay = computed(() => activeTrigger.value && cells.value[Number(activeTrigger.value.dataset.cellIndex)]);

function startChartInteraction() {
  chartInteractionStarted = true;
  cancelLatestAlignment();
}

function cancelLatestAlignment() {
  if (latestAlignmentFrame === undefined) return;
  cancelAnimationFrame(latestAlignmentFrame);
  latestAlignmentFrame = undefined;
}

function observeChartLayout() {
  const scroller = chartScroller.value;
  if (!scroller) return;

  chartLayoutObserver?.disconnect();
  chartLayoutObserver = new ResizeObserver(() => {
    if (!props.loading && !chartInteractionStarted) void scrollToLatestContributions();
  });
  chartLayoutObserver.observe(scroller);
  for (const child of scroller.children) chartLayoutObserver.observe(child);
}

async function scrollToLatestContributions() {
  await nextTick();
  cancelLatestAlignment();
  latestAlignmentFrame = requestAnimationFrame(() => {
    latestAlignmentFrame = requestAnimationFrame(() => {
      latestAlignmentFrame = undefined;
      const scroller = chartScroller.value;
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
      scroller.scrollLeft = scroller.scrollWidth;
    });
  });
}

onMounted(() => {
  void scrollToLatestContributions();
  const scroller = chartScroller.value;
  if (!scroller || !chartContent.value) return;
  detachScroll = attachEdgeSpringScroll(scroller, chartContent.value, {
    onPress: startChartInteraction,
    onDragStart: dismiss,
  });
  observeChartLayout();
  chartContentObserver = new MutationObserver(() => {
    observeChartLayout();
    if (!props.loading && !chartInteractionStarted) void scrollToLatestContributions();
  });
  chartContentObserver.observe(scroller, { childList: true, subtree: true });
});
watch(
  [
    () => props.loading,
    () => props.contributions.days.length,
    () => props.contributions.days.at(-1)?.date,
    () => columnCount.value,
  ],
  ([loading]) => {
    dismiss();
    if (loading) chartInteractionStarted = false;
    void scrollToLatestContributions();
  },
  { flush: 'post' },
);

onBeforeUnmount(() => {
  detachScroll?.();
  cancelLatestAlignment();
  chartContentObserver?.disconnect();
  chartLayoutObserver?.disconnect();
});
</script>

<template>
  <UiCard surface="glass-elevated" class="contribution-card">
    <div class="contribution-card__header">
      <div class="contribution-card__header-main" data-neoverse-content-reveal>
        <h2>{{ t('pulse.landscape.title') }}</h2>
        <span v-if="loading && contributions.scope === 'unavailable'" aria-hidden="true">
          <UiSkeleton variant="text" width="var(--neoverse-space-24)" />
        </span>
        <span v-else>{{ scopeLabel }}</span>
      </div>
      <span class="contribution-card__legend contribution-card__legend--header" aria-hidden="true">
        {{ t('pulse.landscape.less') }}
        <i v-for="level in 5" :key="`h-${level}`" :class="`level-${level - 1}`" />
        {{ t('pulse.landscape.more') }}
      </span>
    </div>

    <div class="contribution-card__body">
      <div class="contribution-card__chart-port">
        <section
          ref="chartScroller"
          class="contribution-card__chart"
          :aria-label="t('pulse.landscape.gridAria')"
          :tabindex="cells.length && !loading ? 0 : undefined"
          @focusin="startChartInteraction"
        >
          <div class="contribution-card__chart-content">
            <div ref="chartContent" class="loading-swap" data-neoverse-content-reveal>
              <Transition name="nv">
                <div v-if="loading" key="loading" v-bind="presence('fade')" class="contribution-card__loading-chart" aria-hidden="true">
                  <UiSkeleton class="contribution-card__chart-placeholder" variant="rect" />
                  <span class="contribution-card__legend contribution-card__legend--chart">
                    {{ t('pulse.landscape.less') }}
                    <i v-for="level in 5" :key="level" :class="`level-${level - 1}`" />
                    {{ t('pulse.landscape.more') }}
                  </span>
                </div>
                <div
                  v-else-if="cells.length"
                  key="data"
                  v-bind="presence('fade')"
                  class="contribution-card__data-chart"
                  :style="{ '--contribution-columns': String(columnCount) }"
                >
                  <div class="contribution-card__months" aria-hidden="true">
                    <span
                      v-for="month in months"
                      :key="month.key"
                      :class="{ 'is-trailing': month.column === columnCount }"
                      :style="{ '--month-column': String(month.column) }"
                    >{{ month.label }}</span>
                  </div>
                  <div class="contribution-grid">
                    <template v-for="(day, index) in cells" :key="day?.date ?? `blank-${index}`">
                      <button
                        v-if="day"
                        type="button"
                        class="contribution-day"
                        :class="`level-${day.level}`"
                        :data-date="day.date"
                        :aria-label="dayLabel(day)"
                        :data-cell-index="index"
                        v-bind="triggerProps"
                      />
                      <span v-else class="contribution-day is-blank" aria-hidden="true" />
                    </template>
                  </div>
                  <span class="contribution-card__legend contribution-card__legend--chart" aria-hidden="true">
                    {{ t('pulse.landscape.less') }}
                    <i v-for="level in 5" :key="level" :class="`level-${level - 1}`" />
                    {{ t('pulse.landscape.more') }}
                  </span>
                </div>
                <UiEmptyState
                  v-else
                  key="empty"
                  v-bind="presence('fade')"
                  class="contribution-card__empty"
                  variant="compact"
                  :title="t('pulse.landscape.empty')"
                />
              </Transition>
            </div>
          </div>
        </section>
        <UiScrollbar :target="chartScroller" orientation="horizontal" />
      </div>

      <dl class="contribution-stats" data-neoverse-content-reveal>
        <div>
          <dt>{{ t('pulse.stats.contributions') }}</dt>
          <Transition name="nv">
          <dd v-if="loading" key="loading" v-bind="presence('fade')"><UiSkeleton variant="title" width="4rem" height="var(--pulse-stat-skeleton-height)" /></dd>
          <dd v-else key="data" v-bind="presence('fade')">{{ contributions.scope === 'unavailable' ? '—' : contributions.total.toLocaleString(locale) }}</dd>
          </Transition>
        </div>
        <div>
          <dt>{{ t('pulse.stats.streak') }}</dt>
          <Transition name="nv">
          <dd v-if="loading" key="loading" v-bind="presence('fade')"><UiSkeleton variant="title" width="3rem" height="var(--pulse-stat-skeleton-height)" /></dd>
          <dd v-else key="data" v-bind="presence('fade')">{{ contributions.scope === 'unavailable' ? '—' : t('pulse.stats.days', { count: contributions.longestStreak }) }}</dd>
          </Transition>
        </div>
        <div>
          <dt>{{ t('pulse.stats.range') }}</dt>
          <Transition name="nv">
          <dd v-if="loading" key="loading" v-bind="presence('fade')"><UiSkeleton variant="title" width="5rem" height="var(--pulse-stat-skeleton-height)" /></dd>
          <dd v-else key="data" v-bind="presence('fade')">{{ scopeLabel }}</dd>
          </Transition>
        </div>
      </dl>
    </div>

    <Teleport to="body">
      <UiTooltipSurface v-if="activeDay" v-bind="tooltipProps" variant="accent">
        <div :key="activeDay.date" v-bind="presence('veil')" class="nv-appear">
          {{ dayLabel(activeDay) }}
        </div>
      </UiTooltipSurface>
    </Teleport>
  </UiCard>
</template>

<style scoped>
/* 一屏压缩：日历格缩小、统计改横排三列、去掉大 min-height。宽容器时统计竖排到热力图右侧。 */
.contribution-card { position: relative; container: contribution-card / inline-size; padding: clamp(0.85rem, 1.6vw, 1.35rem); }
.contribution-card__header { display: flex; align-items: flex-end; justify-content: space-between; gap: 0.6rem 1.2rem; flex-wrap: wrap; }
.contribution-card__header-main { min-width: 0; }
.contribution-card__header h2 { margin: 0; color: var(--text-primary); font-size: var(--text-card-title); font-weight: var(--weight-bold); letter-spacing: -0.04em; }
.contribution-card__header-main > span { display: block; margin-top: 0.22rem; color: var(--text-muted); font-size: var(--text-sm); }
.contribution-card__legend { display: flex; align-items: center; gap: 0.28rem; color: var(--text-muted); font-size: var(--text-xs); white-space: nowrap; }
.contribution-card__legend--chart { justify-content: flex-end; margin-top: 0.5rem; }
.contribution-card__legend--header { display: none; align-self: center; margin-top: 0; }
/* 圆角封顶 25%：格子缩到 ~11px 以下时 --radius-xs(0.35rem) 超过半边长，四角弧线重叠退化成纯圆。 */
.contribution-card__legend i { width: clamp(0.62rem, 0.8vw, 0.8rem); height: clamp(0.62rem, 0.8vw, 0.8rem); border-radius: min(var(--radius-xs), 25%); }
.level-0 { background: color-mix(in srgb, var(--text-muted) 18%, var(--background-secondary)); }
.level-1 { background: color-mix(in srgb, var(--accent-secondary) 24%, var(--background-secondary)); }
.level-2 { background: color-mix(in srgb, var(--accent-secondary) 46%, var(--background-secondary)); }
.level-3 { background: color-mix(in srgb, var(--accent-secondary) 66%, var(--accent-primary)); }
.level-4 { background: color-mix(in srgb, var(--accent-primary) 78%, var(--accent-secondary)); }
.contribution-card__body { display: grid; grid-template-columns: minmax(0, 1fr); gap: clamp(0.7rem, 1.4vw, 1.1rem); margin-top: clamp(0.7rem, 1.4vw, 1.05rem); }
.contribution-card__chart-port { position: relative; display: grid; min-width: 0; }
.contribution-card__chart { container-type: inline-size; display: grid; min-width: 0; align-content: center; overflow-x: auto; overflow-y: hidden; padding: 0.2rem 0 0.4rem; overscroll-behavior-x: contain; touch-action: pan-y; user-select: none; }
/* Keep the scroll extent fixed while only the clipped inner content rebounds. */
.contribution-card__chart-content { --pulse-heatmap-cell-size: clamp(0.68rem, calc((100cqi - 52 * var(--pulse-heatmap-cell-gap) - 1px) / 53), 0.98rem); display: grid; width: max-content; min-width: 100%; overflow: clip; }
/* 热力图单格尺寸有上限，不再让少量周数通过 1fr 撑满整行；
   全年数据保持接近原有密度，recent 降级态则按真实周数右对齐，窄屏继续横向滚动。 */
.contribution-card__months, .contribution-grid { --contribution-gap: var(--pulse-heatmap-cell-gap); --contribution-cell-size: var(--pulse-heatmap-cell-size); }
.contribution-card__data-chart { min-width: calc(var(--contribution-columns) * var(--pulse-heatmap-cell-size) + (var(--contribution-columns) - 1) * var(--pulse-heatmap-cell-gap)); }
.contribution-card__months { display: grid; grid-template-columns: repeat(var(--contribution-columns), var(--contribution-cell-size)); justify-content: end; column-gap: var(--contribution-gap); margin: 0 0 0.45rem; color: var(--text-muted); font-size: var(--text-xs); }
.contribution-card__months span { grid-column: var(--month-column); white-space: nowrap; }
/* 末列月份标签从最后一列起笔，文字比单格宽，超出的部分会被 chart-content 的 overflow: clip 截掉（"11月" 只剩 "11"）。
   让它按内容宽度贴住网格右边缘，标签完整可见且不改变列宽。 */
.contribution-card__months span.is-trailing { width: max-content; justify-self: end; margin-inline-end: 1px; }
.contribution-grid { display: grid; grid-auto-flow: column; grid-template-columns: repeat(var(--contribution-columns), var(--contribution-cell-size)); grid-template-rows: repeat(7, auto); justify-content: end; gap: var(--contribution-gap); }
@container contribution-card (max-width: 40rem) {
  .contribution-card__legend--header { display: flex; }
  .contribution-card__legend--chart { display: none; }
  /* The legend no longer separates the last row of buttons from the scrollbar. */
  .contribution-card__data-chart {
    padding-block-end: calc(var(--neoverse-scrollbar-overlay-inset-inline) + var(--neoverse-scrollbar-immersive-size));
  }
}
.contribution-card__loading-chart { display: grid; min-width: 0; align-content: center; }
.contribution-card__chart-placeholder { height: calc(7 * var(--pulse-heatmap-cell-size) + 6 * var(--pulse-heatmap-cell-gap)); }
.contribution-card__loading-chart > .contribution-card__legend--chart { margin-top: 0.5rem; }
.contribution-day { display: block; aspect-ratio: 1; border: 0; border-radius: min(var(--radius-xs), 25%); padding: 0; cursor: pointer; transition: filter var(--motion-fast) var(--motion-ease-standard), box-shadow var(--motion-fast) var(--motion-ease-standard), transform var(--motion-fast) var(--motion-ease-standard); }
.contribution-day:hover { filter: brightness(1.12); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 48%, transparent); transform: translateY(-1px); }
.contribution-day.is-blank { visibility: hidden; cursor: default; }
.contribution-card__empty { min-height: 7rem; justify-content: center; }
/* 统计横排三列：取代原右侧纵向 16.5rem 的高柱。 */
.contribution-stats { --pulse-stat-skeleton-height: var(--text-stat); display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; margin: 0; }
.contribution-stats div { position: relative; display: grid; align-content: center; border-top: 1px solid var(--border-subtle); border-right: 1px solid var(--border-subtle); padding: 0.55rem 0.9rem; }
.contribution-stats div:first-child { border-top: 0; }
.contribution-stats div:last-child { border-right: 0; }
.contribution-stats dt { color: var(--text-muted); font-size: var(--text-sm); font-weight: var(--weight-semibold); }
.contribution-stats dd { grid-area: 2 / 1; margin: 0.18rem 0 0; color: var(--text-primary); font-size: var(--text-stat); font-weight: var(--weight-display); letter-spacing: -0.05em; line-height: 1; }
/* The leaving value must not hold the statistics row open until fade-out ends. */
.contribution-stats dd.nv-leave-active { position: absolute; inset: 0; overflow: hidden; }
.contribution-stats div:last-child dd { color: var(--accent-primary); font-size: var(--text-stat-sm); letter-spacing: -0.03em; }
/* 容器够宽时：统计竖排到热力图右侧，避免下方大片留白。 */
@container contribution-card (min-width: 56rem) {
  .contribution-card__body { grid-template-columns: minmax(0, 1fr) auto; align-items: stretch; }
  .contribution-stats { display: flex; min-width: 10.5rem; flex-direction: column; justify-content: center; border-left: 1px solid var(--border-subtle); }
  .contribution-stats div { border-top: 0; border-right: 0; padding: 0.6rem 0 0.6rem 1.1rem; }
  .contribution-stats div + div { border-top: 1px solid var(--border-subtle); }
}
@media (min-width: 981px) and (min-height: 640px) {
  .contribution-card {

    padding: 0.95rem clamp(1rem, 1.6vw, 1.3rem);
  }
  .contribution-card__header-main {
    display: flex;
    align-items: baseline;
    gap: 0.65rem;
  }
  .contribution-card__header-main > span {
    margin-top: 0;
  }
  .contribution-card__body {
    gap: clamp(0.65rem, 1.3vw, 1rem);
    margin-top: 0.65rem;
  }
  .contribution-card__chart {
    padding: 0.1rem 0 0.25rem;
  }
  .contribution-card__legend--chart,
  .contribution-card__loading-chart > .contribution-card__legend--chart {
    margin-top: 0.4rem;
  }
  .contribution-stats div {
    padding-block: 0.48rem;
  }
}
@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .contribution-card {

    padding: 0.72rem 1rem;
  }
  .contribution-card__body {
    margin-top: 0.45rem;
  }
  .contribution-stats div {
    padding-block: 0.36rem;
  }
}
@media (max-width: 600px) {
  .contribution-stats { --pulse-stat-skeleton-height: var(--text-card-title-narrow); }
  .contribution-stats div { padding: 0.5rem 0.5rem; }
  .contribution-stats dd { font-size: var(--text-card-title-narrow); }
}
</style>
