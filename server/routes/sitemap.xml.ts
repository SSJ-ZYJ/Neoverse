import { SITE } from '#shared/constants';
import { serializeSitemap } from '../utils/sitemap-xml';

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8');
  return serializeSitemap(useRuntimeConfig(event).public.siteUrl || SITE.origin);
});
