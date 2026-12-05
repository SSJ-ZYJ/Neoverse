<script setup lang="ts">
import { createGlassRenderer } from '@neoverse-ui/glass-runtime';
import { attachLayoutSizeMotion, captureLayoutHandoff, prefersReducedMotion } from '@neoverse-ui/motion';
import { presence, UiScrollbar } from '@neoverse-ui/vue';
import { NAV_ITEMS } from '#shared/constants';
import { localizedPath, viewPath } from '#shared/seo';
import { cssTimeToMilliseconds } from '~/utils/homeIntroTiming';
import { cancelLayoutHandoff, playLayoutHandoff } from '~/utils/layoutHandoff';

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
const homeIntroPending = ref(viewPath(route.path) === '/');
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

function activePanel() {
  return viewContent.value?.querySelector<HTMLElement>('.dashboard-panel');
}

async function animateBootLayout(outgoing: Element) {
  // The persistent size observer cannot follow landmarks across DOM replacement.
  const previous = captureLayoutHandoff(outgoing);
  if (previous.size === 0) return;
  const navigation = routeNavigationId;
  await nextTick();
  const incoming = activePanel();
  if (!incoming || bootDisposed || navigation !== routeNavigationId) return;

  playLayoutHandoff(incoming, previous);
}

function retireLoadingLayer(el: Element) {
  if (bootRevealing.value && !document.hidden && !prefersReducedMotion()) void animateBootLayout(el);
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
  document.documentElement.classList.add('neoverse-ready');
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
let settledEnterNavigationId = 0;
let routeTransitionFailsafe: number | undefined;
const activeLeavingPages = new Set<Element>();
const enteringPageNavigation = new WeakMap<Element, number>();
let removeRouteHook: (() => void) | undefined;

function settleRouteTransition(navId: number, timedOut = false) {
  if (navId !== routeNavigationId || !isRouteTransitioning.value) return;
  for (const page of activeLeavingPages) {
    if (!page.isConnected) activeLeavingPages.delete(page);
  }
  if (!timedOut && (settledEnterNavigationId !== navId || activeLeavingPages.size > 0 || cityTransitionDirection.value))
    return;

  window.clearTimeout(routeTransitionFailsafe);
  routeTransitionFailsafe = undefined;
  activeLeavingPages.clear();
  cityTransitionDirection.value = null;
  if (!isSectionPath(stageTargetPath.value)) stageOrbitActive.value = false;
  isRouteTransitioning.value = false;
  document.documentElement.classList.remove('route-transition-scroll-lock');
  window.clearTimeout(scrollLockTimer);
}

function armRouteTransitionFailsafe(navId: number) {
  window.clearTimeout(routeTransitionFailsafe);
  // A hidden tab may not dispatch its normal animation-end events.
  routeTransitionFailsafe = window.setTimeout(() => settleRouteTransition(navId, true), 1500);
}

function holdSlidesForHome() {
  const pages = viewContent.value?.querySelectorAll<HTMLElement>(
    '[data-route-motion^="slide-"]:is(.route-view-enter-active, .route-view-leave-active)',
  );
  if (!pages?.length) return;
  // Read every visible position before changing any transition styles.
  const positions = Array.from(pages, (page) => getComputedStyle(page).transform);
  pages.forEach((page, index) => {
    page.style.setProperty('--route-home-departure-transform', positions[index] ?? 'none');
    page.classList.add('route-home-departure');
    if (page.classList.contains('route-view-leave-active')) {
      // The sampled transform already includes this page's scroll compensation.
      page.style.setProperty('--route-leave-shift', '0px');
      page.dataset.routeMotion = 'to-home';
    }
  });
}

function releaseHomeDeparture(el: HTMLElement) {
  if (!el.classList.contains('route-home-departure')) return;
  el.classList.remove('route-home-departure');
  el.style.removeProperty('--route-home-departure-transform');
}

function handlePageLeaveDone(el: Element) {
  activeLeavingPages.delete(el);
  releaseHomeDeparture(el as HTMLElement);
  settleRouteTransition(routeNavigationId);
}

let pageMotion: 'slide-forward' | 'slide-back' | 'to-home' | 'from-home' = 'slide-forward';
const viewIndex = (path: string) =>
  Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.path === viewPath(path)),
  );
// Nuxt can retain a leaving branch's transition props during a rapid switch.
// Use one Vue transition name and choose the motion on the actual DOM node.
const pageTransition = {
  name: 'route-view',
  onBeforeLeave: (el: Element) => {
    const page = el as HTMLElement;
    page.dataset.routeMotion = page.classList.contains('route-home-departure') ? 'to-home' : pageMotion;
    page.style.setProperty('--route-leave-shift', `${-leaveScrollOffset}px`);
    activeLeavingPages.add(el);
  },
  onAfterLeave: handlePageLeaveDone,
  onLeaveCancelled: handlePageLeaveDone,
  onBeforeEnter: (el: Element) => {
    const page = el as HTMLElement;
    releaseHomeDeparture(page);
    page.dataset.routeMotion = pageMotion;
    page.classList.toggle('route-home-return', pageMotion === 'to-home');
    enteringPageNavigation.set(el, routeNavigationId);
    armRouteTransitionFailsafe(routeNavigationId);
  },
  onAfterEnter: (el: Element) => {
    const navId = enteringPageNavigation.get(el);
    enteringPageNavigation.delete(el);
    if (navId !== routeNavigationId) return;
    settledEnterNavigationId = navId;
    settleRouteTransition(navId);
  },
  onEnterCancelled: (el: Element) => {
    enteringPageNavigation.delete(el);
  },
};
const skeletonView = computed(() => {
  if (viewPath(route.path) === '/projects') return 'projects';
  if (viewPath(route.path) === '/focus') return 'focus';
  if (viewPath(route.path) === '/pulse') return 'pulse';
  return 'home';
});
const isSectionPath = (path: string) => NAV_ITEMS.some((item) => item.path === viewPath(path) && item.path !== '/');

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
const stageTargetPath = ref(viewPath(route.path));
const cityTransitionDirection = ref<'from-home' | 'to-home' | null>(null);

function completeCityTransition(direction: 'from-home' | 'to-home') {
  if (cityTransitionDirection.value !== direction) return;
  if (direction === 'to-home') {
    if (stageTargetPath.value !== '/') return;
    // Keep the camera until the final frame matches the persistent Home canvas.
    stageOrbitActive.value = false;
  } else if (!isSectionPath(stageTargetPath.value)) {
    return;
  }
  cityTransitionDirection.value = null;
  settleRouteTransition(routeNavigationId);
}

// A successful router commit is synchronous with this hook and still precedes
// Vue's page patch. Do not start camera/scroll work during lazy loading or guards.
if (import.meta.client) {
  removeRouteHook = useRouter().afterEach((to, from, failure) => {
    if (failure || !from.matched.length || viewPath(to.path) === viewPath(from.path)) return;
    routeNavigationId += 1;
    cancelLayoutHandoff(activePanel());
    settledEnterNavigationId = 0;
    if (homeIntroPending.value) finishHomeIntro();
    homeIntroPlayed.value = false;
    bottomChromeEntering.value = false;
    bootRevealing.value = false;
    window.clearTimeout(bootRevealCleanupTimer);
    bootRevealCleanupTimer = undefined;
    isRouteTransitioning.value = true;
    armRouteTransitionFailsafe(routeNavigationId);
    const animateCamera = !prefersReducedMotion();
    // 主页与三个正式子页共享同一段城市构图：涉及主页时由背景完成
    // 推近/拉远，子页内容只做轻微位移；只有 dock 内的非主页之间才整屏平移。
    if (viewPath(to.path) === '/') {
      holdSlidesForHome();
      pageMotion = 'to-home';
      cityTransitionDirection.value = animateCamera && isSectionPath(from.path) ? 'to-home' : null;
    } else if (viewPath(from.path) === '/') {
      pageMotion = 'from-home';
      cityTransitionDirection.value = animateCamera && isSectionPath(to.path) ? 'from-home' : null;
    } else {
      pageMotion = viewIndex(to.path) >= viewIndex(from.path) ? 'slide-forward' : 'slide-back';
    }
    stageTargetPath.value = viewPath(to.path);
    if (isSectionPath(to.path)) {
      stageOrbitActive.value = true;
    } else if (viewPath(to.path) !== '/') {
      cityTransitionDirection.value = null;
    }
    // Captured before the scroll resets to 0 so the outgoing page can stay
    // glued to what the visitor was looking at while it slides away.
    leaveScrollOffset = window.scrollY;
    lockScrollForTransition(viewPath(to.path) === '/' || viewPath(from.path) === '/' ? 920 : 620);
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
  if (viewPath(route.path) === '/' && legacyTarget)
    await navigateTo(localizedPath(legacyTarget.path, locale.value === 'zh-CN' ? 'zh-CN' : 'en'), { replace: true });
  if (bootDisposed) return;
  if (homeIntroPending.value && viewPath(route.path) === '/') {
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
  cancelLayoutHandoff(activePanel());
  window.clearTimeout(routeTransitionFailsafe);
  window.clearTimeout(scrollLockTimer);
  activeLeavingPages.clear();
  removeRouteHook?.();
  removeRouteHook = undefined;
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
      'app-view-stage--city-to-home': cityTransitionDirection === 'to-home',
      'app-view-stage--intro-played': homeIntroPlayed,
      'app-view-stage--intro-pending': homeIntroPending,
      'app-view-stage--boot-revealed': bootRevealing,
    }"
  >
    <div class="app-view-background" aria-hidden="true">
      <HomeCosmos :active="stageTargetPath === '/'" />
    </div>
    <CityBackdrop
      :active="stageOrbitActive"
      :direction="cityTransitionDirection"
      @transition-end="completeCityTransition"
    />
    <div
      ref="viewContent" class="app-view-content"
      :class="{ 'app-view-content--booting': isBooting }"
    >
      <NuxtPage :page-key="(page) => viewPath(page.path)" :transition="pageTransition" />
    </div>
  </div>
  <div
    class="bottom-chrome"
    :class="{ 'bottom-chrome--booting': isBooting, 'bottom-chrome--intro-reveal': bottomChromeEntering, 'bottom-chrome--boot-revealed': bootRevealing }"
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
html.neoverse-boot-active #__nuxt .app-view-content--booting {
  display: block;
  visibility: hidden;
}
html.neoverse-boot-active #__nuxt .bottom-chrome--booting {
  display: grid;
  visibility: hidden;
  opacity: 0;
}
/* Keep the retiring overlay painted during its presence exit, but not interactive. */
#__nuxt .dashboard-loading[inert] {
  display: block;
  pointer-events: none;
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
html.neoverse-boot-active .app-view-content--booting .home-panel__header,
html.neoverse-boot-active .app-view-content--booting .home-avatar,
html.neoverse-boot-active .app-view-content--booting .home-panel__copy,
html.neoverse-boot-active .app-view-content--booting .home-socials a,
html.neoverse-boot-active .app-view-content--booting .home-panel__status {
  opacity: 0 !important;
  animation: none !important;
}
/* Only the first visit docks the logo directly into the header. */
.app-view-stage.app-view-stage--intro-played .home-panel__header {
  opacity: 1;
  animation: none;
  filter: none;
  transform: none;
  will-change: auto;
}
html.neoverse-boot-active .app-view-stage.app-view-stage--intro-pending .home-brand { visibility: hidden; }
.app-view-stage .route-home-return :is(.home-panel__header, .home-avatar, .home-panel__copy, .home-socials a),
.app-view-stage.app-view-stage--intro-played :is(.home-avatar, .home-panel__copy, .home-socials a) {
  animation-name: home-intro-content-enter;
  animation-duration: var(--motion-intro-content);
  animation-timing-function: linear;
  animation-delay: 0ms;
  will-change: auto;
}
:is(.app-view-stage.app-view-stage--intro-played, .route-home-return) .home-panel__copy {
  animation-delay: var(--motion-intro-content-stagger);
}
:is(.app-view-stage.app-view-stage--intro-played, .route-home-return) .home-socials a {
  animation-delay: calc(2 * var(--motion-intro-content-stagger) + var(--home-intro-link-index) * var(--motion-intro-content-stagger));
}
:is(.app-view-stage.app-view-stage--intro-played, .route-home-return) .home-panel__status {
  animation-delay: calc(4 * var(--motion-intro-content-stagger));
}
@media (prefers-reduced-motion: no-preference) {
  /* The camera handoff releases the same entrance used after the logo lands. */
  .app-view-stage--city-to-home .route-home-return,
  .route-home-return.route-view-leave-active {
    --home-entry-animation-play-state: paused;
  }
  .app-view-stage--city-to-home .route-home-return
    :is(.home-panel__header, .home-avatar, .home-panel__copy, .home-socials, .home-panel__status) {
    visibility: hidden;
  }
  .route-home-return .home-panel__shade {
    animation: boot-content-reveal var(--motion-city-home-match-duration) linear
      var(--motion-city-home-match-delay) backwards;
  }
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
/* Only section-to-section navigation has horizontal motion. */
.route-view-enter-active[data-route-motion^='slide-'],
.route-view-leave-active[data-route-motion^='slide-'] {
  transition: transform var(--motion-route-slide) var(--motion-ease-emphasized);
  will-change: transform;
}
.route-view-enter-active { position: relative; z-index: 1; }
/* Leaving pages keep their natural height and the scroll position they left from. */
.route-view-leave-active { position: absolute; z-index: 0; top: 0; left: 0; right: 0; pointer-events: none; }
.route-view-enter-from[data-route-motion='slide-forward'] { transform: translate3d(100%, 0, 0); }
.route-view-leave-to[data-route-motion='slide-forward'] { transform: translate3d(-100%, var(--route-leave-shift, 0px), 0); }
.route-view-enter-from[data-route-motion='slide-back'] { transform: translate3d(-100%, 0, 0); }
.route-view-leave-to[data-route-motion='slide-back'] { transform: translate3d(100%, var(--route-leave-shift, 0px), 0); }

.route-view-enter-active[data-route-motion='from-home'] {
  z-index: 2;
  animation: route-child-content-reveal var(--motion-city-handoff) linear both;
}
.route-view-enter-active[data-route-motion='from-home'] [data-surface='glass-elevated'] {
  animation: route-child-card-enter var(--motion-card-entry-duration) var(--motion-ease-emphasized)
    var(--motion-city-content-delay) both;
}
.route-view-leave-active:is([data-route-motion='to-home'], [data-route-motion='from-home']) {
  z-index: 1;
  top: var(--route-leave-shift, 0px);
  transition: opacity var(--motion-fast) var(--motion-ease-standard);
  will-change: opacity;
}
.route-view-leave-to:is([data-route-motion='to-home'], [data-route-motion='from-home']) { opacity: 0; }
.route-view-leave-active[data-route-motion='to-home'] { z-index: 2; }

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
  .app-view-stage .route-home-return :is(.home-panel__header, .home-avatar, .home-panel__copy, .home-socials a),
  .bottom-chrome--intro-reveal {
    opacity: 1;
    animation: none;
    filter: none;
    transform: none;
  }
  .route-view-enter-active[data-route-motion^='slide-'],
  .route-view-leave-active[data-route-motion^='slide-'],
  .route-view-leave-active:is([data-route-motion='to-home'], [data-route-motion='from-home']) {
    transition: opacity var(--motion-reduced-feedback) var(--motion-ease-standard);
    will-change: opacity;
  }
  .route-view-enter-from[data-route-motion^='slide-'],
  .route-view-leave-to[data-route-motion^='slide-'] {
    transform: translate3d(0, var(--route-leave-shift, 0px), 0);
    opacity: 0;
  }
  .route-view-enter-active[data-route-motion='from-home'],
  .route-view-enter-active[data-route-motion='from-home'] [data-surface='glass-elevated'] {
    animation: none;
  }
}
.neoverse-page.route-home-departure {
  transform: var(--route-home-departure-transform);
  transition-property: opacity;
  will-change: opacity;
}
@media print { .bottom-chrome { display: none; } }
</style>
