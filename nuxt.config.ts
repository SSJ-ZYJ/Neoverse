import type { FSWatcher } from 'node:fs';
import { existsSync, readdirSync, watch } from 'node:fs';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';

function collectDirectories(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const directories = [dir];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'node_modules') continue;
    directories.push(...collectDirectories(join(dir, entry.name)));
  }
  return directories;
}

const criticalShellStyles = `
html {
  min-width: 320px;
  background: #050b14;
  color-scheme: dark;
}
body {
  min-width: 320px;
  min-height: 100vh;
  margin: 0;
  background: #050b14;
  color: #f4f8fc;
}
/* UiScrollbar mounts client-side. Hide the document's native rail from the
   first SSR paint so hydration never changes the viewport's usable width.
   This hides only the rail; wheel, touch and keyboard scrolling stay native. */
html,
body {
  scrollbar-width: none;
}
html::-webkit-scrollbar,
body::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}
#__nuxt {
  min-height: 100vh;
  background-color: #050b14;
}
.skip-link {
  position: fixed;
  top: 1rem;
  left: 1rem;
  transform: translateY(-200%);
}
#__nuxt [inert] {
  display: none;
}
html:not(.neoverse-boot-active) #__nuxt :is(.home-intro, .dashboard-loading) {
  display: none !important;
}
html:not(.neoverse-boot-active) #__nuxt .home-panel:not(.home-panel--skeleton) :is(.home-panel__header, .home-avatar, .home-panel__copy, .home-socials a, .home-panel__status) {
  animation: none !important;
  opacity: 1;
  filter: none;
}
html.neoverse-boot-active #__nuxt :is(.app-view-content--booting, .bottom-chrome--booting) {
  visibility: hidden;
}
.app-view-background {
  position: fixed;
  z-index: 0;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.app-view-background .home-cosmos__fallback {
  position: absolute;
  z-index: 0;
  top: 50%;
  left: 50%;
  display: block;
  width: max(calc(136.604vw * 1.05), calc(214.837vh * 1.05));
  max-width: none;
  height: auto;
  background: #020812;
  transform: translate(calc(-50% - 0.069%), calc(-50% + 11.694%));
}
.app-view-background .home-cosmos__fallback-shade {
  position: absolute;
  z-index: 1;
  inset: 0;
  background:
    radial-gradient(circle 42vw at 82% 20%, rgb(50 170 235 / 7.5%), rgb(13 96 160 / 0%) 100%),
    linear-gradient(90deg, rgb(2 8 18 / 82%), rgb(2 8 18 / 34%) 50%, rgb(2 8 18 / 8%)),
    linear-gradient(0deg, rgb(1 5 12 / 48%), rgb(1 5 12 / 6%) 32%, rgb(1 5 12 / 8%));
  pointer-events: none;
}
.app-view-background .home-cosmos {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.city-backdrop {
  position: fixed;
  z-index: 1;
  inset: 0;
  overflow: hidden;
  visibility: hidden;
  opacity: 0;
  pointer-events: none;
}
.city-backdrop--active {
  visibility: visible;
  opacity: 1;
}
.city-backdrop__track,
.city-backdrop__camera,
.city-backdrop__overlay {
  position: absolute;
  inset: 0;
}
.city-backdrop__track {
  transform: scale(var(--city-motion-initial-scale, 1.05));
  transform-origin: center;
}
.city-backdrop__camera {
  background: var(--section-orbit-image, url('/images/other-city.webp')) center / cover no-repeat;
}
.city-backdrop__overlay {
  background: var(
    --section-orbit-overlay,
    linear-gradient(180deg, rgb(2 8 18 / 46%), rgb(2 8 18 / 76%))
  );
}
.dashboard-loading {
  position: fixed;
  z-index: 120;
  inset: 0;
  overflow: hidden;
  background: #050b14;
}
.dashboard-loading--orbit {
  background: transparent;
}
.dashboard-loading--home {
  background: transparent;
}
.dashboard-loading__label {
  position: absolute;
  top: 50%;
  left: 50%;
  color: #b5c5d5;
  font: 600 0.875rem/1.5 Inter, system-ui, sans-serif;
  letter-spacing: 0.02em;
  transform: translate(-50%, -50%);
}
.home-intro {
  position: fixed;
  z-index: 120;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.home-intro__scrim {
  position: absolute;
  inset: 0;
  background: #050b14;
  opacity: 0.84;
}
.home-intro__brand {
  position: absolute;
  top: 50%;
  left: 50%;
  width: clamp(17rem, 34vw, 34rem);
  transform: translate(-50%, -50%);
}
.home-intro__logo { color: #f7fbff; }
.home-intro__caption { position: absolute; margin: 0; }
.home-intro .neoverse-wordmark { display: block; aspect-ratio: 2050 / 270; }
.home-intro .neoverse-wordmark svg { display: block; width: 100%; height: 100%; }
.home-intro__logo path { fill-opacity: 0; }
.home-intro__status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 620px) {
  .home-intro__brand { width: 68vw; }
}
@media (prefers-reduced-motion: reduce) {
  .home-intro { display: none; }
}
`;

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  // `host` must be an explicit string: Nuxt 4.6.4 turns the unset `devServer.host`
  // resolver into an empty object, which crashes the CLI's allowed-hosts check
  // (`options.hostname.toLowerCase is not a function`). `localhost` is exactly
  // what the previous implicit default resolved to, so binding is unchanged.
  devServer: { port: 3006, host: 'localhost' },
  css: ['~/assets/css/main.css'],
  build: {
    // Resolve Neoverse UI packages through Vite in development SSR instead of
    // delegating to Node so extensionless ESM imports work and reloads do not
    // pin pre-sync `@neoverse-ui/vue` copies in Node's ESM cache.
    transpile: ['@neoverse-ui/glass-runtime', '@neoverse-ui/motion', '@neoverse-ui/vue'],
  },
  modules: [
    '@nuxtjs/i18n',
    (_options, nuxt) => {
      if (!nuxt.options.dev) return;
      const watchers: FSWatcher[] = [];
      let restartTimer: ReturnType<typeof setTimeout> | undefined;
      let restarting = false;

      const closeWatchers = () => {
        if (restartTimer !== undefined) {
          clearTimeout(restartTimer);
          restartTimer = undefined;
        }
        while (watchers.length > 0) watchers.pop()?.close();
      };

      const scheduleRestart = () => {
        if (restarting) return;
        if (restartTimer !== undefined) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = undefined;
          restarting = true;
          closeWatchers();
          void nuxt.callHook('restart', { hard: true });
        }, 250);
      };

      nuxt.hook('listen', () => {
        closeWatchers();
        const uiScope = join(nuxt.options.rootDir, 'node_modules', '@neoverse-ui');
        if (!existsSync(uiScope)) return;
        for (const entry of readdirSync(uiScope, { withFileTypes: true })) {
          if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
          const distDir = join(uiScope, entry.name, 'dist');
          for (const dir of collectDirectories(distDir)) {
            const watcher = watch(dir, scheduleRestart);
            watcher.on('error', () => undefined);
            watchers.push(watcher);
          }
        }
      });

      nuxt.hook('close', closeWatchers);
    },
  ],
  i18n: {
    locales: [
      { code: 'en', language: 'en-US', name: 'English', file: 'en.json' },
      { code: 'zh-CN', language: 'zh-CN', name: '简体', file: 'zh-CN.json' },
    ],
    defaultLocale: 'en',
    // Locale URLs are content-hashed, so a long browser cache remains safe across releases.
    experimental: {
      httpCacheDuration: 31_536_000,
    },
    strategy: 'prefix_except_default',
    // On a first visit, the bare home route follows the browser/system language.
    // The choice is stored in `neoverse_locale`; prefixed URLs and deep links
    // keep serving their own language so shared and indexed links stay stable.
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'neoverse_locale',
      redirectOn: 'root',
      fallbackLocale: 'en',
    },
  },
  vite: {
    optimizeDeps: {
      // `@neoverse-ui/vue` ships a single ESM bundle whose only external import is `vue`.
      // Excluding it prevents Vite from pinning a stale prebundle across `ui:sync` updates,
      // which would otherwise mismatch SSR markup and synced CSS.
      exclude: ['@neoverse-ui/vue'],
    },
    plugins: [
      {
        // Vite 8.4 deprecates `css.devSourcemap`, which Nuxt 4.7 still derives
        // from `sourcemap.client` / `sourcemap.server`. Translate the value so
        // development CSS sourcemaps keep working without the upstream warning.
        name: 'neoverse:css-dev-sourcemap',
        config(config) {
          const cssSourcemap = config.css?.devSourcemap;
          if (cssSourcemap === undefined || !config.css) return;
          delete config.css.devSourcemap;
          if (config.dev?.sourcemap === true) return;
          config.dev ??= {};
          if (typeof config.dev.sourcemap === 'object') {
            config.dev.sourcemap.css ??= cssSourcemap;
          } else {
            config.dev.sourcemap = { js: true, css: cssSourcemap };
          }
        },
      },
      tailwindcss(),
      Icons({ compiler: 'vue3' }),
    ],
  },
  postcss: {
    // Tailwind 4 handles prefixing. Autoprefixer cannot parse the UI bundle's
    // combined declaration + selector(::details-content) feature query.
    plugins: { autoprefixer: false },
  },
  typescript: {
    strict: true,
    typeCheck: true,
  },
  runtimeConfig: {
    githubToken: '',
    public: {
      siteUrl: 'https://shenshijun.space',
    },
  },
  routeRules: {
    // Renderers may fetch JSON, but API responses are not search result pages.
    '/api/**': { headers: { 'x-robots-tag': 'noindex' } },
    '/images/**': {
      headers: { 'cache-control': 'public, max-age=604800, stale-while-revalidate=2592000' },
    },
    // 双保险：即使 handler 的 swr 配置被改动，CDN 侧缓存策略也以此为准。
    // 与 handler 保持一致：2 分钟内浏览器/CDN 直接用缓存，过期必须回源，
    // 不允许 stale-while-revalidate 回旧数据体。
    '/api/github/pulse': {
      headers: { 'cache-control': 'public, max-age=120, must-revalidate' },
    },
  },
  app: {
    head: {
      htmlAttrs: { 'data-theme': 'dark', 'data-neoverse-material': 'glass' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#050b14' },
        { name: 'color-scheme', content: 'dark' },
      ],
      link: [
        { rel: 'icon', href: 'https://assets.shenshijun.space/avatar.png', type: 'image/png' },
        { rel: 'preload', href: '/images/other-city.webp', as: 'image', type: 'image/webp', fetchpriority: 'high' },
      ],
      style: [{ id: 'neoverse-critical-shell', textContent: criticalShellStyles }],
      // Progressive enhancement: no script or failed hydration leaves SSR content visible.
      script: [
        {
          id: 'neoverse-boot',
          textContent:
            "document.documentElement.classList.add('neoverse-boot-active');setTimeout(function(){if(!document.documentElement.classList.contains('neoverse-ready'))document.documentElement.classList.remove('neoverse-boot-active')},8000);",
          tagPriority: 'critical',
        },
      ],
    },
  },
});
