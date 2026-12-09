<script setup lang="ts">
import {
  animateAppearanceChange,
  animateLayoutWidths,
  captureLayoutWidths,
  type LayoutWidthAnimation,
  type LayoutWidthSample,
  prefersReducedMotion,
} from '@neoverse-ui/motion';
// biome-ignore lint/style/useImportType: UiNavigationItem renders in the Vue template.
import { UiDock, UiNavigationItem, UiSegmentedControl } from '@neoverse-ui/vue';
import type { Component } from 'vue';
import type { ViewId } from '#shared/constants';
import { NAV_ITEMS } from '#shared/constants';
import { localizedPath, viewPath } from '#shared/seo';
import IconLucideActivity from '~icons/lucide/activity';
import IconLucideFolderOpen from '~icons/lucide/folder-open';
import IconLucideHouse from '~icons/lucide/house';
import IconLucideTarget from '~icons/lucide/target';

const NAV_ICONS: Record<string, Component> = {
  home: IconLucideHouse,
  projects: IconLucideFolderOpen,
  focus: IconLucideTarget,
  pulse: IconLucideActivity,
};

defineOptions({ inheritAttrs: false });

const navItems = NAV_ITEMS;
const attrs = useAttrs();
const appLink = resolveComponent('NuxtLink');
const router = useRouter();
const { activeView } = useViewNavigation();
const pendingView = shallowRef<ViewId>();
const selectedView = computed(() => pendingView.value ?? activeView.value);
let dockNavigationId = 0;

async function navigateFromDock(event: MouseEvent, item: (typeof navItems)[number]) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  event.preventDefault();
  const navigation = ++dockNavigationId;
  pendingView.value = item.id;
  // Keep NuxtLink's native link behavior and prefetch. Only ordinary in-app clicks
  // need a tracked push so a canceled request cannot clear a newer selection.
  await router.push(localizedPath(item.path, requestedLocale.value)).catch(() => undefined);
  if (navigation === dockNavigationId) pendingView.value = undefined;
}

const { t, locale, setLocale, locales } = useI18n();
const route = useRoute();
type LocaleCode = 'en' | 'zh-CN';
const currentLocale = computed<LocaleCode>(() => (locale.value === 'zh-CN' ? 'zh-CN' : 'en'));
const alternateLocale = computed(() => (currentLocale.value === 'en' ? 'zh-CN' : 'en'));

const compactNavigation = ref(false);
const dockLinks = useTemplateRef<InstanceType<typeof UiNavigationItem>[]>('dockLinks');
const dockWidthsMoving = ref(false);
let dockWidthSamples: LayoutWidthSample[] | undefined;
let dockWidthMotion: LayoutWidthAnimation | undefined;
let compactNavigationQuery: MediaQueryList | undefined;
const compactBreakpointToken = '--dock-compact-breakpoint';

function cancelDockWidthMotion() {
  dockWidthMotion?.cancel();
  dockWidthMotion = undefined;
  dockWidthSamples = undefined;
  dockWidthsMoving.value = false;
}

function updateCompactNavigation(query: MediaQueryList | MediaQueryListEvent) {
  if (compactNavigation.value !== query.matches) cancelDockWidthMotion();
  compactNavigation.value = query.matches;
}

watch(currentLocale, () => {
  // Sample the visible widths before canceling an interrupted run.
  const widths =
    dockLinks.value && !compactNavigation.value && !prefersReducedMotion()
      ? captureLayoutWidths(dockLinks.value.map((link) => link.$el as Element))
      : undefined;
  cancelDockWidthMotion();
  if (!widths?.length) return;

  dockWidthSamples = widths;
  dockWidthsMoving.value = true;
});

watch(
  currentLocale,
  () => {
    if (!dockWidthSamples) return;

    // Start after Vue patches the labels but before the Dock's observers can
    // measure their unanimated destination widths.
    const motion = animateLayoutWidths(dockWidthSamples);
    dockWidthSamples = undefined;
    dockWidthMotion = motion;
    void motion.finished.then(() => {
      if (dockWidthMotion === motion) cancelDockWidthMotion();
    });
  },
  { flush: 'post' },
);

onMounted(() => {
  const compactBreakpoint = getComputedStyle(document.documentElement).getPropertyValue(compactBreakpointToken).trim();
  if (compactBreakpoint.length === 0) {
    throw new Error(`Missing product token: ${compactBreakpointToken}`);
  }

  compactNavigationQuery = window.matchMedia(`(max-width: ${compactBreakpoint})`);
  updateCompactNavigation(compactNavigationQuery);
  compactNavigationQuery.addEventListener('change', updateCompactNavigation);
});

onBeforeUnmount(() => {
  cancelDockWidthMotion();
  compactNavigationQuery?.removeEventListener('change', updateCompactNavigation);
});

const languageOptions = computed(() =>
  locales.value.map((item) => ({
    value: item.code,
    label: item.code === 'en' ? 'EN' : '中',
    ariaLabel: t('language.selectOption', {
      language: item.code === 'en' ? t('language.options.english') : t('language.options.simplifiedChinese'),
    }),
  })),
);
const pendingLocale = shallowRef<LocaleCode>();
const requestedLocale = computed(() => pendingLocale.value ?? currentLocale.value);

async function selectLocale(value: string) {
  if ((value !== 'en' && value !== 'zh-CN') || value === requestedLocale.value) return;
  const switching = pendingLocale.value !== undefined;
  pendingLocale.value = value;
  if (switching) return;

  try {
    while (requestedLocale.value !== currentLocale.value) {
      const view = viewPath(router.currentRoute.value.path);
      const stillInView = () => viewPath(router.currentRoute.value.path) === view;
      let appliedLocale = currentLocale.value;
      // Match the Design Lab language crossfade. The selector and width motion stay live.
      await animateAppearanceChange(
        async () => {
          appliedLocale = requestedLocale.value;
          if (!stillInView() || appliedLocale === currentLocale.value) return;
          await setLocale(appliedLocale);
          await nextTick();
        },
        { kind: 'locale' },
      );
      if (!stillInView() || requestedLocale.value === appliedLocale) break;
    }
  } finally {
    pendingLocale.value = undefined;
  }
}
</script>

<template>
  <UiDock
    v-bind="attrs"
    scale="md"
    :compact="compactNavigation"
    class="bottom-dock"
    :class="{ 'bottom-dock--widths-moving': dockWidthsMoving }"
    data-size-motion-ignore
    :aria-label="t('nav.aria')"
  >
    <UiNavigationItem
      v-for="item in navItems"
      :key="item.id"
      ref="dockLinks"
      :as="appLink"
      :to="localizedPath(item.path, locale === 'zh-CN' ? 'zh-CN' : 'en')"
      :label="t(`nav.${item.id}`)"
      :compact="compactNavigation"
      :active="selectedView === item.id"
      draggable="false"
      :aria-label="t('nav.goTo', { label: t(`nav.${item.id}`) })"
      :aria-current="activeView === item.id ? 'page' : 'false'"
      @click.capture="navigateFromDock($event, item)"
    >
      <template #icon>
        <component :is="NAV_ICONS[item.id]" aria-hidden="true" />
      </template>
    </UiNavigationItem>

    <template #trailing>
      <a class="bottom-dock__locale-fallback" :href="localizedPath(route.path, alternateLocale)" :hreflang="alternateLocale">{{ alternateLocale === 'en' ? t('language.options.english') : t('language.options.simplifiedChinese') }}</a>
      <UiSegmentedControl
        :options="languageOptions"
        :model-value="requestedLocale"
        variant="language"
        surface="none"
        class="bottom-dock__language"
        :aria-label="t('language.label')"
        @update:model-value="selectLocale"
      />
    </template>
  </UiDock>
</template>

<style scoped>
.bottom-dock {
  pointer-events: auto;
}
/* During reflow the selection plate follows the active item directly. */
.bottom-dock--widths-moving { --neoverse-control-surface-indicator-duration: 0ms; }
.bottom-dock__locale-fallback { color: inherit; }
:global(html.neoverse-boot-active .bottom-dock__locale-fallback) { display: none; }
:global(html:not(.neoverse-boot-active) .bottom-dock__language) { display: none; }

@media print {
  .bottom-dock {
    display: none;
  }
}
</style>



