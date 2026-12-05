<script setup lang="ts">
import {
  CITY_MOTION_DURATION,
  CITY_MOTION_KEYFRAMES,
  CITY_WINDOW_HANDOFF_DURATION,
  getCityMotionElapsed,
  getCityMotionFrame,
  getCityWindowTransform,
} from '~/composables/useCityMotionClock';

type CityTransitionDirection = 'from-home' | 'to-home';

const props = defineProps<{ active: boolean; direction: CityTransitionDirection | null }>();
const emit = defineEmits<{ 'transition-end': [direction: CityTransitionDirection] }>();

const backdrop = ref<HTMLElement | null>(null);
const track = ref<HTMLElement | null>(null);
const camera = ref<HTMLElement | null>(null);
const overlay = ref<HTMLElement | null>(null);
let trackAnimation: Animation | undefined;

function applyWindowVars(direction: CityTransitionDirection | null, elapsed = getCityMotionElapsed(performance.now())) {
  const element = backdrop.value;
  if (!element || !import.meta.client) return;
  if (direction !== 'from-home' && direction !== 'to-home') {
    element.style.removeProperty('--city-window-scale');
    element.style.removeProperty('--city-window-shift-x');
    element.style.removeProperty('--city-window-shift-y');
    return;
  }
  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  if (!viewW || !viewH) return;
  const targetElapsed = direction === 'to-home' ? elapsed + CITY_WINDOW_HANDOFF_DURATION : elapsed;
  const trackFrame = getCityMotionFrame(targetElapsed);
  const t = getCityWindowTransform(viewW, viewH, trackFrame);
  element.style.setProperty('--city-window-scale', String(t.scale));
  element.style.setProperty('--city-window-shift-x', `${t.shiftX}%`);
  element.style.setProperty('--city-window-shift-y', `${t.shiftY}%`);
}

const handleAnimationEnd = (event: AnimationEvent) => {
  if (props.direction === 'from-home' && event.animationName === 'section-city-pull-back') {
    emit('transition-end', 'from-home');
  }
  if (props.direction === 'to-home' && event.animationName === 'section-city-push-in') {
    // Release the persistent Home Canvas and the child track from the exact
    // same route-spanning frame. Keep the clock continuous so returning Home
    // never jumps back to the first frame.
    const handoffTimestamp = performance.now();
    if (trackAnimation) trackAnimation.currentTime = getCityMotionElapsed(handoffTimestamp);
    emit('transition-end', 'to-home');
  }
};

onMounted(() => {
  applyWindowVars(props.direction);

  const element = track.value;
  if (!element) return;

  const frames = CITY_MOTION_KEYFRAMES.map(({ offset, x, y, scale }) => ({
    offset,
    transform: `translate3d(${x}%, ${y}%, 0) scale(${scale})`,
  }));

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    element.style.transform = frames[0]?.transform ?? 'scale(var(--city-motion-initial-scale))';
    return;
  }

  trackAnimation = element.animate(frames, {
    duration: CITY_MOTION_DURATION,
    iterations: Number.POSITIVE_INFINITY,
    easing: 'linear',
  });
  trackAnimation.currentTime = getCityMotionElapsed();
});

watch(
  () => props.direction,
  (direction, previous) => {
    const root = backdrop.value;
    if (root) {
      // This component owns the direction attribute, so its old animation is
      // still measurable here, before Vue patches the new direction.
      const oldCamera = direction && previous && camera.value ? getComputedStyle(camera.value) : undefined;
      const oldOverlay = direction && previous && overlay.value ? getComputedStyle(overlay.value) : undefined;
      const transform = oldCamera?.transform ?? '';
      const opacity = oldCamera?.opacity ?? '';
      const overlayOpacity = oldOverlay?.opacity ?? '';
      root.style.setProperty('--city-handoff-transform', transform);
      root.style.setProperty('--city-handoff-camera-opacity', opacity);
      root.style.setProperty('--city-handoff-overlay-opacity', overlayOpacity);
    }
    const timestamp = performance.now();
    const elapsed = getCityMotionElapsed(timestamp);
    applyWindowVars(direction, elapsed);
    if ((direction === 'from-home' || direction === 'to-home') && trackAnimation) {
      trackAnimation.currentTime = elapsed;
    }
  },
);

onBeforeUnmount(() => {
  trackAnimation?.cancel();
});
</script>

<template>
  <div
    ref="backdrop"
    class="city-backdrop"
    :class="{ 'city-backdrop--active': active }"
    :data-city-direction="direction ?? undefined"
    aria-hidden="true"
    @animationend="handleAnimationEnd"
  >
    <div ref="track" class="city-backdrop__track">
      <div ref="camera" class="city-backdrop__camera" />
    </div>
    <div ref="overlay" class="city-backdrop__overlay" />
  </div>
</template>
