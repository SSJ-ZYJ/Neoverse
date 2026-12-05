import { SITE } from '#shared/constants';

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8');
  const origin = useRuntimeConfig(event).public.siteUrl || SITE.origin;
  return `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`;
});
