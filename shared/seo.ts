// Public, canonical, indexable routes only. Navigation is a separate concern.
export const INDEXABLE_PATHS = ['/', '/projects', '/focus', '/pulse'] as const;
export type IndexablePath = (typeof INDEXABLE_PATHS)[number];

export const SITE_LOCALES = ['en', 'zh-CN'] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];

// Route identity is independent of the language prefix and trailing slash.
export function viewPath(path: string): string {
  return path.replace(/^\/zh-CN(?=\/|$)/, '').replace(/\/+$/, '') || '/';
}

export function localizedPath(path: string, locale: SiteLocale): string {
  const base = viewPath(path);
  return locale === 'zh-CN' ? `/zh-CN${base === '/' ? '' : base}` : base;
}

export function pageUrl(origin: string, path: string, locale: SiteLocale): string {
  return new URL(localizedPath(path, locale), origin).href;
}

export function pageAlternates(origin: string, path: IndexablePath) {
  return [
    ...SITE_LOCALES.map((locale) => ({ hreflang: locale, href: pageUrl(origin, path, locale) })),
    { hreflang: 'x-default' as const, href: pageUrl(origin, path, 'en') },
  ];
}

export function sitePages(origin: string) {
  return INDEXABLE_PATHS.flatMap((path) =>
    SITE_LOCALES.map((locale) => ({ path, locale, url: pageUrl(origin, path, locale) })),
  );
}
