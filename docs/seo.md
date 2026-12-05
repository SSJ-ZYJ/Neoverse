# SEO architecture and verification

## Route and index contract

The English routes are unprefixed, while Simplified Chinese uses `/zh-CN`.
On a visitor's first request, the bare home route `/` chooses the language
from the browser/system preference (`Accept-Language`, then `navigator.language`)
and remembers it in the `neoverse_locale` cookie, so later visits and manual
switches keep the chosen language. Prefixed URLs and deep links always serve
their own language, keeping shared and indexed URLs stable.
Register canonical, indexable pages in `INDEXABLE_PATHS` in `shared/seo.ts`;
this list is deliberately independent of navigation. HTML and sitemap share
the same `pageAlternates` helper. `usePageSeo` emits canonical links, reciprocal alternate links,
Open Graph and X metadata, and JSON-LD. All routes share the existing
profile avatar (`SITE.avatar`) rather than page-specific share images. X uses
the square-image summary card; page titles and descriptions remain distinct. The Nitro robots and sitemap routes
derive URLs from the same source. Set `NUXT_PUBLIC_SITE_URL` to the canonical
production origin; do not point it at a temporary preview URL.

The sitemap returns formatted XML with eight canonical URLs and reciprocal
language alternatives. Its optional, same-origin `/sitemap.xsl` stylesheet
provides a bilingual table in browsers that support XSLT. Browsers without
XSLT support can still read the XML; indexing does not depend on the style.
Do not add fabricated modification dates, priorities or change frequencies.
The SEO gate parses XML with DOMParser and checks namespace, duplicate URLs,
reciprocal alternates, HTML consistency and the stylesheet.

The critical shell hides the opening animation by default. Its inline boot
script opts JavaScript-capable browsers into the normal intro; if the app
fails to signal readiness within eight seconds, the script releases the shell.
Do not place SSR content inside a permanently inert or client-only container.

API endpoints are excluded from search results via X-Robots-Tag rather
than blocking rendering requests in robots.txt. Pulse SSR reads the last
successful real snapshot (up to 24 hours old), without waiting for GitHub.
The client continues to refresh through the existing API. The Nitro cache
storage is instance-local unless the deployment configures shared storage;
a cold start may therefore display the unavailable state until the first
successful refresh.

## Production verification

Run with Bun, Node and the Playwright Chromium browser installed:

```sh
bunx playwright install chromium
bun run test:seo:production
```

The production gate builds the site, launches a temporary local Node preview,
runs critical shell, SEO and language preload browser tests, and shuts the
preview down. It uses an automatically allocated local port. On Linux CI,
install Chromium system dependencies as appropriate for the runner.

To target an existing preview, set `NEOVERSE_TEST_URL` and run `bun run test:seo`.
If the preview uses a custom canonical origin, also set `NEOVERSE_SEO_ORIGIN`
to match it.

After deployment, verify the live sitemap and robots files; submit the
sitemap in Google Search Console and Bing Webmaster Tools; inspect indexed
URLs in both languages, run Rich Results Test, and measure mobile Lighthouse
and real-user Core Web Vitals. Local tests do not establish search indexing,
rankings or field performance.
