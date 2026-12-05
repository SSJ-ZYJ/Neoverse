import { PRACTICE_PROJECTS, PROJECTS, SITE } from '#shared/constants';
import { type IndexablePath, pageAlternates, pageUrl } from '#shared/seo';

export function usePageSeo(path: IndexablePath, title: () => string, description: () => string) {
  const { locale, t } = useI18n();
  const config = useRuntimeConfig();
  const origin = config.public.siteUrl || SITE.origin;
  const language = computed(() => (locale.value === 'zh-CN' ? 'zh-CN' : 'en'));
  const canonical = computed(() => pageUrl(origin, path, language.value));
  const websiteId = `${pageUrl(origin, '/', 'en')}#website`;
  const personId = `${pageUrl(origin, '/', 'en')}#person`;
  const graph = computed(() => {
    const website = {
      '@type': 'WebSite',
      '@id': websiteId,
      name: SITE.name,
      url: pageUrl(origin, '/', 'en'),
      inLanguage: ['en', 'zh-CN'],
      publisher: { '@id': personId },
    };
    const person = {
      '@type': 'Person',
      '@id': personId,
      name: 'Shenshijun',
      alternateName: 'SSJ-ZYJ',
      url: pageUrl(origin, '/', 'en'),
      image: SITE.avatar,
      sameAs: [SITE.github, SITE.bilibili, SITE.linuxdo],
    };
    const page = {
      '@type': path === '/' ? 'ProfilePage' : path === '/projects' ? 'CollectionPage' : 'WebPage',
      '@id': `${canonical.value}#webpage`,
      url: canonical.value,
      name: title(),
      description: description(),
      inLanguage: language.value,
      isPartOf: { '@id': websiteId },
      ...(path === '/' ? { mainEntity: { '@id': personId } } : { about: { '@id': personId } }),
    };
    const nodes: object[] = [website, person, page];
    if (path === '/projects') {
      const items = [
        ...PROJECTS.map((project) => ({
          name: t(`projects.${project.id}.title`),
          description: t(`projects.${project.id}.description`),
          url: project.href,
          codeRepository: project.repoHref,
        })),
        ...PRACTICE_PROJECTS.filter((project) => project.repoHref).map((project) => ({
          name: t(`projects.practice.${project.id}.title`),
          description: t(`projects.practice.${project.id}.description`),
          url: project.href ?? project.repoHref,
          codeRepository: project.repoHref,
        })),
      ];
      nodes.push({
        '@type': 'ItemList',
        '@id': `${canonical.value}#projects`,
        mainEntityOfPage: { '@id': page['@id'] },
        itemListElement: items.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: { '@type': 'SoftwareSourceCode', ...item },
        })),
      });
    }
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replaceAll('<', '\\u003c');
  });
  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogUrl: canonical,
    ogType: 'website',
    ogSiteName: SITE.name,
    ogLocale: () => (language.value === 'zh-CN' ? 'zh_CN' : 'en_US'),
    ogImage: SITE.avatar,
    ogImageAlt: 'Shenshijun',
    twitterCard: 'summary',
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: SITE.avatar,
    twitterImageAlt: 'Shenshijun',
  });
  useHead({
    link: [
      { rel: 'canonical', href: canonical },
      ...pageAlternates(origin, path).map((alternate) => ({ rel: 'alternate' as const, ...alternate })),
    ],
    meta: [{ property: 'og:locale:alternate', content: () => (language.value === 'zh-CN' ? 'en_US' : 'zh_CN') }],
    script: [{ key: 'neoverse-schema', type: 'application/ld+json', innerHTML: graph }],
  });
}
