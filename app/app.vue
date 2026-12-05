<script setup lang="ts">
import { createGlassRenderer } from '@neoverse-ui/glass-runtime';
import { attachLayoutSizeMotion } from '@neoverse-ui/motion';
import { presence, UiScrollbar } from '@neoverse-ui/vue';
import { NAV_ITEMS } from '#shared/constants';
import { cssTimeToMilliseconds } from '~/utils/homeIntroTiming';

const STARTUP_LOCALE_CODES = ['en', 'zh-CN'] as const;
const { t, locale, loadLocaleMessages } = useI18n();
const route = useRoute();
const { isRouteTransitioning } = useRouteTransitionState();
const viewContent = ref<HTMLElement | null>(null);
// Persistent Neoverse-UI cards, surfaces, and controls opt into smooth size
// motion through the shared marker contract; loading skeletons and the opening
// intro keep their own choreography.
const SIZE_MOTION_TARGETS =
  '[data-neoverse-size-motion]:not(.dashboard-loading *, .home-intro *, [data-size-motion-ignore])';
const SIZE_MOTION_LABELS = '[data-neoverse-size-motion-label]';

const glassRenderer = import.meta.client ? createGlassRenderer() : undefined;
let detachControlSizeMotion: (() => void) | undefined;

onMounted(() => {
  glassRenderer?.mount();
  const root = document.getElementById('__nuxt') ?? document.body;
  detachControlSizeMotion = attachLayoutSizeMotion(root, {
    targets: SIZE_MOTION_TARGETS,
    singleLineLabels: SIZE_MOTION_LABELS,
    attributes: [
      'class',
      'data-size',
      'data-scale',
      'data-density',
      'data-compact',
      'data-variant',
      'data-surface',
      'data-empty-state-variant',
      'data-orientation',
      'hidden',
    ],
  });
});
onBeforeUnmount(() => {
  detachControlSizeMotion?.();
  detachControlSizeMotion = undefined;
  glassRenderer?.destroy();
});

const isBooting = ref(true);
const homeIntroPending = ref(route.path === '/');
const homeIntroPlaying = ref(false);
const homeIntroPlayed = ref(false);
const bottomChromeEntering = ref(false);
const bootRevealing = ref(false);
let bootDelayTimer: number | undefined;
let bootRevealFrame: number | undefined;
let bootFailsafeTimer: number | undefined;
let bootRevealCleanupTimer: number | undefined;
let bootDisposed = false;

function clearBootSchedule() {
  window.clearTimeout(bootDelayTimer);
  window.clearTimeout(bootFailsafeTimer);
  window.clearTimeout(bootRevealCleanupTimer);
  if (bootRevealFrame !== undefined) cancelAnimationFrame(bootRevealFrame);
  bootDelayTimer = undefined;
  bootFailsafeTimer = undefined;
  bootRevealFrame = undefined;
  bootRevealCleanupTimer = undefined;
}

function retireLoadingLayer(el: Element) {
  el.setAttribute('inert', '');
  el.setAttribute('aria-hidden', 'true');
}

function finishBoot() {
  if (!isBooting.value || bootDisposed) return;
  clearBootSchedule();
  bottomChromeEntering.value = homeIntroPlayed.value;
  // HomeIntro owns its reveal. Ordinary boot reveals only foreground copy;
  // neither the page nor the Dock becomes a glass compositing boundary.
  bootRevealing.value = !homeIntroPending.value && !homeIntroPlayed.value;
  if (bootRevealing.value) {
    const duration = cssTimeToMilliseconds(
      getComputedStyle(document.documentElement).getPropertyValue('--motion-loading-reveal'),
    );
    bootRevealCleanupTimer = window.setTimeout(() => {
      bootRevealing.value = false;
      bootRevealCleanupTimer = undefined;
    }, duration);
  }
  isBooting.value = false;
}

function finishBottomChromeEnter(event: AnimationEvent) {
  if (event.target !== event.currentTarget || event.animationName !== 'home-intro-chrome-enter') return;
  bottomChromeEntering.value = false;
}

function finishHomeIntro() {
  finishBoot();
  homeIntroPending.value = false;
  homeIntroPlaying.value = false;
}
let routeNavigationId = 0;
let activeSlideNavigationId = 0;
let settledEnterNavigationId = 0;
let pendingSlideResumeFrame: number | undefined;
let pendingSlideResumeTimer: number | undefined;
let pendingSlideResumeNavId = 0;
const activeLeavingPages = new Set<Element>();
const enteringPageNavigation = new WeakMap<Element, number>();
let removeRouteGuard: (() => void) | undefined;

function clearPendingSlideResume() {
  if (pendingSlideResumeFrame !== undefined) {
    cancelAnimationFrame(pendingSlideResumeFrame);
    pendingSlideResumeFrame = undefined;
  }
  window.clearTimeout(pendingSlideResumeTimer);
  pendingSlideResumeTimer = undefined;
  pendingSlideResumeNavId = 0;
}

function pruneLeavingPages() {
  for (const el of activeLeavingPages) {
    if (!el.isConnected) activeLeavingPages.delete(el);
  }
}

function hasMovingRoutePage(): boolean {
  const pages = viewContent.value?.querySelectorAll('.neoverse-page');
  if (!pages) return false;
  for (const page of pages) {
    if (
      page.classList.contains('route-forward-enter-active') ||
      page.classList.contains('route-forward-leave-active') ||
      page.classList.contains('route-back-enter-active') ||
      page.classList.contains('route-back-leave-active')
    ) {
      return true;
    }
    if (
      typeof page.getAnimations === 'function' &&
      page.getAnimations().some((animation) => animation.playState === 'running' || animation.pending)
    ) {
      return true;
    }
    if (Math.abs(page.getBoundingClientRect().left) > 0.5) {
      return true;
    }
    const transform = getComputedStyle(page).transform;
    if (!transform || transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)') continue;
    if (typeof DOMMatrixReadOnly === 'function') {
      const matrix = new DOMMatrixReadOnly(transform);
      if (Math.hypot(matrix.m41, matrix.m42) > 0.5) return true;
    } else {
      return true;
    }
  }
  return false;
}

function completeSlideResume(navId: number) {
  pruneLeavingPages();
  clearPendingSlideResume();
  if (navId !== routeNavigationId || activeSlideNavigationId !== navId || activeLeavingPages.size > 0) return;
  window.clearTimeout(routeTransitionFailsafe);
  routeTransitionFailsafe = undefined;
  activeSlideNavigationId = 0;
  glassRenderer?.resume();
}

function scheduleSlideGlassResume(navId: number) {
  pruneLeavingPages();
  if (navId !== routeNavigationId || activeSlideNavigationId !== navId || settledEnterNavigationId !== navId) {
    return;
  }
  if (
    pendingSlideResumeNavId === navId &&
    (pendingSlideResumeFrame !== undefined || pendingSlideResumeTimer !== undefined)
  ) {
    return;
  }
  clearPendingSlideResume();
  pendingSlideResumeNavId = navId;
  const deadline = performance.now() + 1200;
  let settledFrames = 0;
  const step = () => {
    pendingSlideResumeFrame = undefined;
    pruneLeavingPages();
    if (navId !== routeNavigationId || activeSlideNavigationId !== navId) return;
    if (activeLeavingPages.size > 0 || hasMovingRoutePage()) {
      settledFrames = 0;
      if (performance.now() < deadline) {
        pendingSlideResumeFrame = requestAnimationFrame(step);
        return;
      }
    } else {
      settledFrames += 1;
      if (settledFrames < 2) {
        pendingSlideResumeFrame = requestAnimationFrame(step);
        return;
      }
    }
    if (activeLeavingPages.size === 0) completeSlideResume(navId);
  };
  const scheduleFallback = (delayMs: number) => {
    window.clearTimeout(pendingSlideResumeTimer);
    pendingSlideResumeTimer = window.setTimeout(() => {
      pendingSlideResumeTimer = undefined;
      pruneLeavingPages();
      if (navId !== routeNavigationId || activeSlideNavigationId !== navId) return;
      if (!document.hidden && (activeLeavingPages.size > 0 || hasMovingRoutePage()) && performance.now() < deadline) {
        scheduleFallback(150);
        return;
      }
      if (activeLeavingPages.size === 0) completeSlideResume(navId);
    }, delayMs);
  };
  pendingSlideResumeFrame = requestAnimationFrame(step);
  scheduleFallback(650);
}

function handlePageLeaveDone(el: Element) {
  activeLeavingPages.delete(el);
  pruneLeavingPages();
  if (activeLeavingPages.size > 0) return;
  if (activeSlideNavigationId === routeNavigationId) {
    scheduleSlideGlassResume(routeNavigationId);
  } else if (activeSlideNavigationId === 0) {
    glassRenderer?.resume();
  }
}

const pageTransitionName = ref('route-forward');
const viewIndex = (path: string) =>
  Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.path === path),
  );
const pageTransition = computed(() => ({
  name: pageTransitionName.value,
  onBeforeLeave: (el: Element) => {
    (el as HTMLElement).style.setProperty('--route-leave-shift', `${-leaveScrollOffset}px`);
    activeLeavingPages.add(el);
    clearPendingSlideResume();
  },
  onAfterLeave: handlePageLeaveDone,
  onLeaveCancelled: handlePageLeaveDone,
  onBeforeEnter: (el: Element) => {
    enteringPageNavigation.set(el, routeNavigationId);
    armRouteTransitionFailsafe(routeNavigationId);
  },
  onAfterEnter: settleStageAfterEnter,
  onEnterCancelled: (el: Element) => {
    enteringPageNavigation.delete(el);
  },
}));
const skeletonView = computed(() => {
  if (route.path === '/projects') return 'projects';
  if (route.path === '/focus') return 'focus';
  if (route.path === '/pulse') return 'pulse';
  return 'home';
});
const isSectionPath = (path: string) => NAV_ITEMS.some((item) => item.path === path && item.path !== '/');
// transitionend 在后台/被遮挡的标签页可能永不触发，Vue Transition 没有
// 显式 timeout 时会一直等待，isRouteTransitioning 便永远无法复位——
// pulse 页会卡在骨架屏并显示旧数据。正常路径仍由 settleStageAfterEnter /
// completeCityTransition 提前复位，这里只挂一个兜底计时器。
let routeTransitionFailsafe: number | undefined;
const armRouteTransitionFailsafe = (navId: number, attempts = 0) => {
  window.clearTimeout(routeTransitionFailsafe);
  routeTransitionFailsafe = window.setTimeout(
    () => {
      if (navId !== routeNavigationId) return;
      pruneLeavingPages();
      if (!document.hidden && (activeLeavingPages.size > 0 || hasMovingRoutePage()) && attempts < 3) {
        armRouteTransitionFailsafe(navId, attempts + 1);
        return;
      }
      routeTransitionFailsafe = undefined;
      clearPendingSlideResume();
      activeLeavingPages.clear();
      activeSlideNavigationId = 0;
      isRouteTransitioning.value = false;
      glassRenderer?.resume();
    },
    attempts === 0 ? 1500 : 400,
  );
};

let scrollLockTimer: number | undefined;
// Captured before the scroll resets to 0 so the outgoing page can stay glued
// to what the visitor was looking at while it slides away.
let leaveScrollOffset = 0;

const lockScrollForTransition = (timeout = 620) => {
  document.documentElement.classList.add('route-transition-scroll-lock');
  window.clearTimeout(scrollLockTimer);
  // Renewed on every navigation (no nav lock, see below); also cleared once
  // the entering page has finished its transition.
  scrollLockTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('route-transition-scroll-lock');
  }, timeout);
};

// Keep the child-page backdrop painted until the leave transition ends. Dropping it
// at route-change time pulls the rug out from under the transparent
// projects/focus/pulse panels mid-slide and exposes a bare-background seam at
// the left edge once the leave transform shifts the page right.
const stageOrbitActive = ref(isSectionPath(route.path));
// `useRoute()` can still expose the old route while Nuxt is finishing the page
// transition. Keep the intended destination separately so a fast home-to-page
// transition cannot be mistaken for a transition that is returning home.
const stageTargetPath = ref(route.path);
const cityTransitionDirection = ref<'from-home' | 'to-home' | null>(null);
const homeContentSettled = ref(false);

function completeCityTransition(direction: 'from-home' | 'to-home') {
  if (cityTransitionDirection.value !== direction) return;

  if (direction === 'to-home') {
    if (stageTargetPath.value !== '/') return;
    // The Home handoff owns the last background frame. Keep the shared stage
    // mounted until CityBackdrop's camera fade has actually ended.
    stageOrbitActive.value = false;
    isRouteTransitioning.value = false;
    window.clearTimeout(routeTransitionFailsafe);
    routeTransitionFailsafe = undefined;
    document.documentElement.classList.remove('route-transition-scroll-lock');
    window.clearTimeout(scrollLockTimer);
  } else if (!isSectionPath(stageTargetPath.value)) {
    return;
  }

  cityTransitionDirection.value = null;
}

function settleStageAfterEnter(el?: Element) {
  const enterNavId = el ? enteringPageNavigation.get(el) : undefined;
  if (el) enteringPageNavigation.delete(el);
  if (routeNavigationId > 0 && enterNavId !== routeNavigationId) return;
  settledEnterNavigationId = enterNavId ?? routeNavigationId;
  pruneLeavingPages();
  // 整页平移结束后让共享 Glass 渲染器做一次完整刷新，使边缘与落定 DOM 对齐。
  if (activeSlideNavigationId === settledEnterNavigationId) {
    scheduleSlideGlassResume(settledEnterNavigationId);
  } else if (activeSlideNavigationId === 0 && activeLeavingPages.size === 0) {
    glassRenderer?.resume();
  }
  const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isNormalHomeReturn =
    stageTargetPath.value === '/' && cityTransitionDirection.value === 'to-home' && !isReducedMotion;
  if (!isNormalHomeReturn) isRouteTransitioning.value = false;
  if (activeSlideNavigationId === 0) {
    window.clearTimeout(routeTransitionFailsafe);
    routeTransitionFailsafe = undefined;
  }
  document.documentElement.classList.remove('route-transition-scroll-lock');
  window.clearTimeout(scrollLockTimer);

  if (stageTargetPath.value === '/') {
    // Vue can finish the page enter before the shared city animation reaches
    // its final frame. Reduced motion has no animation event; normal motion
    // is finalized by CityBackdrop when the camera fade ends.
    if (!cityTransitionDirection.value || isReducedMotion) {
      stageOrbitActive.value = false;
      cityTransitionDirection.value = null;
    }
  } else if (!isSectionPath(stageTargetPath.value)) {
    stageOrbitActive.value = false;
    cityTransitionDirection.value = null;
  }
  if (stageTargetPath.value !== '/') homeContentSettled.value = false;
}

// 过渡相关状态必须在导航起点同步就绪：实测 route.path 的 pre-flush watcher
// 会晚于过渡开始才触发，导致本次过渡用到上一次的过渡名（方向错乱）。因此
// 全部逻辑放在 router.beforeEach 里 —— 它严格早于任何渲染/过渡。
if (import.meta.client) {
  removeRouteGuard = useRouter().beforeEach((to, from) => {
    if (!from || to.path === from.path) return;
    routeNavigationId += 1;
    settledEnterNavigationId = 0;
    pruneLeavingPages();
    clearPendingSlideResume();
    if (homeIntroPending.value) finishHomeIntro();
    homeIntroPlayed.value = false;
    bottomChromeEntering.value = false;
    bootRevealing.value = false;
    window.clearTimeout(bootRevealCleanupTimer);
    bootRevealCleanupTimer = undefined;
    isRouteTransitioning.value = true;
    armRouteTransitionFailsafe(routeNavigationId);
    // 主页与三个正式子页共享同一段城市构图：涉及主页时由背景完成
    // 推近/拉远，子页内容只做轻微位移；只有 dock 内的非主页之间才整屏平移。
    if (to.path === '/') {
      pageTransitionName.value = 'route-to-home';
      cityTransitionDirection.value = isSectionPath(from.path) ? 'to-home' : null;
      homeContentSettled.value = isSectionPath(from.path);
    } else if (from.path === '/') {
      pageTransitionName.value = 'route-from-home';
      cityTransitionDirection.value = isSectionPath(to.path) ? 'from-home' : null;
    } else {
      pageTransitionName.value = viewIndex(to.path) >= viewIndex(from.path) ? 'route-forward' : 'route-back';
    }
    // 子页之间的整屏横滑只做位移：暂停共享 Glass 渲染器的逐帧重枚举与遮挡
    // 命中测试，过渡结束（settleStageAfterEnter / 兜底计时器）再一次性刷新。
    // 主页往返涉及缩放/相机编排，不走轻量路径。
    if (pageTransitionName.value === 'route-forward' || pageTransitionName.value === 'route-back') {
      activeSlideNavigationId = routeNavigationId;
      glassRenderer?.suspend(viewContent.value ? { exclude: viewContent.value } : undefined);
    } else {
      activeSlideNavigationId = 0;
      if (activeLeavingPages.size === 0) glassRenderer?.resume();
    }
    stageTargetPath.value = to.path;
    if (isSectionPath(to.path)) {
      stageOrbitActive.value = true;
    } else if (to.path !== '/') {
      cityTransitionDirection.value = null;
    }
    // Captured before the scroll resets to 0 so the outgoing page can stay
    // glued to what the visitor was looking at while it slides away.
    leaveScrollOffset = window.scrollY;
    lockScrollForTransition(to.path === '/' || from.path === '/' ? 920 : 620);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

useHead({
  htmlAttrs: { lang: computed(() => (locale.value === 'zh-CN' ? 'zh-CN' : 'en')) },
});

onMounted(async () => {
  // Start both message loads while the opening intro covers the page.
  void Promise.allSettled(STARTUP_LOCALE_CODES.map((code) => loadLocaleMessages(code)));
  const legacyView = window.location.hash.slice(1);
  const legacyTarget = NAV_ITEMS.find((item) => item.id === legacyView && item.path !== '/');
  if (route.path === '/' && legacyTarget) await navigateTo(legacyTarget.path, { replace: true });
  if (bootDisposed) return;
  if (homeIntroPending.value && route.path === '/') {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      homeIntroPlayed.value = true;
      homeIntroPlaying.value = true;
      return;
    }
    finishHomeIntro();
    return;
  }
  homeIntroPending.value = false;
  bootDelayTimer = window.setTimeout(() => {
    bootDelayTimer = undefined;
    // Background tabs can suspend rAF. Keep the wall-clock fallback, and
    // cancel both scheduled paths as soon as either one releases the page.
    bootRevealFrame = requestAnimationFrame(finishBoot);
    bootFailsafeTimer = window.setTimeout(finishBoot, 400);
  }, 420);
});

onBeforeUnmount(() => {
  bootDisposed = true;
  clearBootSchedule();
  clearPendingSlideResume();
  window.clearTimeout(routeTransitionFailsafe);
  window.clearTimeout(scrollLockTimer);
  activeLeavingPages.clear();
  removeRouteGuard?.();
  removeRouteGuard = undefined;
});
</script>

<template>
  <a class="skip-link" href="#main-content">{{ t('common.skipToContent') }}</a>
  <HomeIntro
    v-if="homeIntroPending"
    :playing="homeIntroPlaying"
    @reveal="finishBoot"
    @complete="finishHomeIntro"
  />
  <Transition name="nv" @before-leave="retireLoadingLayer">
    <DashboardSkeleton v-if="!homeIntroPending && isBooting" :view="skeletonView" v-bind="presence('fade')" />
  </Transition>
  <div
    class="app-view-stage"
    :class="{
      'app-view-stage--orbit': stageOrbitActive,
      'app-view-stage--city-from-home': cityTransitionDirection === 'from-home',
      'app-view-stage--city-to-home': cityTransitionDirection === 'to-home',
      'app-view-stage--home-restored': homeContentSettled,
      'app-view-stage--intro-played': homeIntroPlayed,
      'app-view-stage--intro-pending': homeIntroPending,
      'app-view-stage--boot-revealed': bootRevealing,
    }"
  >
    <div class="app-view-background" aria-hidden="true">
      <HomeCosmos :active="route.path === '/'"/>
    </div>
    <CityBackdrop
      :active="stageOrbitActive"
      :direction="cityTransitionDirection"
      @transition-end="completeCityTransition"
    />
    <div
      ref="viewContent" class="app-view-content"
      :class="{ 'app-view-content--booting': isBooting }"
      :aria-hidden="isBooting"
      :inert="isBooting"
    >
      <NuxtPage :transition="pageTransition" />
    </div>
  </div>
  <div
    class="bottom-chrome"
    :class="{ 'bottom-chrome--intro-reveal': bottomChromeEntering, 'bottom-chrome--boot-revealed': bootRevealing }"
    :aria-hidden="isBooting"
    :inert="isBooting"
    @animationend="finishBottomChromeEnter"
    @animationcancel="finishBottomChromeEnter"
  >
    <NavigationBottomDock />
    <SiteFooter />
  </div>
  <ClientOnly>
    <UiScrollbar :refresh-key="route.fullPath" />
  </ClientOnly>
</template>

<style>
.bottom-chrome {
  position: fixed;
  z-index: var(--neoverse-layout-layer-toast);
  right: 0;
  bottom: 0;
  left: 0;
  display: grid;
  grid-template-rows: var(--dock-height) var(--footer-track-height);
  align-items: center;
  justify-items: center;
  gap: var(--dock-footer-gap);
  padding: 0 max(0.6rem, env(safe-area-inset-right, 0px)) var(--bottom-chrome-edge-space)
    max(0.6rem, env(safe-area-inset-left, 0px));
  isolation: isolate;
  pointer-events: none;
}
#__nuxt .app-view-content--booting {
  display: block;
  visibility: hidden;
}
#__nuxt .bottom-chrome[inert] {
  display: grid;
  visibility: hidden;
  opacity: 0;
}
/* Fade only ordinary foreground copy. The fading skeleton supplies the
   full-page handoff without compositing any real glass surface or ancestor. */
.app-view-stage--boot-revealed :is(.panel-title, .panel-description, .project-card__copy),
.bottom-chrome--boot-revealed :is(svg, .ui-navigation-item__label, .ui-control-surface__indicator, .ui-segmented-control__option, .site-footer__filing) {
  animation: boot-content-reveal var(--motion-loading-reveal) var(--motion-ease-emphasized) backwards;
}
@keyframes boot-content-reveal {
  from { opacity: 0; }
  to { opacity: 1; }
}
/* Incoming content owns intrinsic size from its first frame. The outgoing
   branch is only a clipped overlay, so removing it cannot shrink the carrier. */
.loading-swap { position: relative; display: grid; min-width: 0; }
.loading-swap > * { grid-area: 1 / 1; min-width: 0; }
.loading-swap > .nv-leave-active { position: absolute; inset: 0; overflow: hidden; }
.app-view-content--booting .home-panel__header,
.app-view-content--booting .home-avatar,
.app-view-content--booting .home-panel__copy,
.app-view-content--booting .home-socials a,
.app-view-content--booting .home-panel__status {
  opacity: 0 !important;
  animation: none !important;
}
/* These overrides belong only to the initial home instance. Route navigation
   clears intro-played and keeps the existing city handoff untouched. */
.app-view-stage.app-view-stage--intro-played .home-panel__header {
  opacity: 1;
  animation: none;
  filter: none;
  transform: none;
  will-change: auto;
}
.app-view-stage.app-view-stage--intro-pending .home-brand { visibility: hidden; }
.app-view-stage.app-view-stage--intro-played :is(.home-avatar, .home-panel__copy, .home-socials a) {
  animation-name: home-intro-content-enter;
  animation-duration: var(--motion-intro-content);
  animation-timing-function: linear;
  animation-delay: 0ms;
  will-change: auto;
}
.app-view-stage.app-view-stage--intro-played .home-panel__copy { animation-delay: var(--motion-intro-content-stagger); }
.app-view-stage.app-view-stage--intro-played .home-socials a {
  animation-delay: calc(2 * var(--motion-intro-content-stagger) + var(--home-intro-link-index) * var(--motion-intro-content-stagger));
}
.app-view-stage.app-view-stage--intro-played .home-panel__status {
  animation-delay: calc(4 * var(--motion-intro-content-stagger));
}
.bottom-chrome--intro-reveal {
  /* Release the opacity/transform compositing boundary after entry so the
     glass Dock can sample the page backdrop, even if animationend is missed. */
  animation: home-intro-chrome-enter var(--motion-intro-chrome) var(--motion-ease-emphasized)
    calc(2 * var(--motion-intro-content-stagger)) backwards;
}
@keyframes home-intro-content-enter {
  0% {
    opacity: 0;
    filter: blur(var(--motion-intro-content-blur));
    transform: translate3d(0, var(--motion-intro-content-distance), 0);
  }
  /* Raise opacity while still blurred so the focus change remains visible. */
  15% {
    opacity: 0.65;
    filter: blur(var(--motion-intro-content-blur));
    transform: translate3d(0, calc(var(--motion-intro-content-distance) * 0.75), 0);
  }
  45% {
    opacity: 1;
    filter: blur(calc(var(--motion-intro-content-blur) * 0.5));
    transform: translate3d(0, calc(var(--motion-intro-content-distance) * 0.25), 0);
  }
  100% { opacity: 1; filter: blur(0); transform: translate3d(0, 0, 0); }
}
@keyframes home-intro-chrome-enter {
  from { opacity: 0; transform: translate3d(0, var(--motion-intro-content-distance), 0); }
  to { opacity: 1; transform: none; }
}
/* 手机桌面式整屏横滑：两页同速平移、全程不透明。enter/leave 的 active 类
   声明完全相同的 transform 过渡，快速连点打断时浏览器对同一属性做平滑
   retarget——中途改道不跳变，中间页自然从当前位置继续滑出（飞过效果）。 */
.route-forward-enter-active,
.route-forward-leave-active,
.route-back-enter-active,
.route-back-leave-active {
  transition: transform var(--motion-route-slide) var(--motion-ease-emphasized);
  will-change: transform;
}
.route-forward-enter-active,
.route-back-enter-active { position: relative; z-index: 1; }
/* 只锚 top/left/right 而不设 bottom/height：离开页高度保持内容自然高度，
   不被较矮的进入页压缩裁切（滚动补偿位移后仍完整可见）。 */
.route-forward-leave-active,
.route-back-leave-active { position: absolute; z-index: 0; top: 0; left: 0; right: 0; pointer-events: none; }
.route-forward-enter-from { transform: translate3d(100%, 0, 0); }
.route-forward-leave-to { transform: translate3d(-100%, var(--route-leave-shift, 0px), 0); }
.route-back-enter-from { transform: translate3d(-100%, 0, 0); }
.route-back-leave-to { transform: translate3d(100%, var(--route-leave-shift, 0px), 0); }
/* Home and the child pages share one skyline. The fixed city backdrop performs
   the spatial pull-back/push-in while child content enters without placing its
   glass cards inside an opacity-composited ancestor. */
.route-to-home-enter-active {
  transition: opacity var(--motion-city-content) var(--motion-ease-standard)
    var(--motion-city-return-content-delay);
}
.route-from-home-enter-active {
  animation: route-child-content-reveal var(--motion-city-handoff) linear both;
}
.route-from-home-enter-active [data-surface='glass-elevated'] {
  animation: route-child-card-enter var(--motion-card-entry-duration) var(--motion-ease-emphasized)
    var(--motion-city-content-delay) both;
}
.route-to-home-leave-active,
.route-from-home-leave-active {
  transition: opacity var(--motion-fast) var(--motion-ease-standard);
  will-change: opacity;
}
.route-to-home-enter-active { position: relative; z-index: 1; }
.route-to-home-leave-active { position: absolute; z-index: 2; top: var(--route-leave-shift, 0px); left: 0; right: 0; pointer-events: none; }
.route-to-home-enter-from,
.route-to-home-leave-to,
.route-from-home-leave-to { opacity: 0; }
.route-from-home-enter-active { position: relative; z-index: 2; }
.route-from-home-leave-active { position: absolute; z-index: 1; top: var(--route-leave-shift, 0px); left: 0; right: 0; pointer-events: none; }
.route-from-home-enter-from { transform: none; }
@keyframes route-child-content-reveal {
  0%,
  46% { visibility: hidden; }
  47%,
  100% { visibility: visible; }
}
@keyframes route-child-card-enter {
  from {
    opacity: 0;
    filter: blur(var(--motion-card-entry-blur));
    transform: translate3d(0, var(--motion-card-entry-distance), 0) scale(var(--motion-card-entry-scale));
  }
  to {
    opacity: 1;
    filter: blur(0);
    transform: translate3d(0, 0, 0) scale(1);
  }
}
html.route-transition-scroll-lock { overflow: hidden !important; }
@media (prefers-reduced-motion: reduce) {
  .app-view-stage--boot-revealed :is(.panel-title, .panel-description, .project-card__copy),
  .bottom-chrome--boot-revealed :is(svg, .ui-navigation-item__label, .ui-control-surface__indicator, .ui-segmented-control__option, .site-footer__filing) { animation-duration: var(--motion-reduced-feedback); }
  .app-view-stage.app-view-stage--intro-played :is(.home-avatar, .home-panel__copy, .home-socials a),
  .bottom-chrome--intro-reveal {
    opacity: 1;
    animation: none;
    filter: none;
    transform: none;
  }
  .route-forward-enter-active,
  .route-forward-leave-active,
  .route-back-enter-active,
  .route-back-leave-active {
    transition: opacity var(--motion-reduced-feedback) var(--motion-ease-standard);
    will-change: opacity;
  }
  .route-forward-enter-from,
  .route-back-enter-from,
  .route-forward-leave-to,
  .route-back-leave-to {
    transform: translate3d(0, var(--route-leave-shift, 0px), 0);
    opacity: 0;
  }
  .route-to-home-enter-active,
  .route-to-home-leave-active,
  .route-from-home-leave-active {
    transition: opacity var(--motion-reduced-feedback) var(--motion-ease-standard);
    will-change: opacity;
  }
  .route-from-home-enter-active {
    animation: none;
    transition: none;
    will-change: auto;
  }
  .route-from-home-enter-active [data-surface='glass-elevated'] {
    animation: none;
  }
  .route-to-home-enter-from,
  .route-to-home-leave-to,
  .route-from-home-leave-to {
    opacity: 0;
  }
  .route-from-home-enter-from { transform: none; }
}
@media print { .bottom-chrome { display: none; } }
</style>
