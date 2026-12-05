<script setup lang="ts">
import { animateAppearanceChange } from '@neoverse-ui/motion';
import { UiDock, UiNavigationItem, UiSegmentedControl } from '@neoverse-ui/vue';
import type { Component } from 'vue';
import type { ViewId } from '#shared/constants';
import { NAV_ITEMS } from '#shared/constants';
import { localizedPath } from '#shared/seo';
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
const alternateLocale = computed(() => (locale.value === 'en' ? 'zh-CN' : 'en'));
const compactNavigation = ref(false);
let compactNavigationQuery: MediaQueryList | undefined;
const compactBreakpointToken = '--dock-compact-breakpoint';

function updateCompactNavigation(query: MediaQueryList | MediaQueryListEvent) {
  compactNavigation.value = query.matches;
}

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
type LocaleCode = 'en' | 'zh-CN';
const requestedLocale = ref<LocaleCode>(locale.value === 'zh-CN' ? 'zh-CN' : 'en');

watch(locale, (next) => {
  requestedLocale.value = next === 'zh-CN' ? 'zh-CN' : 'en';
});

// Keep the appearance transition while i18n changes the actual localized URL.
function selectLocale(value: string) {
  if ((value !== 'en' && value !== 'zh-CN') || value === requestedLocale.value) return;
  requestedLocale.value = value;
  void animateAppearanceChange(
    async () => {
      await setLocale(value);
      await nextTick();
    },
    { kind: 'locale' },
  ).catch(() => {
    requestedLocale.value = locale.value === 'zh-CN' ? 'zh-CN' : 'en';
  });
}
</script>

<template>
  <UiDock
    v-bind="attrs"
    scale="md"
    :compact="compactNavigation"
    class="bottom-dock"
    :aria-label="t('nav.aria')"
  >
    <UiNavigationItem
      v-for="item in navItems"
      :key="item.id"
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
.bottom-dock__locale-fallback { color: inherit; }
:global(html.neoverse-boot-active .bottom-dock__locale-fallback) { display: none; }
:global(html:not(.neoverse-boot-active) .bottom-dock__language) { display: none; }

@media print {
  .bottom-dock {
    display: none;
  }
}
</style>



