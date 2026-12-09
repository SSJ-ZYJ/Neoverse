<script setup lang="ts">
import { motionRoles } from '@neoverse-ui/motion';
import { presence, UiBadge, UiCard, UiIconButton, UiSkeleton, UiSurface } from '@neoverse-ui/vue';
import { BLOG_PREVIEW_LIMIT, type ProjectIcon, type ProjectId, type ProjectTone } from '#shared/constants';
import type { ProjectPreview } from '#shared/types/projects';
import IconLucideBookOpen from '~icons/lucide/book-open';
import IconLucidePenLine from '~icons/lucide/pen-line';
import IconSimpleIconsGithub from '~icons/simple-icons/github';

const props = withDefaults(
  defineProps<{
    project: {
      id: ProjectId;
      href: string;
      repoHref: string;
      icon: ProjectIcon;
      tone: ProjectTone;
    };
    preview: ProjectPreview;
    loading?: boolean;
    skeleton?: boolean;
  }>(),
  { loading: false, skeleton: false },
);

const { t, tm, rt, locale } = useI18n();
const translateMessage = rt as (message: unknown) => string;

const copy = computed(() => {
  const prefix = `projects.${props.project.id}`;
  const rawTags: unknown = tm(`${prefix}.tags`);
  return {
    title: t(`${prefix}.title`),
    category: t(`${prefix}.category`),
    description: t(`${prefix}.description`),
    tags: Array.isArray(rawTags) ? rawTags.map((tag: unknown) => translateMessage(tag)) : [],
  };
});

const icon = computed(() => (props.project.icon === 'book-open' ? IconLucideBookOpen : IconLucidePenLine));
const docsPreview = computed(() => (props.preview.kind === 'docs' ? props.preview : null));
const blogPreview = computed(() => (props.preview.kind === 'blog' ? props.preview : null));
const projectHost = computed(() => new URL(props.project.href).hostname);
const docsContent = computed(() => {
  const preview = docsPreview.value;
  if (!preview) return [];
  const preferredLocale = locale.value.startsWith('zh') ? 'zh' : 'en';
  const fallbackLocale = preferredLocale === 'zh' ? 'en' : 'zh';
  return preview.content[preferredLocale].length ? preview.content[preferredLocale] : preview.content[fallbackLocale];
});
const docsLoadingRows = computed(() => (docsContent.value.some(({ featured }) => featured) ? 4 : 3));
/* Hover lift follows the Motion spatial role instead of the shorter feedback
   role, so the card settles into place rather than snapping upward. */
const projectCardMotion = {
  '--project-card-motion-duration': `var(${motionRoles.spatial.duration})`,
  '--project-card-motion-easing': `var(${motionRoles.spatial.easing})`,
} as const;
const formatArticleDate = (value: string | null) => {
  if (!value) return '';
  return new Intl.DateTimeFormat(locale.value, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
};
</script>

<template>
  <UiCard
    as="article"
    surface="glass-elevated"
    class="project-card"
    :style="projectCardMotion"
    :class="[`project-card--${project.id}`, { 'project-card--skeleton': skeleton }]"
    :aria-hidden="skeleton || undefined"
    :data-neoverse-layout-handoff="`project-${project.id}`"
    data-neoverse-layout-handoff-resize
  >
    <div class="project-card__main">
      <div v-if="skeleton" class="project-card__copy">
        <div class="project-card__title-row">
          <UiSkeleton variant="rect" class="project-card__icon-skeleton" />
          <UiSkeleton variant="rect" class="project-card__skeleton-title" />
          <UiSkeleton variant="rect" class="project-card__skeleton-category" />
        </div>
        <div class="project-card__description project-card__description--skeleton">
          <UiSkeleton variant="rect" v-for="line in 2" :key="line" />
        </div>
      </div>
      <a v-else class="project-card__copy" :href="project.href" target="_blank" rel="noreferrer">
        <div class="project-card__title-row">
          <span class="project-card__icon" :class="`project-card__icon--${project.tone}`" aria-hidden="true">
            <component :is="icon" />
          </span>
          <h2>{{ copy.title }}</h2>
          <span class="project-card__category">{{ copy.category }}</span>
        </div>
        <p class="project-card__description">{{ copy.description }}</p>
      </a>
      <div class="project-card__preview">
        <UiSurface
          surface="inset"
          class="project-card__preview-frame"
          :aria-label="t('projects.preview.label', { title: copy.title })"
          :aria-busy="loading || skeleton"
        >
          <header class="project-card__preview-head">
            <span>{{ t(`projects.preview.${project.id}Title`) }}</span>
            <small>{{ projectHost }}</small>
          </header>

          <div class="project-card__preview-content loading-swap">
          <Transition
            name="nv"
            @before-leave="($event as HTMLElement).inert = true"
            @before-enter="($event as HTMLElement).inert = false"
          >
          <div v-if="loading || skeleton" key="loading" v-bind="presence('fade')" class="project-card__preview-skeleton" aria-hidden="true">
            <ol v-if="project.id === 'docs'" class="project-card__docs-list project-card__preview-loading">
              <li v-for="row in docsLoadingRows" :key="row" class="project-card__loading-row" aria-hidden="true">
                <div>
                  <UiSkeleton variant="rect" class="project-card__loading-line project-card__loading-line--title" />
                  <UiSkeleton variant="rect" class="project-card__loading-line project-card__loading-line--description" />
                </div>
              </li>
            </ol>
            <ol v-else class="project-card__article-list project-card__preview-loading">
              <li v-for="row in BLOG_PREVIEW_LIMIT" :key="row" class="project-card__loading-row" aria-hidden="true">
                <div>
                  <UiSkeleton variant="rect" class="project-card__loading-line project-card__loading-line--date" />
                  <UiSkeleton variant="rect" class="project-card__loading-line" />
                </div>
              </li>
            </ol>
          </div>

            <ol v-else-if="docsPreview && docsContent.length" key="docs" v-bind="presence('fade')" class="project-card__docs-list">
              <li v-for="item in docsContent" :key="item.title">
                <a :href="item.href" target="_blank" rel="noreferrer">
                  <span class="project-card__preview-title">{{ item.featured ? t('projects.preview.afterwordTitle') : item.title }}</span>
                  <span class="project-card__preview-description">{{ item.featured ? t('projects.preview.afterwordDescription') : item.description }}</span>
                </a>
              </li>
            </ol>

          <ol v-else-if="blogPreview?.source === 'rss'" key="blog" v-bind="presence('fade')" class="project-card__article-list">
            <li v-for="article in blogPreview.articles" :key="`${article.title}:${article.publishedAt ?? ''}`">
              <a :href="article.href" target="_blank" rel="noreferrer">
                <time v-if="article.publishedAt" :datetime="article.publishedAt">
                  {{ formatArticleDate(article.publishedAt) }}
                </time>
                <span class="project-card__preview-title">{{ article.title }}</span>
              </a>
            </li>
          </ol>

          <p v-else key="unavailable" v-bind="presence('fade')" class="project-card__preview-unavailable" role="status">
            {{ t('projects.preview.unavailable') }}
          </p>
          </Transition>
          </div>
        </UiSurface>
      </div>
    </div>
    <div class="project-card__footer">
      <div class="project-card__tags">
        <template v-if="skeleton">
          <UiSkeleton
            v-for="(tag, index) in copy.tags"
            :key="tag"
            variant="rect"
            class="project-card__tag-skeleton"
          />
        </template>
        <UiBadge v-else v-for="tag in copy.tags" :key="tag" variant="neutral" size="sm">{{ tag }}</UiBadge>
      </div>
      <UiSkeleton v-if="skeleton" variant="rect" class="project-card__repo-skeleton" />
      <UiIconButton
        v-else
        class="project-card__repo"
        as="a"
        variant="secondary"
        size="sm"
        :label="t('projects.viewSource')"
        :href="project.repoHref"
        target="_blank"
        rel="noreferrer"
        :title="t('projects.viewSource')"
      >
        <IconSimpleIconsGithub class="project-card__repo-icon--filled" aria-hidden="true" />
      </UiIconButton>
    </div>
  </UiCard>
</template>

<style scoped>
.project-card {
  --project-card-gutter: clamp(0.85rem, 1.3vw, 1.15rem);
  --project-card-lift: var(--neoverse-space-1);
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 0;
  transition: transform var(--project-card-motion-duration) var(--project-card-motion-easing);
}
@media (hover: hover) {
  .project-card:not(.project-card--skeleton):hover:not(:active) {
    transform: translateY(calc(var(--project-card-lift) * -1));
  }
}
.project-card:not(.project-card--skeleton):active {
  transform: translateY(0) scale(var(--neoverse-surface-interactive-active-scale));
}
.project-card:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) {
  outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring);
  outline-offset: var(--neoverse-focus-ring-offset);
}
@media (prefers-reduced-motion: reduce) {
  .project-card {
    transition: none;
  }
  .project-card:is(:hover, :active) {
    transform: none;
  }
}
.project-card__repo-icon--filled { fill: currentColor; stroke: none; }
.project-card__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}
.project-card__preview {
  display: grid;
  min-width: 0;
  flex: 1;
  padding: 0 var(--project-card-gutter) var(--project-card-gutter);
}
.project-card__preview-frame {
  position: relative;
  display: flex;
  overflow: hidden;
  flex-direction: column;
  border-radius: var(--radius-control);
  padding: clamp(0.65rem, 1.5vw, 0.95rem);
}
.project-card__preview-content { flex: 1; }
.project-card__preview-skeleton { display: flex; min-width: 0; flex-direction: column; }
.project-card__preview-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 0.65rem;
  color: var(--text-secondary);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
}
.project-card__preview-head small {
  overflow: hidden;
  color: var(--text-muted);
  font-family: var(--font-sans);
  font-size: var(--text-2xs);
  font-weight: var(--weight-regular);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.project-card__docs-list,
.project-card__article-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
:is(.project-card__docs-list, .project-card__article-list) li + li {
  border-block-start: var(--neoverse-border-width-thin) solid var(--border-subtle);
}
:is(.project-card__docs-list, .project-card__article-list) a,
.project-card__loading-row > div {
  display: grid;
  min-width: 0;
  gap: 0.22rem;
  padding-block: 0.45rem;
}
:is(.project-card__docs-list, .project-card__article-list) a {
  color: inherit;
  text-decoration: none;
}
.project-card__preview a:focus-visible:not(:where([data-neoverse-focus-origin='pointer'])) {
  border-radius: var(--radius-control-inner);
  outline: var(--neoverse-focus-ring-width) solid var(--neoverse-color-focus-ring);
  outline-offset: var(--neoverse-focus-ring-offset);
}
.project-card__article-list time {
  color: var(--text-muted);
  font-size: var(--text-2xs);
  font-variant-numeric: tabular-nums;
}
.project-card__preview-title,
.project-card__preview-description {
  display: -webkit-box;
  overflow: hidden;
  line-height: 1.35;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
}
.project-card__preview-title {
  color: var(--text-primary);
  font-size: var(--text-sm);
  -webkit-line-clamp: 2;
}
.project-card__preview-description {
  color: var(--text-muted);
  font-size: var(--text-xs);
  -webkit-line-clamp: 1;
}
.project-card__loading-line {
  display: block;
  width: 72%;
  height: 0.58rem;
  border-radius: var(--radius-control);
}
.project-card__loading-line--title { width: 42%; height: 0.68rem; }
.project-card__loading-line--description { width: 78%; }
.project-card__loading-line--date { width: 24%; height: 0.5rem; }
.project-card__preview a:is(:hover, :focus-visible:not(:where([data-neoverse-focus-origin='pointer']))) .project-card__preview-title {
  color: var(--accent-primary);
}
.project-card__preview-unavailable {
  display: grid;
  min-height: 0;
  flex: 1;
  place-items: center;
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
  text-align: center;
}
.project-card__copy {
  display: grid;
  min-width: 0;
  gap: 0.45rem;
  padding: var(--project-card-gutter);
  color: inherit;
  text-decoration: none;
}
.project-card__title-row { display: flex; align-items: center; gap: 0.55rem; }
.project-card__icon,
.project-card__icon-skeleton { width: 2rem; height: 2rem; flex: 0 0 auto; border-radius: var(--radius-control); }
.project-card__icon { --project-icon-tone: var(--accent-primary); display: grid; place-items: center; border: 1px solid color-mix(in srgb, var(--project-icon-tone) 24%, var(--border-subtle)); color: var(--project-icon-tone); background: var(--neoverse-surface-inset-refraction), color-mix(in srgb, var(--project-icon-tone) 8%, var(--neoverse-surface-inset-dense-fill)); box-shadow: inset 0 1px 0 var(--neoverse-surface-inset-highlight), 0 0 0.8rem color-mix(in srgb, var(--project-icon-tone) 10%, transparent); }
.project-card__icon--mint { --project-icon-tone: var(--accent-secondary); }
.project-card__icon svg { width: 1.08rem; height: 1.08rem; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; filter: drop-shadow(0 0 0.3rem color-mix(in srgb, var(--project-icon-tone) 22%, transparent)); }
.project-card__title-row h2 {
  min-width: 0;
  margin: 0;
  color: var(--text-primary);
  font-size: var(--text-card-title-sm);
  font-weight: var(--weight-bold);
  letter-spacing: -0.02em;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.project-card__category {
  flex: 0 0 auto;
  margin-inline-start: auto;
  color: var(--text-muted);
  font-size: var(--text-xs);
}
.project-card__description { display: -webkit-box; overflow: hidden; margin: 0; color: var(--text-secondary); font-size: var(--text-card-description); line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.project-card__footer { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.65rem var(--project-card-gutter) var(--project-card-gutter); border-top: var(--neoverse-border-width-thin) solid var(--border-subtle); }
.project-card__tags { display: flex; min-width: 0; flex-wrap: wrap; gap: 0.3rem; }
.project-card__skeleton-title { width: min(100%, 12rem); height: 1.15rem; border-radius: var(--radius-control); }
.project-card__skeleton-category { width: 20%; height: 0.72rem; margin-inline-start: auto; border-radius: var(--radius-control); }
.project-card__description--skeleton { display: grid; gap: 0.4rem; margin-top: 0.35rem; }
.project-card__description--skeleton span { display: block; width: 100%; height: 1.33rem; border-radius: var(--radius-control); }
.project-card__description--skeleton span:last-child { width: 68%; }
.project-card__tag-skeleton { height: 1.65rem; border-radius: var(--radius-control); }
.project-card--docs .project-card__tag-skeleton:nth-child(1) { width: 3.9rem; }
.project-card--docs .project-card__tag-skeleton:nth-child(2) { width: 3.4rem; }
.project-card--docs .project-card__tag-skeleton:nth-child(3) { width: 5.2rem; }
.project-card--docs .project-card__tag-skeleton:nth-child(4) { width: 3.05rem; }
.project-card--docs .project-card__tag-skeleton:nth-child(5) { width: 4.6rem; }
.project-card--docs .project-card__tag-skeleton:nth-child(6) { width: 3.7rem; }
.project-card--blog .project-card__tag-skeleton:nth-child(1) { width: 3.3rem; }
.project-card--blog .project-card__tag-skeleton:nth-child(2) { width: 3.8rem; }
.project-card--blog .project-card__tag-skeleton:nth-child(3) { width: 3.6rem; }
.project-card--blog .project-card__tag-skeleton:nth-child(4) { width: 6.2rem; }
.project-card__repo-skeleton { width: 2rem; height: 2rem; flex: 0 0 auto; border-radius: var(--radius-control); }
@media (min-width: 981px) and (min-height: 640px) {
  .project-card {
    --project-card-gutter: clamp(0.75rem, 1.25vw, 1.05rem);
    height: 100%;
    min-height: 0;
  }
  .project-card__main {
    min-height: 0;
  }
  .project-card__copy {
    gap: 0.32rem;
    padding: 0.78rem var(--project-card-gutter) 0.58rem;
  }
  .project-card__description {
    line-height: 1.45;
    -webkit-line-clamp: 2;
  }
  .project-card__description:lang(en) {
    min-height: calc(1.45em * 2);
  }
  .project-card__preview {
    min-height: 0;
    padding: 0 var(--project-card-gutter) 0.72rem;
  }
  .project-card__preview-frame {
    height: 100%;
    min-height: 0;
    padding: 0.68rem clamp(0.75rem, 1.3vw, 1rem) 0.36rem;
  }
  .project-card__preview-head {
    flex: 0 0 auto;
    padding-bottom: 0.48rem;
  }
  .project-card__preview-content {
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
    overflow-y: auto;
    scrollbar-width: none;
  }
  .project-card__preview-content::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
  .project-card__preview-skeleton {
    height: 100%;
  }
  .project-card__docs-list,
  .project-card__article-list {
    display: grid;
    height: 100%;
    min-height: 0;
    grid-auto-rows: auto;
    align-content: start;
  }
  :is(.project-card__docs-list, .project-card__article-list) li {
    display: flex;
    min-width: 0;
  }
  :is(.project-card__docs-list, .project-card__article-list) a,
  .project-card__loading-row > div {
    display: flex;
    width: 100%;
    min-width: 0;
    flex-direction: column;
    justify-content: center;
    gap: 0.14rem;
    padding-block: 0.4rem;
  }
  :is(.project-card__docs-list, .project-card__article-list) .project-card__preview-title {
    -webkit-line-clamp: 1;
  }
  .project-card__article-list .project-card__preview-title {
    order: 1;
  }
  .project-card__article-list time {
    order: 2;
    font-size: var(--text-xs);
    line-height: 1.35;
  }
  .project-card__article-list .project-card__loading-line:not(.project-card__loading-line--date) {
    order: 1;
    width: 74%;
    height: 0.68rem;
  }
  .project-card__article-list .project-card__loading-line--date {
    order: 2;
    width: 24%;
    height: 0.56rem;
  }
  .project-card__footer {
    flex: 0 0 auto;
    padding: 0.52rem var(--project-card-gutter) 0.68rem;
  }
}
@media (min-width: 981px) and (min-height: 640px) and (max-height: 760px) {
  .project-card__copy {
    gap: 0.22rem;
    padding: 0.56rem var(--project-card-gutter) 0.44rem;
  }
  .project-card__preview {
    padding: 0 var(--project-card-gutter) 0.52rem;
  }
  .project-card__preview-frame {
    padding: 0.52rem 0.75rem 0.24rem;
  }
  .project-card__preview-head {
    padding-bottom: 0.34rem;
  }
  :is(.project-card__docs-list, .project-card__article-list) a,
  .project-card__loading-row > div {
    padding-block: 0.25rem;
  }
  .project-card__footer {
    padding: 0.42rem var(--project-card-gutter) 0.52rem;
  }
}
@media (max-width: 580px) {
  .project-card__description--skeleton span { height: calc(var(--text-xs) * 1.55); }
}
@media (max-width: 520px) {
  .project-card__preview-head {
    gap: 0.5rem;
    padding-bottom: 0.5rem;
  }
  .project-card__preview-head small { max-width: 46%; }
  :is(.project-card__docs-list, .project-card__article-list) a,
  .project-card__loading-row > div { padding-block: 0.35rem; }
  .project-card__footer {
    gap: 0.6rem;
    padding-block-start: 0.6rem;
  }
  .project-card__tags { gap: 0.25rem; }
}
</style>
