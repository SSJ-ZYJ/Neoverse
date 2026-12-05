<script setup lang="ts">
import type { CityMotionFrame } from '~/composables/useCityMotionClock';
import {
  CITY_MOTION_DURATION,
  CITY_WINDOW_RECT,
  getCityMotionElapsed,
  getCityMotionFrame,
  HOME_CITY_SIZE,
} from '~/composables/useCityMotionClock';

const canvas = ref<HTMLCanvasElement | null>(null);
const backdropImage = ref<HTMLImageElement | null>(null);
const { isRouteTransitioning } = useRouteTransitionState();
// The child pages paint their own opaque city backdrop above this canvas, so
// keeping the 30fps painter alive there only steals frames from route motion.
const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true });

const FRAME_INTERVAL = 1000 / 30;
const GLASS_BLUR_RADIUS = 10;
const TAU = Math.PI * 2;

type GlassSample = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  opacity: number;
  radius: number;
};
const glassSamples: GlassSample[] = [];

let frame = 0;
let lastFrame = 0;
let width = 0;
let height = 0;
let pixelRatio = 1;
let observer: ResizeObserver | undefined;
let reducedMotion: MediaQueryList | undefined;
let backdrop: HTMLImageElement | undefined;
let glassSource: HTMLCanvasElement | undefined;
let glassRegion: HTMLCanvasElement | undefined;
let glassSourceContext: CanvasRenderingContext2D | null = null;
let glassRegionContext: CanvasRenderingContext2D | null = null;
let pointerX = 0;
let pointerY = 0;
let pointerTargetX = 0;
let pointerTargetY = 0;

const stars = Array.from({ length: 104 }, (_, index) => ({
  x: ((index * 47 + 13) % 101) / 100,
  y: ((index * 67 + 7) % 97) / 100,
  radius: 0.35 + ((index * 17) % 12) / 10,
  phase: (((index * 31) % 100) / 100) * TAU,
  cycle: (index % 3) + 1,
}));

const meteorTracks = [
  { period: 6_000, offset: 0, x: 0.06, y: 0.07, dx: 0.3, dy: 0.17, trail: 82, alpha: 0.75 },
  { period: 8_000, offset: 2_600, x: 0.4, y: 0.03, dx: 0.31, dy: 0.16, trail: 64, alpha: 0.6 },
  { period: 6_000, offset: 4_100, x: 0.63, y: 0.11, dx: 0.25, dy: 0.14, trail: 72, alpha: 0.68 },
  { period: 12_000, offset: 1_900, x: 0.16, y: 0.27, dx: 0.22, dy: 0.11, trail: 50, alpha: 0.5 },
  { period: 8_000, offset: 6_200, x: 0.7, y: 0.3, dx: 0.2, dy: 0.1, trail: 56, alpha: 0.56 },
] as const;

const resize = (layoutSize?: Pick<DOMRectReadOnly, 'width' | 'height'>) => {
  const element = canvas.value;
  if (!element) return;
  width = layoutSize?.width ?? element.clientWidth;
  height = layoutSize?.height ?? element.clientHeight;
  pixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
  const nextWidth = Math.max(1, Math.round(width * pixelRatio));
  const nextHeight = Math.max(1, Math.round(height * pixelRatio));
  if (element.width !== nextWidth) element.width = nextWidth;
  if (element.height !== nextHeight) element.height = nextHeight;
};

const drawBackdrop = (context: CanvasRenderingContext2D, motion: CityMotionFrame) => {
  if (!backdrop?.complete || !backdrop.naturalWidth) return false;

  context.fillStyle = '#020812';
  context.fillRect(0, 0, width, height);

  const baseScale = Math.max(width / HOME_CITY_SIZE.w, height / HOME_CITY_SIZE.h);
  const scale = baseScale * motion.scale;
  const imageWidth = HOME_CITY_SIZE.w * scale;
  const imageHeight = HOME_CITY_SIZE.h * scale;
  const driftX = width * (motion.x / 100) + pointerX * 10;
  const driftY = height * (motion.y / 100) + pointerY * 7;
  context.drawImage(
    backdrop,
    CITY_WINDOW_RECT.x,
    CITY_WINDOW_RECT.y,
    CITY_WINDOW_RECT.w,
    CITY_WINDOW_RECT.h,
    (width - imageWidth) / 2 + driftX,
    (height - imageHeight) / 2 + driftY,
    imageWidth,
    imageHeight,
  );
  return true;
};

function growGlassBuffer(buffer: HTMLCanvasElement, width: number, height: number) {
  if (buffer.width < width) buffer.width = width;
  if (buffer.height < height) buffer.height = height;
}

/**
 * Chromium may expose backdrop-filter without sampling an animated canvas.
 * Mirror and blur the canvas beneath each social link so the glass surface
 * keeps real background diffusion instead of becoming a flat translucent fill.
 */
const drawSocialGlass = (context: CanvasRenderingContext2D) => {
  const element = canvas.value;
  if (!element) return;

  const canvasBounds = element.getBoundingClientRect();
  const links = document.querySelectorAll<HTMLElement>('.home-socials a');
  if (!links.length || !canvasBounds.width || !canvasBounds.height) return;

  const viewportToCanvasX = element.width / canvasBounds.width;
  const viewportToCanvasY = element.height / canvasBounds.height;
  const radiusScale = Math.min(viewportToCanvasX, viewportToCanvasY);

  const canvasWidth = element.width;
  const canvasHeight = element.height;
  const blurRadius = GLASS_BLUR_RADIUS * pixelRatio;
  const padding = Math.ceil(blurRadius * 3);

  let count = 0;
  let minLeft = canvasWidth;
  let minTop = canvasHeight;
  let maxRight = 0;
  let maxBottom = 0;

  for (const link of links) {
    const copy = link.closest<HTMLElement>('.home-panel__copy');
    const linkStyle = getComputedStyle(link);
    const linkOpacity = Number.parseFloat(linkStyle.opacity) || 0;
    const copyOpacity = copy ? Number.parseFloat(getComputedStyle(copy).opacity) || 0 : 1;
    const effectiveOpacity = Math.min(1, Math.max(0, linkOpacity * copyOpacity));
    if (effectiveOpacity <= 0.001) continue;

    const bounds = link.getBoundingClientRect();
    const left = Math.max(0, Math.floor((bounds.left - canvasBounds.left) * viewportToCanvasX));
    const top = Math.max(0, Math.floor((bounds.top - canvasBounds.top) * viewportToCanvasY));
    const right = Math.min(canvasWidth, Math.ceil((bounds.right - canvasBounds.left) * viewportToCanvasX));
    const bottom = Math.min(canvasHeight, Math.ceil((bounds.bottom - canvasBounds.top) * viewportToCanvasY));
    if (right <= left || bottom <= top) continue;

    const sample = glassSamples[count] ?? { left: 0, top: 0, right: 0, bottom: 0, opacity: 0, radius: 0 };
    glassSamples[count] = sample;
    count += 1;
    sample.left = left;
    sample.top = top;
    sample.right = right;
    sample.bottom = bottom;
    sample.opacity = effectiveOpacity;
    sample.radius = (Number.parseFloat(linkStyle.borderTopLeftRadius) || 0) * radiusScale;
    minLeft = Math.min(minLeft, left);
    minTop = Math.min(minTop, top);
    maxRight = Math.max(maxRight, right);
    maxBottom = Math.max(maxBottom, bottom);
  }
  if (count === 0) return;

  // All links sample the unmodified frame. Copy only their padded union before
  // painting any blur back to the visible canvas.
  const cropLeft = Math.max(0, minLeft - padding);
  const cropTop = Math.max(0, minTop - padding);
  const cropWidth = Math.min(canvasWidth, maxRight + padding) - cropLeft;
  const cropHeight = Math.min(canvasHeight, maxBottom + padding) - cropTop;
  glassSource ??= document.createElement('canvas');
  glassRegion ??= document.createElement('canvas');
  const source = glassSource;
  const region = glassRegion;
  glassSourceContext ??= source.getContext('2d');
  glassRegionContext ??= region.getContext('2d');
  const sourceContext = glassSourceContext;
  const regionContext = glassRegionContext;
  if (!sourceContext || !regionContext) return;

  growGlassBuffer(source, cropWidth, cropHeight);
  sourceContext.clearRect(0, 0, cropWidth, cropHeight);
  sourceContext.drawImage(element, cropLeft, cropTop, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);

  const filter = `blur(${blurRadius}px)`;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);

  for (let index = 0; index < count; index++) {
    const sample = glassSamples[index];
    if (!sample) continue;
    const { left, top, right, bottom, opacity, radius } = sample;
    const sourceLeft = Math.max(0, left - padding);
    const sourceTop = Math.max(0, top - padding);
    const sourceRight = Math.min(canvasWidth, right + padding);
    const sourceBottom = Math.min(canvasHeight, bottom + padding);
    const regionWidth = sourceRight - sourceLeft;
    const regionHeight = sourceBottom - sourceTop;

    growGlassBuffer(region, regionWidth, regionHeight);
    regionContext.clearRect(0, 0, regionWidth, regionHeight);
    regionContext.filter = filter;
    regionContext.drawImage(
      source,
      sourceLeft - cropLeft,
      sourceTop - cropTop,
      regionWidth,
      regionHeight,
      0,
      0,
      regionWidth,
      regionHeight,
    );

    const clipWidth = right - left;
    const clipHeight = bottom - top;

    context.save();
    context.globalAlpha = opacity;
    context.beginPath();
    context.roundRect(left, top, clipWidth, clipHeight, Math.min(radius, clipWidth / 2, clipHeight / 2));
    context.clip();
    context.drawImage(region, 0, 0, regionWidth, regionHeight, sourceLeft, sourceTop, regionWidth, regionHeight);
    context.restore();
  }

  context.restore();
};

const draw = (time = 0) => {
  const element = canvas.value;
  if (!element) return;
  if (!width || !height) resize();
  const context = element.getContext('2d');
  if (!context) return;

  const isReduced = reducedMotion?.matches ?? false;
  if (isRouteTransitioning.value) {
    // The child-page camera has no pointer parallax. Keep the persistent Home
    // Canvas on the same centered camera while either route transition reveals
    // it, without changing the shared city-motion frame.
    pointerX = 0;
    pointerY = 0;
    pointerTargetX = 0;
    pointerTargetY = 0;
  }
  const loopTime = isReduced ? 0 : getCityMotionElapsed(time) % CITY_MOTION_DURATION;
  const phase = loopTime / CITY_MOTION_DURATION;
  const cityMotion = getCityMotionFrame(loopTime);
  pointerX += (pointerTargetX - pointerX) * 0.045;
  pointerY += (pointerTargetY - pointerY) * 0.045;

  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!drawBackdrop(context, cityMotion)) return;

  const readability = context.createLinearGradient(0, 0, width, 0);
  readability.addColorStop(0, 'rgba(2, 8, 18, .82)');
  readability.addColorStop(0.5, 'rgba(2, 8, 18, .34)');
  readability.addColorStop(1, 'rgba(2, 8, 18, .08)');
  context.fillStyle = readability;
  context.fillRect(0, 0, width, height);

  const horizonShade = context.createLinearGradient(0, 0, 0, height);
  horizonShade.addColorStop(0, 'rgba(1, 5, 12, .08)');
  horizonShade.addColorStop(0.68, 'rgba(1, 5, 12, .06)');
  horizonShade.addColorStop(1, 'rgba(1, 5, 12, .48)');
  context.fillStyle = horizonShade;
  context.fillRect(0, 0, width, height);

  const glowStrength = 0.075 + Math.sin(phase * TAU) * 0.025;
  const glow = context.createRadialGradient(width * 0.82, height * 0.2, 0, width * 0.82, height * 0.2, width * 0.42);
  glow.addColorStop(0, `rgba(50, 170, 235, ${glowStrength})`);
  glow.addColorStop(1, 'rgba(13, 96, 160, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  for (const star of stars) {
    const depth = 0.45 + star.radius * 0.56;
    const twinkle = 0.5 + Math.sin(phase * TAU * star.cycle + star.phase) * 0.26;
    const x = star.x * width + Math.sin(phase * TAU * star.cycle + star.phase) * 8 * depth + pointerX * 10 * depth;
    const y = star.y * height + Math.cos(phase * TAU * star.cycle + star.phase) * 5 * depth + pointerY * 7 * depth;
    context.fillStyle = `rgba(215, 241, 255, ${Math.max(0.18, twinkle)})`;
    context.beginPath();
    context.arc(x, y, star.radius, 0, TAU);
    context.fill();
  }

  if (!isReduced) {
    for (const meteor of meteorTracks) {
      const meteorPhase = ((loopTime + meteor.offset) % meteor.period) / meteor.period;
      if (meteorPhase >= 0.38) continue;
      const progress = meteorPhase / 0.38;
      const opacity = Math.sin(progress * Math.PI) * meteor.alpha;
      const x = width * (meteor.x + progress * meteor.dx);
      const y = height * (meteor.y + progress * meteor.dy);
      const trailX = meteor.trail;
      const trailY = meteor.trail * 0.5;
      const trail = context.createLinearGradient(x - trailX, y - trailY, x, y);
      trail.addColorStop(0, 'rgba(140, 220, 255, 0)');
      trail.addColorStop(1, `rgba(235, 251, 255, ${opacity})`);
      context.strokeStyle = trail;
      context.lineWidth = meteor.alpha > 0.65 ? 1.2 : 0.85;
      context.beginPath();
      context.moveTo(x - trailX, y - trailY);
      context.lineTo(x, y);
      context.stroke();
    }
  }

  drawSocialGlass(context);
};

const animate = (time: number) => {
  if (!props.active) {
    frame = 0;
    return;
  }
  if (time - lastFrame >= FRAME_INTERVAL) {
    lastFrame = time;
    draw(time);
  }
  if (!reducedMotion?.matches) frame = requestAnimationFrame(animate);
};

const resumePainting = () => {
  if (!props.active || reducedMotion?.matches || document.hidden || frame) return;
  lastFrame = 0;
  frame = requestAnimationFrame(animate);
};

const suspendPainting = () => {
  cancelAnimationFrame(frame);
  frame = 0;
};

watch(
  [() => props.active, isRouteTransitioning],
  ([active]) => {
    if (!active) suspendPainting();
    // Reduced motion has no frame loop to repaint a canvas resized offscreen.
    else if (reducedMotion?.matches) draw(performance.now());
    else resumePainting();
  },
  { flush: 'post' },
);

const handleVisibilityChange = () => {
  if (document.hidden) suspendPainting();
  else resumePainting();
};

const handlePointer = (event: PointerEvent) => {
  if (reducedMotion?.matches) return;
  pointerTargetX = (event.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
  pointerTargetY = (event.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
};

const resetPointer = () => {
  pointerTargetX = 0;
  pointerTargetY = 0;
};

onMounted(() => {
  lastFrame = 0;
  pointerX = 0;
  pointerY = 0;
  pointerTargetX = 0;
  pointerTargetY = 0;
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const image = backdropImage.value;
  let backdropPainted = false;
  const paintBackdrop = () => {
    if (backdropPainted) return;
    backdropPainted = true;
    lastFrame = performance.now();
    resize();
    draw(lastFrame);
  };

  if (image) {
    backdrop = image;
    image.addEventListener('load', paintBackdrop, { once: true });
  }

  observer = new ResizeObserver(([entry]) => {
    resize(entry?.contentRect);
    if (props.active) draw(performance.now());
  });
  if (canvas.value) observer.observe(canvas.value);
  resize();
  if (image?.complete && image.naturalWidth > 0) paintBackdrop();
  window.addEventListener('pointermove', handlePointer, { passive: true });
  window.addEventListener('pointerleave', resetPointer);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  resumePainting();
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  observer?.disconnect();
  window.removeEventListener('pointermove', handlePointer);
  window.removeEventListener('pointerleave', resetPointer);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  backdrop = undefined;
  glassSource = undefined;
  glassRegion = undefined;
  glassSourceContext = null;
  glassRegionContext = null;
});
</script>

<template>
  <img
    ref="backdropImage"
    class="home-cosmos__fallback"
    src="/images/other-city.webp"
    alt=""
    width="1448"
    height="1086"
    loading="eager"
    fetchpriority="high"
    decoding="sync"
    aria-hidden="true"
  />
  <div class="home-cosmos__fallback-shade" aria-hidden="true" />
  <canvas ref="canvas" class="home-cosmos" aria-hidden="true" />
</template>

<style scoped>
.home-cosmos__fallback {
  position: absolute;
  z-index: 0;
  top: 50%;
  left: 50%;
  display: block;
  width: max(
    calc(136.604vw * var(--city-motion-initial-scale, 1.05)),
    calc(214.837vh * var(--city-motion-initial-scale, 1.05))
  );
  max-width: none;
  height: auto;
  background: var(--background-primary);
  transform: translate(calc(-50% - 0.069%), calc(-50% + 11.694%));
}
.home-cosmos__fallback-shade {
  position: absolute;
  z-index: 1;
  inset: 0;
  background:
    radial-gradient(circle 42vw at 82% 20%, rgb(50 170 235 / 7.5%), rgb(13 96 160 / 0%) 100%),
    linear-gradient(90deg, rgb(2 8 18 / 82%), rgb(2 8 18 / 34%) 50%, rgb(2 8 18 / 8%)),
    linear-gradient(0deg, rgb(1 5 12 / 48%), rgb(1 5 12 / 6%) 32%, rgb(1 5 12 / 8%));
  pointer-events: none;
}
.home-cosmos {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
