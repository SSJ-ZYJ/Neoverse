<script setup lang="ts">
import { focusElement } from '@neoverse-ui/overlay-runtime';
import { UiBadge, UiCard } from '@neoverse-ui/vue';
import type { Component } from 'vue';
import { FOCUS_DOMAINS } from '#shared/constants';
import IconLucideBot from '~icons/lucide/bot';
import IconLucideCompass from '~icons/lucide/compass';
import IconLucideCrosshair from '~icons/lucide/crosshair';
import IconLucideLayers from '~icons/lucide/layers';
import IconLucideOrbit from '~icons/lucide/orbit';
import IconLucideUserPlus from '~icons/lucide/user-plus';

type FocusDomainId = (typeof FOCUS_DOMAINS)[number]['id'];
type CalloutSide = 'left' | 'right';

const { t, tm, rt } = useI18n();
const translate = t as (key: string) => string;
const translateMessage = rt as (message: unknown) => string;

/* 领域图标（Lucide 统一风格，24×24 stroke）。 */
const DOMAIN_ICONS: Record<FocusDomainId, Component> = {
  foundations: IconLucideLayers,
  'open-source': IconLucideUserPlus,
  'agentic-development': IconLucideBot,
};

const DOMAIN_BADGE_VARIANTS = {
  ice: 'info',
  mint: 'success',
  violet: 'neutral',
} as const;

/* 成长阶段（Journey）：探索 → 学习 → 开发 → 应用。
   4 条同心星轨由外向内分别对应这 4 个真实阶段，不显示完成度百分比。 */
const STAGE_ORDER = ['exploring', 'learning', 'building', 'applying'] as const;

const ORBIT_VIEWBOX = {
  width: 600,
  height: 428,
  cx: 300,
  cy: 214,
} as const;

const STAGE_RADII = [168, 128, 88, 48] as const;

const DOMAIN_ORBIT_LAYOUT: Record<
  FocusDomainId,
  {
    angleDeg: number;
    side: CalloutSide;
    arcSpanDeg: number;
    satellites: readonly [readonly [number, number], readonly [number, number]];
  }
> = {
  foundations: {
    angleDeg: 205,
    side: 'left',
    arcSpanDeg: 68,
    satellites: [
      [154, 224],
      [148, 236],
    ],
  },
  'open-source': {
    angleDeg: 22,
    side: 'right',
    arcSpanDeg: 74,
    satellites: [
      [118, 52],
      [106, 68],
    ],
  },
  'agentic-development': {
    angleDeg: 132,
    side: 'left',
    arcSpanDeg: 60,
    satellites: [
      [182, 108],
      [164, 98],
    ],
  },
};

function polarPoint(radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Number((ORBIT_VIEWBOX.cx + radius * Math.cos(rad)).toFixed(2)),
    y: Number((ORBIT_VIEWBOX.cy + radius * Math.sin(rad)).toFixed(2)),
  };
}

function describeDirectionalArc(radius: number, fromDeg: number, toDeg: number, sweepFlag: 0 | 1) {
  const start = polarPoint(radius, fromDeg);
  const end = polarPoint(radius, toDeg);
  return {
    start,
    end,
    path: `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 ${sweepFlag} ${end.x} ${end.y}`,
  };
}

const dialTicks = Array.from({ length: 72 }, (_, index) => {
  const angleDeg = index * 5;
  const isMajor = index % 6 === 0;
  const isMedium = !isMajor && index % 3 === 0;
  const innerRadius = isMajor ? 175 : isMedium ? 177 : 179;
  const outerRadius = isMajor ? 186 : isMedium ? 184 : 183;
  const p1 = polarPoint(innerRadius, angleDeg);
  const p2 = polarPoint(outerRadius, angleDeg);
  return {
    index,
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
    tier: isMajor ? 'major' : isMedium ? 'medium' : 'minor',
  };
});

const stageLabels = computed(() => {
  const raw: unknown = tm('focus.stages');
  return Array.isArray(raw) ? raw.map((item: unknown) => translateMessage(item)) : [];
});

const stageMarkers = computed(() =>
  STAGE_ORDER.map((stage, index) => {
    const radius = STAGE_RADII[index] ?? STAGE_RADII[0];
    return {
      key: stage,
      index,
      radius,
      label: stageLabels.value[index] ?? '',
      topPercent: `${(((ORBIT_VIEWBOX.cy - radius) / ORBIT_VIEWBOX.height) * 100).toFixed(3)}%`,
    };
  }),
);

const domains = computed(() =>
  FOCUS_DOMAINS.map((domain) => {
    const rawItems: unknown = tm(`focus.domains.${domain.id}.items`);
    const items = Array.isArray(rawItems) ? rawItems.map((item: unknown) => translateMessage(item)) : [];
    const stageIndex = STAGE_ORDER.indexOf(domain.status);
    const orbitRadius = STAGE_RADII[stageIndex] ?? STAGE_RADII[0];
    const layout = DOMAIN_ORBIT_LAYOUT[domain.id];
    const point = polarPoint(orbitRadius, layout.angleDeg);
    const halfSpan = layout.arcSpanDeg / 2;
    const leadArc = describeDirectionalArc(orbitRadius, layout.angleDeg, layout.angleDeg + halfSpan, 1);
    const trailArc = describeDirectionalArc(orbitRadius, layout.angleDeg, layout.angleDeg - halfSpan, 0);
    const satellites = layout.satellites.map(([satRadius, satAngle]) => polarPoint(satRadius, satAngle));

    return {
      ...domain,
      label: translate(`focus.domains.${domain.id}.label`),
      stageIndex,
      stageLabel: stageLabels.value[stageIndex] ?? '',
      items,
      previewItems: items.slice(0, 2),
      orbitRadius,
      point,
      leftPercent: `${((point.x / ORBIT_VIEWBOX.width) * 100).toFixed(3)}%`,
      topPercent: `${((point.y / ORBIT_VIEWBOX.height) * 100).toFixed(3)}%`,
      side: layout.side,
      leadArc,
      trailArc,
      satellites,
    };
  }),
);

const topics = computed(() => {
  const raw: unknown = tm('focus.exploring.topics');
  return Array.isArray(raw) ? raw.map((item: unknown) => translateMessage(item)) : [];
});

type InteractionSource = 'beacon' | 'inspector';

const selectedId = ref<FocusDomainId>(FOCUS_DOMAINS[0].id);
const activeDomain = computed(() => domains.value.find((domain) => domain.id === selectedId.value) ?? domains.value[0]);
const beaconButtons = ref<Record<FocusDomainId, HTMLButtonElement | null>>({
  foundations: null,
  'open-source': null,
  'agentic-development': null,
});
const inspectorButtons = ref<Record<FocusDomainId, HTMLButtonElement | null>>({
  foundations: null,
  'open-source': null,
  'agentic-development': null,
});

function setButtonRef(source: InteractionSource, id: FocusDomainId, el: unknown) {
  const button = el instanceof HTMLButtonElement ? el : null;
  if (source === 'beacon') beaconButtons.value[id] = button;
  else inspectorButtons.value[id] = button;
}

function selectDomain(id: FocusDomainId) {
  selectedId.value = id;
}

function selectDomainByIndex(index: number, source: InteractionSource) {
  const total = FOCUS_DOMAINS.length;
  const normalizedIndex = ((index % total) + total) % total;
  const target = FOCUS_DOMAINS[normalizedIndex];
  if (!target) return;
  selectedId.value = target.id;
  const button = source === 'beacon' ? beaconButtons.value[target.id] : inspectorButtons.value[target.id];
  focusElement(button);
}

function stepDomain(delta: number, source: InteractionSource) {
  const currentIndex = FOCUS_DOMAINS.findIndex((domain) => domain.id === selectedId.value);
  selectDomainByIndex(Math.max(currentIndex, 0) + delta, source);
}
</script>

<template>
  <section id="focus" class="dashboard-panel focus-panel" aria-labelledby="focus-title">
    <header class="panel-header" data-neoverse-layout-handoff="focus-heading">
      <h1 id="focus-title" class="panel-title">{{ t('focus.title') }}</h1>
      <p class="panel-description">{{ t('focus.description') }}</p>
    </header>

    <div class="focus-stage">
      <!-- 左侧星轨阶段视图：4 条同心圆轨道对应探索/学习/开发/应用，
           三个方向按真实所处阶段锚定在对应轨道上，与右侧检视卡双向联动。 -->
      <UiCard
        surface="glass-elevated"
        class="focus-orbit"
        :class="`focus-orbit--${activeDomain?.tone ?? 'mint'}`"
        data-neoverse-layout-handoff="focus-orbit"
        data-neoverse-layout-handoff-resize
      >
        <div class="focus-card__bar">
          <span class="focus-card__title">
            <IconLucideOrbit class="focus-card__bar-icon" aria-hidden="true" />
            <span>{{ t('focus.constellationTitle') }}</span>
          </span>
          <span class="focus-card__meta">{{ t('focus.constellationHint') }}</span>
        </div>

        <div class="focus-orbit__stage-wrap">
          <div
            class="focus-orbit__viewport"
            role="region"
            :aria-label="String(t('focus.constellationAria'))"
          >
          <svg
            class="focus-orbit__svg"
            :viewBox="`0 0 ${ORBIT_VIEWBOX.width} ${ORBIT_VIEWBOX.height}`"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="focus-axis-h" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" class="orbit-stop--border" stop-opacity="0" />
                <stop offset="22%" class="orbit-stop--border" stop-opacity="0.7" />
                <stop offset="78%" class="orbit-stop--border" stop-opacity="0.7" />
                <stop offset="100%" class="orbit-stop--border" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="focus-axis-v" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" class="orbit-stop--border" stop-opacity="0" />
                <stop offset="18%" class="orbit-stop--border" stop-opacity="0.7" />
                <stop offset="82%" class="orbit-stop--border" stop-opacity="0.7" />
                <stop offset="100%" class="orbit-stop--border" stop-opacity="0" />
              </linearGradient>

              <radialGradient id="focus-glow-mint" cx="50%" cy="50%" r="50%">
                <stop offset="0%" class="orbit-stop--mint" stop-opacity="0.34" />
                <stop offset="52%" class="orbit-stop--mint" stop-opacity="0.1" />
                <stop offset="100%" class="orbit-stop--mint" stop-opacity="0" />
              </radialGradient>
              <radialGradient id="focus-glow-violet" cx="50%" cy="50%" r="50%">
                <stop offset="0%" class="orbit-stop--violet" stop-opacity="0.34" />
                <stop offset="52%" class="orbit-stop--violet" stop-opacity="0.1" />
                <stop offset="100%" class="orbit-stop--violet" stop-opacity="0" />
              </radialGradient>
              <radialGradient id="focus-glow-ice" cx="50%" cy="50%" r="50%">
                <stop offset="0%" class="orbit-stop--ice" stop-opacity="0.34" />
                <stop offset="52%" class="orbit-stop--ice" stop-opacity="0.1" />
                <stop offset="100%" class="orbit-stop--ice" stop-opacity="0" />
              </radialGradient>

              <template v-for="domain in domains" :key="`grad-${domain.id}`">
                <linearGradient
                  :id="`focus-arc-${domain.id}-lead`"
                  gradientUnits="userSpaceOnUse"
                  :x1="domain.leadArc.start.x"
                  :y1="domain.leadArc.start.y"
                  :x2="domain.leadArc.end.x"
                  :y2="domain.leadArc.end.y"
                >
                  <stop offset="0%" :class="`orbit-stop--${domain.tone}`" stop-opacity="0.92" />
                  <stop offset="100%" :class="`orbit-stop--${domain.tone}`" stop-opacity="0" />
                </linearGradient>
                <linearGradient
                  :id="`focus-arc-${domain.id}-trail`"
                  gradientUnits="userSpaceOnUse"
                  :x1="domain.trailArc.start.x"
                  :y1="domain.trailArc.start.y"
                  :x2="domain.trailArc.end.x"
                  :y2="domain.trailArc.end.y"
                >
                  <stop offset="0%" :class="`orbit-stop--${domain.tone}`" stop-opacity="0.92" />
                  <stop offset="100%" :class="`orbit-stop--${domain.tone}`" stop-opacity="0" />
                </linearGradient>
              </template>
            </defs>

            <!-- 激活方向星标的柔光晕染 -->
            <circle
              v-if="activeDomain"
              class="orbit-ambient-glow"
              :cx="activeDomain.point.x"
              :cy="activeDomain.point.y"
              r="98"
              :fill="`url(#focus-glow-${activeDomain.tone})`"
            />

            <!-- 十字坐标轴线 -->
            <line
              class="orbit-axis"
              x1="46"
              :y1="ORBIT_VIEWBOX.cy"
              :x2="ORBIT_VIEWBOX.width - 46"
              :y2="ORBIT_VIEWBOX.cy"
              stroke="url(#focus-axis-h)"
            />
            <line
              class="orbit-axis"
              :x1="ORBIT_VIEWBOX.cx"
              y1="20"
              :x2="ORBIT_VIEWBOX.cx"
              :y2="ORBIT_VIEWBOX.height - 20"
              stroke="url(#focus-axis-v)"
            />

            <!-- 外圈精密刻度 -->
            <g class="orbit-ticks">
              <line
                v-for="tick in dialTicks"
                :key="tick.index"
                :class="`orbit-tick--${tick.tier}`"
                :x1="tick.x1"
                :y1="tick.y1"
                :x2="tick.x2"
                :y2="tick.y2"
              />
            </g>

            <!-- 4 条同心阶段轨道 -->
            <circle
              v-for="marker in stageMarkers"
              :key="marker.key"
              class="orbit-ring"
              :class="{
                'is-active-ring': activeDomain?.stageIndex === marker.index,
                'orbit-ring--inner': marker.index === STAGE_ORDER.length - 1,
              }"
              :cx="ORBIT_VIEWBOX.cx"
              :cy="ORBIT_VIEWBOX.cy"
              :r="marker.radius"
            />
            <circle class="orbit-center-reticle" :cx="ORBIT_VIEWBOX.cx" :cy="ORBIT_VIEWBOX.cy" r="2.5" />

            <!-- 方向弧光尾迹与微星簇连线 -->
            <g
              v-for="domain in domains"
              :key="`arcs-${domain.id}`"
              class="orbit-domain-layer"
              :class="[`orbit-domain-layer--${domain.tone}`, { 'is-active': selectedId === domain.id }]"
            >
              <path
                class="orbit-arc"
                :d="domain.leadArc.path"
                :stroke="`url(#focus-arc-${domain.id}-lead)`"
              />
              <path
                class="orbit-arc"
                :d="domain.trailArc.path"
                :stroke="`url(#focus-arc-${domain.id}-trail)`"
              />
              <line
                v-for="(sat, satIdx) in domain.satellites"
                :key="`sat-line-${domain.id}-${satIdx}`"
                class="orbit-satellite-line"
                :x1="domain.point.x"
                :y1="domain.point.y"
                :x2="sat.x"
                :y2="sat.y"
              />
              <circle
                v-for="(sat, satIdx) in domain.satellites"
                :key="`sat-dot-${domain.id}-${satIdx}`"
                class="orbit-satellite-dot"
                :cx="sat.x"
                :cy="sat.y"
                :r="satIdx === 0 ? 1.9 : 1.4"
              />
            </g>
          </svg>

          <!-- 12 点钟方向阶段标签（与 4 条轨道精确对齐） -->
          <span
            v-for="marker in stageMarkers"
            :key="`label-${marker.key}`"
            class="orbit-stage-label"
            :class="{ 'is-active': activeDomain?.stageIndex === marker.index }"
            :style="{ top: marker.topPercent }"
            aria-hidden="true"
          >{{ marker.label }}</span>

          <!-- 三个可交互星标按钮 -->
          <button
            v-for="domain in domains"
            :key="`beacon-${domain.id}`"
            :ref="(el) => setButtonRef('beacon', domain.id, el)"
            type="button"
            class="orbit-beacon"
            :class="[
              `orbit-beacon--${domain.tone}`,
              `orbit-beacon--side-${domain.side}`,
              { 'is-active': selectedId === domain.id },
            ]"
            :style="{ left: domain.leftPercent, top: domain.topPercent }"
            :aria-pressed="selectedId === domain.id"
            :aria-label="`${domain.label} · ${domain.stageLabel}`"
            @click="selectDomain(domain.id)"
            @keydown.up.prevent="stepDomain(-1, 'beacon')"
            @keydown.left.prevent="stepDomain(-1, 'beacon')"
            @keydown.down.prevent="stepDomain(1, 'beacon')"
            @keydown.right.prevent="stepDomain(1, 'beacon')"
            @keydown.home.prevent="selectDomainByIndex(0, 'beacon')"
            @keydown.end.prevent="selectDomainByIndex(domains.length - 1, 'beacon')"
          >
            <span class="orbit-beacon__orb" aria-hidden="true" />
            <span class="orbit-beacon__callout" aria-hidden="true">
              <span class="orbit-beacon__title">{{ domain.label }}</span>
              <span class="orbit-beacon__sub">{{ domain.previewItems.join(' · ') }}</span>
            </span>
          </button>
          </div>
        </div>

        <!-- 极窄屏幕下隐藏浮动标注，在星图底部展示当前选中星标读数 -->
        <div
          v-if="activeDomain"
          class="focus-orbit__active-readout"
          :class="`focus-orbit__readout--${activeDomain.tone}`"
          aria-hidden="true"
        >
          <span class="focus-orbit__readout-icon">
            <component :is="DOMAIN_ICONS[activeDomain.id]" />
          </span>
          <span class="focus-orbit__readout-label">{{ activeDomain.label }}</span>
          <UiBadge
            class="focus-orbit__readout-stage"
            :variant="DOMAIN_BADGE_VARIANTS[activeDomain.tone]"
            size="sm"
          >{{ activeDomain.stageLabel }}</UiBadge>
        </div>
      </UiCard>

      <!-- 右侧方向检视器：3 张可交互方向卡片 -->
      <UiCard
        surface="glass-elevated"
        class="focus-inspector"
        data-neoverse-layout-handoff="focus-inspector"
        data-neoverse-layout-handoff-resize
      >
        <div class="focus-card__bar">
          <span class="focus-card__title">
            <IconLucideCrosshair class="focus-card__bar-icon" aria-hidden="true" />
            <span>{{ t('focus.inspectorTitle') }}</span>
          </span>
          <span class="focus-card__meta">{{ t('focus.fileMeta') }}</span>
        </div>

        <div class="focus-inspector__list" role="radiogroup" :aria-label="String(t('focus.inspectorTitle'))">
          <button
            v-for="domain in domains"
            :key="`inspector-${domain.id}`"
            :ref="(el) => setButtonRef('inspector', domain.id, el)"
            type="button"
            role="radio"
            class="inspector-card"
            :class="[
              `inspector-card--${domain.tone}`,
              { 'is-active': selectedId === domain.id },
            ]"
            :aria-checked="selectedId === domain.id"
            :tabindex="selectedId === domain.id ? 0 : -1"
            @click="selectDomain(domain.id)"
            @keydown.up.prevent="stepDomain(-1, 'inspector')"
            @keydown.down.prevent="stepDomain(1, 'inspector')"
            @keydown.home.prevent="selectDomainByIndex(0, 'inspector')"
            @keydown.end.prevent="selectDomainByIndex(domains.length - 1, 'inspector')"
          >
            <div class="inspector-card__head">
              <span class="inspector-card__icon" aria-hidden="true">
                <component :is="DOMAIN_ICONS[domain.id]" />
              </span>
              <span class="inspector-card__label">{{ domain.label }}</span>
              <UiBadge
                class="inspector-card__stage"
                :variant="DOMAIN_BADGE_VARIANTS[domain.tone]"
                size="sm"
              >{{ domain.stageLabel }}</UiBadge>
            </div>

            <div class="inspector-card__stages" aria-hidden="true">
              <span
                v-for="(stage, stageIdx) in stageLabels"
                :key="`${domain.id}-stage-${stage}`"
                class="inspector-card__stage-slot"
                :class="{ 'is-current': stageIdx === domain.stageIndex }"
                :title="stage"
              />
            </div>

            <ul class="inspector-card__items">
              <li v-for="item in domain.items" :key="item">{{ item }}</li>
            </ul>
          </button>
        </div>
      </UiCard>
    </div>

    <!-- 底部轻量遥测缎带：正在探索的主题与签名 -->
    <UiCard
      as="aside"
      surface="glass-elevated"
      class="focus-interests"
      :aria-label="String(t('focus.exploring.label'))"
      data-neoverse-layout-handoff="focus-interests"
      data-neoverse-layout-handoff-resize
    >
      <div class="focus-interests__main">
        <div class="focus-interests__head">
          <IconLucideCompass class="focus-interests__icon" aria-hidden="true" />
          <span class="focus-interests__label">{{ t('focus.exploring.label') }}</span>
        </div>
        <ul class="focus-interests__list">
          <li v-for="topic in topics" :key="topic">{{ topic }}</li>
        </ul>
      </div>
      <p class="focus-interests__footnote"># {{ t('focus.mainComment') }}</p>
    </UiCard>
  </section>
</template>

<style scoped>
.focus-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.focus-panel > .panel-header,
.focus-panel > .focus-stage,
.focus-panel > .focus-interests {
  width: 100%;
  max-width: var(--focus-content-max);
  margin-inline: auto;
}

.focus-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(20rem, 1fr);
  gap: 1rem;
  align-items: stretch;
}

.focus-orbit,
.focus-inspector,
.focus-interests {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0;
}

/* ── 共享玻璃卡片顶栏 ─────────────────────────────────────────── */
.focus-card__bar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid var(--border-subtle);
  padding: 0.72rem 1.15rem;
}

.focus-card__title {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-secondary);
  font-family: var(--font-sans);
  font-size: var(--text-md);
  font-weight: var(--weight-semibold);
  letter-spacing: 0.01em;
}

.focus-card__title > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.focus-card__bar-icon {
  flex: 0 0 auto;
  width: 0.95rem;
  height: 0.95rem;
  fill: none;
  stroke: var(--text-muted);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.focus-card__meta {
  flex: 0 0 auto;
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.04em;
  white-space: nowrap;
}

/* ── 左侧：极光星轨视图 ───────────────────────────────────────── */
.focus-orbit {
  --active-orbit-tone: var(--accent-secondary);
  justify-content: space-between;
}

.focus-orbit--mint { --active-orbit-tone: var(--accent-secondary); }
.focus-orbit--violet { --active-orbit-tone: var(--accent-tertiary); }
.focus-orbit--ice { --active-orbit-tone: var(--accent-primary); }

.focus-orbit__stage-wrap {
  display: grid;
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
  place-items: center;
  overflow: hidden;
}

.focus-orbit__viewport {
  position: relative;
  width: 100%;
  flex: 1 1 auto;
  display: grid;
  place-items: center;
  aspect-ratio: 600 / 428;
  overflow: hidden;
  padding: 0.35rem;
}

.focus-orbit__svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.orbit-stop--border { stop-color: var(--border-subtle); }
.orbit-stop--mint { stop-color: var(--accent-secondary); }
.orbit-stop--violet { stop-color: var(--accent-tertiary); }
.orbit-stop--ice { stop-color: var(--accent-primary); }

.orbit-ambient-glow {
  transition:
    cx var(--motion-standard) var(--motion-ease-emphasized),
    cy var(--motion-standard) var(--motion-ease-emphasized),
    opacity var(--motion-standard) var(--motion-ease-standard);
}

.orbit-axis {
  stroke-width: 1;
  opacity: 0.75;
}

.orbit-tick--major {
  stroke: var(--border-strong);
  stroke-width: 1.1;
  opacity: 0.75;
}

.orbit-tick--medium {
  stroke: var(--border-strong);
  stroke-width: 0.9;
  opacity: 0.48;
}

.orbit-tick--minor {
  stroke: var(--border-subtle);
  stroke-width: 0.75;
  opacity: 0.45;
}

.orbit-ring {
  fill: none;
  stroke: var(--border-subtle);
  stroke-width: 1;
  transition:
    stroke var(--motion-standard) var(--motion-ease-standard),
    stroke-width var(--motion-standard) var(--motion-ease-standard),
    opacity var(--motion-standard) var(--motion-ease-standard);
}

.orbit-ring--inner {
  stroke-dasharray: 2 3.5;
  opacity: 0.8;
}

.orbit-ring.is-active-ring {
  stroke: color-mix(in srgb, var(--active-orbit-tone) 48%, var(--border-strong));
  stroke-width: 1.3;
  opacity: 1;
}

.orbit-center-reticle {
  fill: var(--border-strong);
  opacity: 0.75;
}

.orbit-domain-layer--mint { --domain-tone: var(--accent-secondary); }
.orbit-domain-layer--violet { --domain-tone: var(--accent-tertiary); }
.orbit-domain-layer--ice { --domain-tone: var(--accent-primary); }

.orbit-arc {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  opacity: 0.52;
  transition:
    stroke-width var(--motion-fast) var(--motion-ease-standard),
    opacity var(--motion-fast) var(--motion-ease-standard);
}

.orbit-domain-layer.is-active .orbit-arc {
  stroke-width: 3;
  opacity: 1;
}

.orbit-satellite-line {
  stroke: var(--domain-tone);
  stroke-width: 0.75;
  opacity: 0.22;
  transition: opacity var(--motion-fast) var(--motion-ease-standard);
}

.orbit-satellite-dot {
  fill: var(--domain-tone);
  opacity: 0.38;
  transition: opacity var(--motion-fast) var(--motion-ease-standard);
}

.orbit-domain-layer.is-active .orbit-satellite-line { opacity: 0.56; }
.orbit-domain-layer.is-active .orbit-satellite-dot { opacity: 0.88; }

/* 12 点钟方向阶段标签 */
.orbit-stage-label {
  position: absolute;
  left: 50%;
  z-index: 1;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  padding: 0.1rem 0.48rem;
  background: color-mix(in srgb, var(--background-primary) 82%, transparent);
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-size: var(--text-2xs);
  line-height: 1.25;
  letter-spacing: 0.06em;
  white-space: nowrap;
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition:
    border-color var(--motion-fast) var(--motion-ease-standard),
    color var(--motion-fast) var(--motion-ease-standard),
    background-color var(--motion-fast) var(--motion-ease-standard),
    box-shadow var(--motion-fast) var(--motion-ease-standard);
}

.orbit-stage-label.is-active {
  border-color: color-mix(in srgb, var(--active-orbit-tone) 56%, var(--border-strong));
  background: color-mix(in srgb, var(--active-orbit-tone) 16%, var(--background-primary));
  color: var(--text-primary);
  box-shadow: 0 0 0.75rem color-mix(in srgb, var(--active-orbit-tone) 26%, transparent);
}

/* 星图可交互星标 */
.orbit-beacon {
  --beacon-tone: var(--accent-primary);
  position: absolute;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  transform: translate(-50%, -50%);
}

.orbit-beacon::before {
  position: absolute;
  inset: -0.75rem;
  border-radius: var(--radius-pill);
  content: '';
}

.orbit-beacon:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) {
  border-radius: var(--radius-pill);
  outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring);
  outline-offset: 0.45rem;
}

.orbit-beacon--mint { --beacon-tone: var(--accent-secondary); }
.orbit-beacon--violet { --beacon-tone: var(--accent-tertiary); }
.orbit-beacon--ice { --beacon-tone: var(--accent-primary); }

.orbit-beacon__orb {
  position: relative;
  display: block;
  width: 0.85rem;
  height: 0.85rem;
  border: 2px solid color-mix(in srgb, var(--beacon-tone) 88%, var(--text-primary));
  border-radius: var(--radius-pill);
  background: var(--beacon-tone);
  box-shadow:
    0 0 0 0.2rem color-mix(in srgb, var(--beacon-tone) 22%, transparent),
    0 0 0.85rem color-mix(in srgb, var(--beacon-tone) 58%, transparent);
  transition:
    transform var(--motion-fast) var(--motion-ease-emphasized),
    box-shadow var(--motion-fast) var(--motion-ease-standard);
}

.orbit-beacon.is-active .orbit-beacon__orb {
  transform: scale(1.22);
  box-shadow:
    0 0 0 0.28rem color-mix(in srgb, var(--beacon-tone) 32%, transparent),
    0 0 1.25rem color-mix(in srgb, var(--beacon-tone) 82%, transparent);
}

.orbit-beacon:not(.is-active):hover .orbit-beacon__orb {
  transform: scale(1.08);
  box-shadow:
    0 0 0 0.24rem color-mix(in srgb, var(--beacon-tone) 24%, transparent),
    0 0 0.95rem color-mix(in srgb, var(--beacon-tone) 62%, transparent);
}

.orbit-beacon.is-active .orbit-beacon__orb::after {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100%;
  height: 100%;
  border-radius: var(--radius-pill);
  content: '';
  background: color-mix(in srgb, var(--beacon-tone) 88%, transparent);
  box-shadow: 0 0 0.9rem color-mix(in srgb, var(--beacon-tone) 62%, transparent);
  transform: translate(-50%, -50%) scale(1);
  animation: focus-orbit-beacon-halo calc(var(--neoverse-motion-duration-expressive) * 4) var(--motion-ease-emphasized)
    infinite;
  pointer-events: none;
  will-change: transform, opacity;
}

@keyframes focus-orbit-beacon-halo {
  0% { opacity: 0.9; transform: translate(-50%, -50%) scale(1); }
  50% { opacity: 0.42; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(3.15); }
}

/* 星标浮动标签（左 / 右自动避让中心轴） */
.orbit-beacon__callout {
  position: absolute;
  top: 50%;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  min-width: max-content;
  max-width: 10.5rem;
  border: 1px solid color-mix(in srgb, var(--border-subtle) 85%, transparent);
  border-radius: var(--radius-sm);
  padding: 0.34rem 0.56rem;
  background: color-mix(in srgb, var(--background-primary) 78%, transparent);
  text-align: left;
  transform: translateY(-50%);
  pointer-events: none;
  transition:
    border-color var(--motion-fast) var(--motion-ease-standard),
    background-color var(--motion-fast) var(--motion-ease-standard),
    box-shadow var(--motion-fast) var(--motion-ease-standard);
}

.orbit-beacon--side-left .orbit-beacon__callout {
  right: calc(100% + 0.72rem);
  align-items: flex-end;
  text-align: right;
}

.orbit-beacon--side-right .orbit-beacon__callout {
  left: calc(100% + 0.72rem);
  align-items: flex-start;
  text-align: left;
}

.orbit-beacon.is-active .orbit-beacon__callout {
  border-color: color-mix(in srgb, var(--beacon-tone) 52%, var(--border-strong));
  background: color-mix(in srgb, var(--beacon-tone) 10%, var(--background-primary));
  box-shadow: 0 0 1rem color-mix(in srgb, var(--beacon-tone) 16%, transparent);
}

.orbit-beacon:not(.is-active):hover .orbit-beacon__callout {
  border-color: color-mix(in srgb, var(--beacon-tone) 36%, var(--border-strong));
  background: color-mix(in srgb, var(--beacon-tone) 6%, var(--background-primary));
}

.orbit-beacon__title {
  color: var(--text-primary);
  font-size: var(--text-xs);
  font-weight: var(--weight-bold);
  line-height: 1.25;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.orbit-beacon__sub {
  max-width: 9.75rem;
  overflow: hidden;
  color: var(--text-muted);
  font-size: var(--text-2xs);
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.focus-orbit__active-readout {
  display: none;
  align-items: center;
  gap: 0.5rem;
  border-top: 1px solid var(--border-subtle);
  padding: 0.62rem 0.9rem;
}

.focus-orbit__readout--mint { --readout-tone: var(--accent-secondary); }
.focus-orbit__readout--violet { --readout-tone: var(--accent-tertiary); }
.focus-orbit__readout--ice { --readout-tone: var(--accent-primary); }

.focus-orbit__readout-icon {
  display: inline-flex;
  flex: 0 0 auto;
  width: 1.05rem;
  height: 1.05rem;
  color: var(--readout-tone);
}

.focus-orbit__readout-icon svg {
  width: 100%;
  height: 100%;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.focus-orbit__readout-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-size: var(--text-sm);
  font-weight: var(--weight-bold);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.focus-orbit__readout--violet .focus-orbit__readout-stage {
  --ui-badge-status: var(--readout-tone);
  background: color-mix(in srgb, var(--readout-tone) 12%, var(--neoverse-badge-background));
  color: var(--readout-tone);
}

/* ── 右侧：方向检视器栈 ──────────────────────────────────────── */
.focus-inspector__list {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: center;
  gap: 0.72rem;
  padding: 0.95rem 1.05rem;
}

/* A single soft rim avoids snapping a hairline border to the device pixel grid. */
:is(.inspector-card, .inspector-card__icon, .inspector-card__items li) {
  --inspector-rim-width: var(--neoverse-border-width-thin);
  --inspector-rim: inset 0 0 var(--inspector-rim-width) var(--inspector-rim-width) var(--inspector-rim-color);
  border: 0;
  box-shadow: var(--inspector-rim);
}

.inspector-card {
  --track-tone: var(--accent-primary);
  --inspector-rim-color: color-mix(in srgb, var(--border-subtle) 90%, transparent);
  position: relative;
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 0.58rem;
  border-radius: var(--radius-lg);
  padding:
    calc(0.92rem + var(--inspector-rim-width))
    calc(1rem + var(--inspector-rim-width))
    calc(0.92rem + var(--inspector-rim-width))
    calc(1.2rem + var(--inspector-rim-width));
  background: color-mix(in srgb, var(--surface-subtle) 44%, transparent);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--motion-fast) var(--motion-ease-standard),
    box-shadow var(--motion-fast) var(--motion-ease-standard);
}

.inspector-card::before {
  position: absolute;
  top: 1.05rem;
  bottom: 1.05rem;
  left: 0.45rem;
  width: 3px;
  border-radius: var(--radius-pill);
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--track-tone) 72%, var(--text-primary)),
    var(--track-tone)
  );
  box-shadow: 0 0 0.6rem color-mix(in srgb, var(--track-tone) 52%, transparent);
  content: '';
  opacity: 0;
  transform: scaleY(0.35);
  transform-origin: center;
  transition:
    opacity var(--motion-fast) var(--motion-ease-standard),
    transform var(--motion-standard) var(--motion-ease-emphasized);
}

.inspector-card--ice { --track-tone: var(--accent-primary); }
.inspector-card--mint { --track-tone: var(--accent-secondary); }
.inspector-card--violet { --track-tone: var(--accent-tertiary); }

.inspector-card:not(.is-active):hover {
  --inspector-rim-color: color-mix(in srgb, var(--border-strong) 88%, transparent);
  background: color-mix(in srgb, var(--surface-subtle) 64%, transparent);
}

.inspector-card.is-active {
  --inspector-rim-color: color-mix(in srgb, var(--track-tone) 46%, var(--border-strong));
  background:
    radial-gradient(14rem 8.5rem at 0% 50%, color-mix(in srgb, var(--track-tone) 13%, transparent), transparent 72%),
    color-mix(in srgb, var(--track-tone) 5%, var(--surface-subtle));
  box-shadow:
    var(--inspector-rim),
    0 0.45rem 1.25rem -0.8rem color-mix(in srgb, var(--track-tone) 28%, transparent);
}

.inspector-card.is-active::before {
  opacity: 1;
  transform: scaleY(1);
}

.inspector-card:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) {
  outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring);
  outline-offset: var(--neoverse-focus-ring-offset);
}

@media (forced-colors: active) {
  :is(.inspector-card:not(:focus-visible:not(:where([data-neoverse-focus-origin='pointer']))), .inspector-card__icon, .inspector-card__items li) {
    outline: var(--inspector-rim-width) solid ButtonText;
    outline-offset: calc(-1 * var(--inspector-rim-width));
  }

  .inspector-card.is-active:not(:focus-visible:not(:where([data-neoverse-focus-origin='pointer']))) {
    outline-color: Highlight;
  }
}

.inspector-card__head {
  display: flex;
  align-items: center;
  gap: 0.58rem;
}

.inspector-card__icon {
  --inspector-rim-color: color-mix(in srgb, var(--track-tone) 22%, var(--border-subtle));
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 1.7rem;
  height: 1.7rem;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--track-tone) 8%, var(--background-primary));
  color: var(--track-tone);
  transition:
    box-shadow var(--motion-fast) var(--motion-ease-standard),
    background-color var(--motion-fast) var(--motion-ease-standard);
}

.inspector-card.is-active .inspector-card__icon {
  --inspector-rim-color: color-mix(in srgb, var(--track-tone) 42%, var(--border-strong));
  background: color-mix(in srgb, var(--track-tone) 14%, var(--background-primary));
}

.inspector-card__icon svg {
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.inspector-card__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-size: var(--text-base);
  font-weight: var(--weight-bold);
  letter-spacing: -0.01em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inspector-card__stage {
  flex: 0 0 auto;
  margin-left: auto;
  letter-spacing: 0.06em;
}

.inspector-card--violet .inspector-card__stage {
  --ui-badge-status: var(--track-tone);
  background: color-mix(in srgb, var(--track-tone) 12%, var(--neoverse-badge-background));
  color: var(--track-tone);
}

/* 4 段离散阶段刻度槽：仅点亮当前所处阶段，避免进度条误读 */
.inspector-card__stages {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.34rem;
}

.inspector-card__stage-slot {
  height: 0.2rem;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--border-strong) 34%, transparent);
  transition:
    background-color var(--motion-fast) var(--motion-ease-standard),
    box-shadow var(--motion-fast) var(--motion-ease-standard);
}

.inspector-card__stage-slot.is-current {
  background: color-mix(in srgb, var(--track-tone) 58%, transparent);
}

.inspector-card.is-active .inspector-card__stage-slot.is-current {
  background: var(--track-tone);
  box-shadow: 0 0 0.55rem color-mix(in srgb, var(--track-tone) 58%, transparent);
}

.inspector-card__items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.34rem 0.44rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.inspector-card__items li {
  --inspector-rim-color: color-mix(in srgb, var(--border-subtle) 85%, transparent);
  border-radius: var(--radius-sm);
  padding: calc(0.18rem + var(--inspector-rim-width)) calc(0.52rem + var(--inspector-rim-width));
  background: color-mix(in srgb, var(--background-primary) 48%, transparent);
  color: var(--text-secondary);
  font-family: var(--font-sans);
  font-size: var(--text-2xs);
  letter-spacing: 0.02em;
  transition:
    box-shadow var(--motion-fast) var(--motion-ease-standard),
    color var(--motion-fast) var(--motion-ease-standard);
}

.inspector-card.is-active .inspector-card__items li {
  --inspector-rim-color: color-mix(in srgb, var(--track-tone) 24%, var(--border-subtle));
  color: color-mix(in srgb, var(--text-primary) 90%, var(--text-secondary));
}

/* ── 底部遥测缎带：正在探索 + 签名 ───────────────────────────── */
.focus-panel > .focus-interests {
  margin-top: 1rem;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem 1.25rem;
  padding: 0.78rem 1.15rem;
}

.focus-interests__main {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.9rem;
}

.focus-interests__head {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.48rem;
}

.focus-interests__icon {
  flex: 0 0 auto;
  width: 0.95rem;
  height: 0.95rem;
  color: var(--accent-primary);
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.focus-interests__label {
  color: var(--text-primary);
  font-size: var(--text-md);
  font-weight: var(--weight-bold);
  letter-spacing: -0.005em;
  white-space: nowrap;
}

.focus-interests__list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.focus-interests__list li {
  --topic-tone: var(--accent-primary);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-pill);
  padding: 0.22rem 0.62rem;
  background: color-mix(in srgb, var(--surface-subtle) 64%, transparent);
  color: var(--text-secondary);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.02em;
}

.focus-interests__list li:nth-child(3n + 2) { --topic-tone: var(--accent-secondary); }
.focus-interests__list li:nth-child(3n + 3) { --topic-tone: var(--accent-tertiary); }

.focus-interests__list li::before {
  width: 0.34rem;
  height: 0.34rem;
  border-radius: var(--radius-pill);
  background: var(--topic-tone);
  box-shadow: 0 0 0.4rem color-mix(in srgb, var(--topic-tone) 65%, transparent);
  content: '';
}

.focus-interests__footnote {
  flex: 0 0 auto;
  margin: 0;
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-size: var(--text-xs);
  letter-spacing: 0.02em;
  opacity: 0.85;
  white-space: nowrap;
}

@media (pointer: coarse) {
  .orbit-beacon::before {
    inset: -1.1rem;
  }
}

@media (min-width: 981px) and (min-height: 640px) {
  .focus-stage {
    flex: 0 1 auto;
    min-height: 0;
    gap: clamp(0.75rem, 1.4vw, 1rem);
  }
  .focus-orbit,
  .focus-inspector {
    min-height: 0;
  }
  .focus-card__bar {
    padding: 0.62rem clamp(0.95rem, 1.4vw, 1.15rem);
  }
  .focus-orbit__stage-wrap {
    container-type: size;
    padding: 0.35rem;
  }
  .focus-orbit__viewport {
    flex: 0 0 auto;
    width: min(100cqi, calc(100cqb * 600 / 428));
    height: auto;
    overflow: visible;
    padding: 0;
  }
  .focus-inspector__list {
    min-height: 0;
    justify-content: flex-start;
    gap: 0.6rem;
    padding: 0.8rem clamp(0.85rem, 1.3vw, 1rem);
  }
  .inspector-card {
    gap: 0.46rem;
    padding:
      calc(0.72rem + var(--inspector-rim-width))
      calc(0.95rem + var(--inspector-rim-width))
      calc(0.72rem + var(--inspector-rim-width))
      calc(1.15rem + var(--inspector-rim-width));
  }
  .focus-panel > .focus-interests {
    flex: 0 0 auto;
    margin-top: clamp(0.7rem, 1.3svh, 1rem);
    padding: 0.68rem clamp(0.95rem, 1.4vw, 1.15rem);
  }
}

@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .focus-card__bar {
    padding: 0.5rem 0.95rem;
  }
  .focus-inspector__list {
    gap: 0.46rem;
    padding: 0.62rem 0.85rem;
  }
  .inspector-card {
    gap: 0.34rem;
    padding:
      calc(0.54rem + var(--inspector-rim-width))
      calc(0.88rem + var(--inspector-rim-width))
      calc(0.54rem + var(--inspector-rim-width))
      calc(1.08rem + var(--inspector-rim-width));
  }
  .focus-panel > .focus-interests {
    padding: 0.55rem 0.95rem;
  }
}

@media (max-width: 980px) {
  .focus-stage {
    grid-template-columns: minmax(0, 1fr);
  }
  .focus-orbit__viewport {
    max-width: 38rem;
    margin-inline: auto;
  }
}

@media (max-width: 760px) {
  .focus-card__bar {
    padding: 0.62rem 0.9rem;
  }
  .focus-inspector__list {
    padding: 0.85rem 0.9rem;
  }
  .inspector-card {
    padding: 0.8rem 0.88rem 0.8rem 1.08rem;
  }
  .inspector-card::before {
    top: 0.95rem;
    bottom: 0.95rem;
    left: 0.38rem;
  }
  .focus-panel > .focus-interests {
    padding: 0.72rem 0.9rem;
  }
  .focus-interests__footnote {
    width: 100%;
    border-top: 1px solid var(--border-subtle);
    padding-top: 0.58rem;
  }
}

@media (max-width: 560px) {
  .focus-orbit__viewport {
    padding: 0;
  }
  .orbit-stage-label {
    padding: 0.04rem 0.36rem;
    font-size: calc(var(--text-2xs) * 0.88);
    line-height: 1.15;
  }
  .orbit-beacon__callout {
    display: none;
  }
  .focus-orbit__active-readout {
    display: flex;
  }
}

@media (max-width: 420px) {
  .focus-card__meta {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .orbit-beacon.is-active .orbit-beacon__orb::after {
    opacity: 0;
    animation: none;
  }
  .orbit-ambient-glow,
  .orbit-ring,
  .orbit-arc,
  .orbit-stage-label,
  .orbit-beacon__orb,
  .orbit-beacon__callout,
  .inspector-card,
  .inspector-card::before {
    transition-duration: var(--motion-reduced-feedback);
  }
}
</style>
