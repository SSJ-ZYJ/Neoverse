import { pageAlternates, sitePages } from '../../shared/seo';

export const SITEMAP_NAMESPACE = 'http://www.sitemaps.org/schemas/sitemap/0.9';
export const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
export const SITEMAP_STYLESHEET = '/sitemap.xsl';

// Encode both XML text and double-quoted attribute values.
export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function serializeSitemap(origin: string): string {
  const rows = sitePages(origin).flatMap(({ path, url }) => [
    '  <url>',
    `    <loc>${escapeXml(url)}</loc>`,
    ...pageAlternates(origin, path).map(
      ({ hreflang, href }) =>
        `    <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}"/>`,
    ),
    '  </url>',
  ]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<?xml-stylesheet type="text/xsl" href="${SITEMAP_STYLESHEET}"?>`,
    `<urlset xmlns="${SITEMAP_NAMESPACE}" xmlns:xhtml="${XHTML_NAMESPACE}">`,
    ...rows,
    '</urlset>',
    '',
  ].join('\n');
}
