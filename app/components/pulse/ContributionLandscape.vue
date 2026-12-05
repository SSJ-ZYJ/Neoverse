<script setup lang="ts">
import { presence, UiCard, UiEmptyState, UiSkeleton, UiTooltipSurface } from '@neoverse-ui/vue';
import type { CSSProperties } from 'vue';
import type { GithubPulse } from '#shared/types/github';

const props = defineProps<{ contributions: GithubPulse['contributions']; loading: boolean }>();
const { t, locale } = useI18n();
type ContributionDay = GithubPulse['contributions']['days'][number];
type DayTooltip = { day: ContributionDay; trigger: HTMLElement; style: CSSProperties };
type ChartPointerAxis = 'pending' | 'horizontal' | 'vertical';
type ChartPointerSession = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTimestamp: number;
  startScrollLeft: number;
  velocity: number;
  axis: ChartPointerAxis;
  dragged: boolean;
};

const CHART_DRAG_THRESHOLD = 6;
const CHART_MIN_INERTIA_VELOCITY = 0.02;
const CHART_EDGE_OFFSET_EPSILON = 0.2;
const CHART_SPRING_VELOCITY_EPSILON = 0.02;
const CHART_MOTION_DEFAULTS = {
  edgeResistance: 0.28,
  edgeMax: 52,
  inertiaFriction: 0.92,
  springFrequency: 0.012,
};

const activeTooltip = shallowRef<DayTooltip | null>(null);
const chartScroller = ref<HTMLElement | null>(null);
const chartEdgeOffset = ref(0);
const chartScrollerStyle = computed(() => ({
  '--contribution-edge-offset': `${String(chartEdgeOffset.value)}px`,
}));
let chartPointerSession: ChartPointerSession | null = null;
let chartMotionFrame: number | undefined;
let latestAlignmentFrame: number | undefined;
let suppressChartClickUntil = 0;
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

function positionDayTooltip(day: ContributionDay, trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const chart = chartScroller.value?.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const viewportWidth = document.documentElement.clientWidth;
  if (
    !chart ||
    x < Math.max(0, chart.left) ||
    x > Math.min(viewportWidth, chart.right) ||
    rect.bottom <= 0 ||
    rect.top >= window.innerHeight
  ) {
    clearDayTooltip();
    return;
  }

  activeTooltip.value = {
    day,
    trigger,
    style: {
      '--contribution-tooltip-x': `${x}px`,
      '--contribution-tooltip-right': `${viewportWidth - x}px`,
      top: `${rect.top}px`,
    },
  };
}

function showDayTooltip(day: ContributionDay, event: Event) {
  const trigger = event.currentTarget;
  if (!(trigger instanceof HTMLElement)) return;
  if (event.type === 'focus') {
    chartInteractionStarted = true;
    cancelLatestAlignment();
  }
  positionDayTooltip(day, trigger);
}

function clearDayTooltip() {
  activeTooltip.value = null;
}

function hideDayTooltip(event: Event) {
  if (!activeTooltip.value || activeTooltip.value.trigger !== event.currentTarget) return;
  if (event.type === 'mouseleave' && event.currentTarget === document.activeElement) return;
  clearDayTooltip();
}

function onTooltipScroll() {
  const tooltip = activeTooltip.value;
  if (!tooltip) return;
  if (tooltip.trigger.matches(':focus-visible')) {
    positionDayTooltip(tooltip.day, tooltip.trigger);
  } else {
    clearDayTooltip();
  }
}

function getChartMaxScroll(scroller: HTMLElement) {
  return Math.max(0, scroller.scrollWidth - scroller.clientWidth);
}

function readChartMotionToken(name: string, fallback: number) {
  const scroller = chartScroller.value;
  if (!scroller) return fallback;
  const value = Number.parseFloat(getComputedStyle(scroller).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

function getChartMotionConfig() {
  return {
    edgeResistance: readChartMotionToken('--pulse-heatmap-edge-resistance', CHART_MOTION_DEFAULTS.edgeResistance),
    edgeMax: readChartMotionToken('--pulse-heatmap-edge-max-px', CHART_MOTION_DEFAULTS.edgeMax),
    inertiaFriction: readChartMotionToken('--pulse-heatmap-inertia-friction', CHART_MOTION_DEFAULTS.inertiaFriction),
    springFrequency: readChartMotionToken('--pulse-heatmap-spring-frequency', CHART_MOTION_DEFAULTS.springFrequency),
  };
}

function getResistedChartOffset(distance: number, motion: ReturnType<typeof getChartMotionConfig>) {
  const offset = distance * motion.edgeResistance;
  return offset / (1 + Math.abs(offset) / motion.edgeMax);
}

function getChartEdgeVelocity(scrollVelocity: number, offset: number, motion: ReturnType<typeof getChartMotionConfig>) {
  // Differentiate the resistance curve so release preserves the content's velocity.
  return -scrollVelocity * motion.edgeResistance * (1 - Math.abs(offset) / motion.edgeMax) ** 2;
}

function setChartEdgeOffset(offset: number, maxOffset = getChartMotionConfig().edgeMax) {
  chartEdgeOffset.value = Math.min(maxOffset, Math.max(-maxOffset, offset));
}

function cancelChartMotion() {
  if (chartMotionFrame === undefined) return;
  cancelAnimationFrame(chartMotionFrame);
  chartMotionFrame = undefined;
}

function cancelLatestAlignment() {
  if (latestAlignmentFrame === undefined) return;
  cancelAnimationFrame(latestAlignmentFrame);
  latestAlignmentFrame = undefined;
}

function startChartEdgeSpring(initialOffset: number, initialVelocity = 0) {
  if (!chartScroller.value) return;

  const motion = getChartMotionConfig();
  cancelChartMotion();
  const startedAt = performance.now();
  const springTerm = initialVelocity + motion.springFrequency * initialOffset;

  const step = (timestamp: number) => {
    // Exact critically damped motion: continuous velocity, no oscillation,
    // and the same return curve regardless of refresh rate or dropped frames.
    const elapsed = Math.max(0, timestamp - startedAt);
    const decay = Math.exp(-motion.springFrequency * elapsed);
    const position = (initialOffset + springTerm * elapsed) * decay;
    const velocity = (initialVelocity - motion.springFrequency * springTerm * elapsed) * decay;
    setChartEdgeOffset(position, motion.edgeMax);

    if (Math.abs(position) <= CHART_EDGE_OFFSET_EPSILON && Math.abs(velocity) <= CHART_SPRING_VELOCITY_EPSILON) {
      setChartEdgeOffset(0, motion.edgeMax);
      chartMotionFrame = undefined;
      return;
    }
    chartMotionFrame = requestAnimationFrame(step);
  };

  setChartEdgeOffset(initialOffset, motion.edgeMax);
  chartMotionFrame = requestAnimationFrame(step);
}

function startChartInertia(initialVelocity: number) {
  const scroller = chartScroller.value;
  if (!scroller || Math.abs(initialVelocity) < CHART_MIN_INERTIA_VELOCITY) {
    setChartEdgeOffset(0);
    return;
  }

  const motion = getChartMotionConfig();
  cancelChartMotion();
  let velocity = initialVelocity;
  let lastTimestamp = performance.now();

  const step = (timestamp: number) => {
    const elapsed = Math.min(32, Math.max(1, timestamp - lastTimestamp));
    lastTimestamp = timestamp;
    velocity *= motion.inertiaFriction ** (elapsed / 16);
    const maxScroll = getChartMaxScroll(scroller);
    const nextScrollLeft = scroller.scrollLeft + velocity * elapsed;

    if (nextScrollLeft < 0 || nextScrollLeft > maxScroll) {
      const boundary = nextScrollLeft < 0 ? 0 : maxScroll;
      const offset = getResistedChartOffset(boundary - nextScrollLeft, motion);
      scroller.scrollLeft = boundary;
      startChartEdgeSpring(offset, getChartEdgeVelocity(velocity, offset, motion));
      return;
    }

    scroller.scrollLeft = nextScrollLeft;
    if (Math.abs(velocity) < CHART_MIN_INERTIA_VELOCITY) {
      chartMotionFrame = undefined;
      return;
    }
    chartMotionFrame = requestAnimationFrame(step);
  };

  chartMotionFrame = requestAnimationFrame(step);
}

function setChartDragPosition(rawScrollLeft: number) {
  const scroller = chartScroller.value;
  if (!scroller) return;

  const maxScroll = getChartMaxScroll(scroller);
  const motion = getChartMotionConfig();
  if (rawScrollLeft < 0) {
    scroller.scrollLeft = 0;
    setChartEdgeOffset(getResistedChartOffset(-rawScrollLeft, motion), motion.edgeMax);
    return;
  }
  if (rawScrollLeft > maxScroll) {
    scroller.scrollLeft = maxScroll;
    setChartEdgeOffset(getResistedChartOffset(maxScroll - rawScrollLeft, motion), motion.edgeMax);
    return;
  }

  scroller.scrollLeft = rawScrollLeft;
  setChartEdgeOffset(0, motion.edgeMax);
}

function releaseChartPointer(event: PointerEvent) {
  const scroller = chartScroller.value;
  if (scroller?.hasPointerCapture(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
}

function onChartPointerDown(event: PointerEvent) {
  const scroller = chartScroller.value;
  if (!scroller || getChartMaxScroll(scroller) <= 0 || (event.pointerType === 'mouse' && event.button !== 0)) return;

  chartInteractionStarted = true;
  cancelLatestAlignment();
  cancelChartMotion();
  const motion = getChartMotionConfig();
  const offset = chartEdgeOffset.value;
  const edgeDistance = offset / Math.max(0.01, 1 - Math.abs(offset) / motion.edgeMax) / motion.edgeResistance;
  chartPointerSession = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    lastX: event.clientX,
    lastTimestamp: performance.now(),
    startScrollLeft: scroller.scrollLeft - edgeDistance,
    velocity: 0,
    axis: 'pending',
    dragged: false,
  };
  scroller.setPointerCapture(event.pointerId);
}

function onChartPointerMove(event: PointerEvent) {
  const scroller = chartScroller.value;
  const session = chartPointerSession;
  if (!scroller || !session || event.pointerId !== session.pointerId) return;

  const deltaX = event.clientX - session.startX;
  const deltaY = event.clientY - session.startY;
  if (session.axis === 'pending') {
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < CHART_DRAG_THRESHOLD) return;
    if (Math.abs(deltaY) > Math.abs(deltaX) * 1.15) {
      session.axis = 'vertical';
      releaseChartPointer(event);
      chartPointerSession = null;
      return;
    }
    session.axis = 'horizontal';
    clearDayTooltip();
  }
  if (session.axis !== 'horizontal') return;

  event.preventDefault();
  const timestamp = performance.now();
  const elapsed = Math.min(64, Math.max(1, timestamp - session.lastTimestamp));
  const scrollDelta = -(event.clientX - session.lastX);
  const instantVelocity = scrollDelta / elapsed;
  session.velocity = session.velocity * 0.7 + instantVelocity * 0.3;
  session.lastX = event.clientX;
  session.lastTimestamp = timestamp;
  session.dragged = true;
  setChartDragPosition(session.startScrollLeft - deltaX);
}

function finishChartPointer(event: PointerEvent, cancelled = false) {
  const session = chartPointerSession;
  if (!session || event.pointerId !== session.pointerId) return;

  releaseChartPointer(event);
  chartPointerSession = null;
  if (session.axis !== 'horizontal') {
    setChartEdgeOffset(0);
    return;
  }

  if (session.dragged) suppressChartClickUntil = performance.now() + 180;
  const edgeOffset = chartEdgeOffset.value;
  const motion = getChartMotionConfig();
  if (Math.abs(edgeOffset) > CHART_EDGE_OFFSET_EPSILON) {
    const releaseVelocity = session.velocity * Math.exp(-(performance.now() - session.lastTimestamp) / 64);
    startChartEdgeSpring(edgeOffset, cancelled ? 0 : getChartEdgeVelocity(releaseVelocity, edgeOffset, motion));
    return;
  }
  if (cancelled) {
    setChartEdgeOffset(0);
    return;
  }
  startChartInertia(session.velocity);
}

function onChartPointerUp(event: PointerEvent) {
  finishChartPointer(event);
}

function onChartPointerCancel(event: PointerEvent) {
  finishChartPointer(event, true);
}

function onChartClick(event: MouseEvent) {
  if (performance.now() >= suppressChartClickUntil) return;
  suppressChartClickUntil = 0;
  event.preventDefault();
  event.stopPropagation();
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
  // The tooltip samples the composited page from a body portal, outside the
  // card's backdrop/paint containment. Its coordinates are viewport-relative.
  window.addEventListener('scroll', onTooltipScroll, true);
  window.addEventListener('resize', clearDayTooltip);
  void scrollToLatestContributions();
  const scroller = chartScroller.value;
  if (!scroller) return;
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
    clearDayTooltip();
    if (loading) chartInteractionStarted = false;
    void scrollToLatestContributions();
  },
  { flush: 'post' },
);

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onTooltipScroll, true);
  window.removeEventListener('resize', clearDayTooltip);
  cancelChartMotion();
  cancelLatestAlignment();
  chartContentObserver?.disconnect();
  chartLayoutObserver?.disconnect();
});
</script>

<template>
  <UiCard surface="glass-elevated" class="contribution-card">
    <div class="contribution-card__header">
      <div class="contribution-card__header-main">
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
      <div
        ref="chartScroller"
        class="contribution-card__chart scrollbar-immersive"
        :style="chartScrollerStyle"
        @click="onChartClick"
        @pointerdown="onChartPointerDown"
        @pointermove="onChartPointerMove"
        @pointerup="onChartPointerUp"
        @pointercancel="onChartPointerCancel"
      >
        <div class="contribution-card__chart-content">
        <div class="loading-swap">
        <Transition
          name="nv"
          @before-leave="($event as HTMLElement).inert = true"
          @before-enter="($event as HTMLElement).inert = false"
        >
          <div v-if="loading" key="loading" v-bind="presence('fade')" class="contribution-card__loading-chart" aria-hidden="true">
            <div class="contribution-card__skeleton-grid">
              <UiSkeleton
                v-for="cell in 371"
                :key="cell"
                variant="rect"
                effect="none"
                radius="min(var(--radius-xs), 25%)"
                class="contribution-card__skeleton-cell"
              />
            </div>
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
          <div
            class="contribution-card__months"
            :style="{ '--contribution-columns': String(columnCount) }"
            aria-hidden="true"
          >
            <span
              v-for="month in months"
              :key="month.key"
              :class="{ 'is-trailing': month.column === columnCount }"
              :style="{ '--month-column': String(month.column) }"
            >{{ month.label }}</span>
          </div>
          <div
            class="contribution-grid"
            :style="{ '--contribution-columns': String(columnCount) }"
            :aria-label="t('pulse.landscape.gridAria')"
          >
            <template v-for="(day, index) in cells" :key="day?.date ?? `blank-${index}`">
              <button
                v-if="day"
                type="button"
                class="contribution-day"
                :class="`level-${day.level}`"
                :data-date="day.date"
                :aria-label="dayLabel(day)"
                @mouseenter="showDayTooltip(day, $event)"
                @mouseleave="hideDayTooltip"
                @focus="showDayTooltip(day, $event)"
                @blur="hideDayTooltip"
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
      </div>

      <dl class="contribution-stats">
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
      <UiTooltipSurface
        v-if="activeTooltip"
        class="contribution-tooltip"
        :style="activeTooltip.style"
        variant="accent"
        aria-hidden="true"
      >
        <div :key="activeTooltip.day.date" v-bind="presence('veil')" class="nv-appear">
          {{ dayLabel(activeTooltip.day) }}
        </div>
      </UiTooltipSurface>
    </Teleport>
  </UiCard>
</template>

<style scoped>
/* 一屏压缩：日历格缩小、统计改横排三列、去掉大 min-height。宽容器时统计竖排到热力图右侧。 */
.contribution-card { position: relative; container: contribution-card / inline-size; contain: paint; transform: translateZ(0); padding: clamp(0.85rem, 1.6vw, 1.35rem); }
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
.contribution-card__chart { container-type: inline-size; display: grid; min-width: 0; align-content: center; overflow-x: auto; overflow-y: hidden; padding: 0.2rem 0 0.4rem; scroll-behavior: auto; -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; touch-action: pan-y; user-select: none; contain: paint; }
/* Keep the scroll extent fixed while only the clipped inner content rebounds. */
.contribution-card__chart-content { --pulse-heatmap-cell-size: clamp(0.68rem, calc((100cqi - 52 * var(--pulse-heatmap-cell-gap) - 1px) / 53), 0.98rem); display: grid; width: max-content; min-width: 100%; overflow: clip; }
.contribution-card__chart-content > .loading-swap { transform: translate3d(var(--contribution-edge-offset, 0px), 0, 0); }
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
}
.contribution-card__loading-chart { --contribution-columns: 53; --contribution-gap: var(--pulse-heatmap-cell-gap); --contribution-cell-size: var(--pulse-heatmap-cell-size); --contribution-grid-width: calc(var(--contribution-columns) * var(--contribution-cell-size) + (var(--contribution-columns) - 1) * var(--contribution-gap)); display: grid; min-width: 0; align-content: center; gap: 0; }
/* 容器保持透明，只显示互相分离的静态格子；避免背景填满间隙后黏成灰色整块。 */
.contribution-card__skeleton-grid { display: grid; width: 100%; min-width: var(--contribution-grid-width); grid-auto-flow: column; grid-template-columns: repeat(var(--contribution-columns), var(--contribution-cell-size)); grid-template-rows: repeat(7, auto); justify-content: end; gap: var(--contribution-gap); }
.contribution-card__skeleton-cell { min-width: 0; height: auto; aspect-ratio: 1; }
.contribution-card__loading-chart > .contribution-card__legend--chart { margin-top: 0.5rem; }
.contribution-day { display: block; aspect-ratio: 1; border: 0; border-radius: min(var(--radius-xs), 25%); padding: 0; cursor: pointer; transition: filter var(--motion-fast) var(--motion-ease-standard), box-shadow var(--motion-fast) var(--motion-ease-standard), transform var(--motion-fast) var(--motion-ease-standard); }
.contribution-day:hover { filter: brightness(1.12); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-primary) 48%, transparent); transform: translateY(-1px); }
.contribution-day:focus-visible { outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring); outline-offset: var(--neoverse-focus-ring-offset); }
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
.contribution-tooltip {
  --contribution-tooltip-gutter: var(--neoverse-space-2);
  --contribution-tooltip-inset: calc(var(--neoverse-tooltip-radius) + var(--neoverse-tooltip-arrow-size));
  /* Shift only as far as the viewport requires; the pointer offsets by the same amount. */
  --contribution-tooltip-anchor: clamp(
    calc(100% - var(--contribution-tooltip-right) + var(--contribution-tooltip-gutter)),
    50%,
    calc(var(--contribution-tooltip-x) - var(--contribution-tooltip-gutter))
  );
  --ui-tooltip-arrow-left: clamp(
    var(--contribution-tooltip-inset),
    var(--contribution-tooltip-anchor),
    calc(100% - var(--contribution-tooltip-inset))
  );
  position: fixed;
  left: var(--contribution-tooltip-x);
  z-index: var(--neoverse-layout-layer-overlay);
  inline-size: max-content;
  max-inline-size: calc(100% - 2 * var(--contribution-tooltip-gutter));
  overflow-wrap: anywhere;
  pointer-events: none;
  transform: translate(
    calc(-1 * var(--contribution-tooltip-anchor)),
    calc(-100% + var(--neoverse-tooltip-arrow-offset) - var(--neoverse-space-1))
  );
}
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
