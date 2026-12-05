import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { SITE } from '../shared/constants';
import { localizedPath, pageUrl, sitePages } from '../shared/seo';

const base = process.env.NEOVERSE_TEST_URL ?? 'http://localhost:3000';
const origin = process.env.NEOVERSE_SEO_ORIGIN ?? SITE.origin;
const pages = sitePages(origin);
const browser = await chromium.launch();

try {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    locale: 'en-US',
  });
  const page = await context.newPage();
  const robots = await context.request.get(new URL('/robots.txt', base).href);
  assert.equal(robots.status(), 200);
  assert.match(await robots.text(), /User-agent: \*/);
  assert.ok((await robots.text()).includes(new URL('/sitemap.xml', origin).href));
  const snapshot = await context.request.get(new URL('/api/github/pulse/snapshot', base).href);
  assert.equal(snapshot.status(), 200);
  assert.match(snapshot.headers()['x-robots-tag'] ?? '', /noindex/);
  const sitemap = await context.request.get(new URL('/sitemap.xml', base).href);
  assert.equal(sitemap.status(), 200);
  assert.match(sitemap.headers()['content-type'] ?? '', /application\/xml/);
  const xml = await sitemap.text();
  const stylesheet = await context.request.get(new URL('/sitemap.xsl', base).href);
  assert.equal(stylesheet.status(), 200);
  assert.match(stylesheet.headers()['content-type'] ?? '', /application\/xslt\+xml/);
  assert.match(stylesheet.headers()['x-robots-tag'] ?? '', /noindex/);
  const xsl = await stylesheet.text();

  // Parse actual HTTP bodies, not regular-expression approximations.
  const parsed = await page.evaluate(
    ({ xml, xsl }) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      const style = parser.parseFromString(xsl, 'application/xml');
      const s = 'http://www.sitemaps.org/schemas/sitemap/0.9';
      const h = 'http://www.w3.org/1999/xhtml';
      const xs = 'http://www.w3.org/1999/XSL/Transform';
      if (doc.querySelector('parsererror') || style.querySelector('parsererror')) throw new Error('Malformed XML');
      if (doc.documentElement.localName !== 'urlset' || doc.documentElement.namespaceURI !== s)
        throw new Error('Incorrect sitemap root');
      if (style.documentElement.localName !== 'stylesheet' || style.documentElement.namespaceURI !== xs)
        throw new Error('Incorrect XSLT root');
      const pi = Array.from(doc.childNodes).find(
        (node) => node.nodeType === Node.PROCESSING_INSTRUCTION_NODE && node.nodeName === 'xml-stylesheet',
      );
      if (!pi || !(pi as ProcessingInstruction).data.includes('href="/sitemap.xsl"'))
        throw new Error('Missing stylesheet processing instruction');
      const rows = Array.from(doc.documentElement.children).map((row) => {
        if (row.localName !== 'url' || row.namespaceURI !== s) throw new Error('Unexpected sitemap element');
        const locs = Array.from(row.getElementsByTagNameNS(s, 'loc'));
        if (locs.length !== 1) throw new Error('Expected exactly one loc per entry');
        return {
          loc: locs[0]?.textContent ?? '',
          alternates: Array.from(row.getElementsByTagNameNS(h, 'link')).map((link) => ({
            rel: link.getAttribute('rel'),
            hreflang: link.getAttribute('hreflang'),
            href: link.getAttribute('href'),
          })),
        };
      });
      let transformed = false;
      if (typeof XSLTProcessor !== 'undefined') {
        const processor = new XSLTProcessor();
        processor.importStylesheet(style);
        const result = processor.transformToFragment(doc, document);
        if (!result || result.querySelectorAll('tbody tr').length !== rows.length)
          throw new Error('XSLT row count mismatch');
        if (result.querySelectorAll('tbody a[href]').length !== rows.length * 4)
          throw new Error('XSLT link count mismatch');
        transformed = true;
      }
      return { rows, transformed };
    },
    { xml, xsl },
  );
  const expectedPaths = [
    '/',
    '/zh-CN',
    '/projects',
    '/zh-CN/projects',
    '/focus',
    '/zh-CN/focus',
    '/pulse',
    '/zh-CN/pulse',
  ];
  const expectedUrls = expectedPaths.map((path) => new URL(path, origin).href);
  assert.deepEqual(parsed.rows.map((row) => row.loc).sort(), [...expectedUrls].sort());
  const rowsByUrl = new Map(parsed.rows.map((row) => [row.loc, row]));
  assert.equal(rowsByUrl.size, expectedUrls.length);
  for (const { path, url } of pages) {
    const row = rowsByUrl.get(url);
    assert.ok(row);
    assert.deepEqual(row.alternates, [
      { rel: 'alternate', hreflang: 'en', href: pageUrl(origin, path, 'en') },
      { rel: 'alternate', hreflang: 'zh-CN', href: pageUrl(origin, path, 'zh-CN') },
      { rel: 'alternate', hreflang: 'x-default', href: pageUrl(origin, path, 'en') },
    ]);
    for (const alternate of row.alternates) {
      assert.ok(alternate.href);
      assert.deepEqual(rowsByUrl.get(alternate.href)?.alternates, row.alternates);
    }
  }
  console.log('Sitemap XML parsed: eight unique canonical URLs and reciprocal alternatives.');
  console.log(
    parsed.transformed ? 'XSLT transform passes.' : 'Native XSLT unavailable; stylesheet XML and HTTP contract pass.',
  );
  const titles = new Set<string>();
  for (const { path, locale, url } of pages) {
    const target = new URL(localizedPath(path, locale), base);
    target.searchParams.set('utm_source', 'seo-test');
    const response = await page.goto(target.href, { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, target.href);
    assert.equal(await page.locator('html').getAttribute('lang'), locale);
    assert.equal(await page.locator('link[rel=canonical]').count(), 1);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), url);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), url);
    for (const [lang, targetLocale] of [
      ['en', 'en'],
      ['zh-CN', 'zh-CN'],
      ['x-default', 'en'],
    ] as const) {
      assert.equal(await page.locator(`link[rel=alternate][hreflang="${lang}"]`).count(), 1);
      assert.equal(
        await page.locator(`link[rel=alternate][hreflang="${lang}"]`).getAttribute('href'),
        pageUrl(origin, path, targetLocale),
      );
    }
    const htmlAlternates = await page.locator('link[rel=alternate][hreflang]').evaluateAll((links) =>
      links.map((link) => ({
        rel: link.getAttribute('rel'),
        hreflang: link.getAttribute('hreflang'),
        href: link.getAttribute('href'),
      })),
    );
    assert.deepEqual(htmlAlternates, rowsByUrl.get(url)?.alternates);
    assert.equal(response?.request().redirectedFrom(), null, 'Sitemap URL should not redirect');
    const title = await page.title();
    assert.ok(title && !titles.has(title), `Missing or duplicate title: ${title}`);
    titles.add(title);
    assert.ok(await page.locator('meta[name=description]').getAttribute('content'));
    assert.equal(await page.locator('main h1').count(), 1);
    assert.ok(await page.locator('main h1').isVisible(), `Hidden main heading without JS: ${target.href}`);
    assert.ok(
      await page.locator('main h1').evaluate((el) => {
        for (let node: Element | null = el; node; node = node.parentElement) {
          if (Number(getComputedStyle(node).opacity) === 0) return false;
        }
        return true;
      }),
      `Transparent heading without JS: ${target.href}`,
    );
    assert.equal(await page.locator('main').evaluate((el) => !!el.closest('[inert], [aria-hidden="true"]')), false);
    assert.ok(await page.locator('.bottom-dock a[href]').first().isVisible());
    assert.ok(await page.locator('.bottom-dock__locale-fallback').isVisible());
    const schema = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '');
    assert.ok(schema['@graph'].some((node: Record<string, unknown>) => node.url === url));
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'), SITE.avatar);
    assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute('content'), SITE.avatar);
    assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute('content'), 'summary');
    assert.equal(await page.locator('meta[property="og:image:alt"]').getAttribute('content'), 'Shenshijun');
    assert.equal(await page.locator('meta[name="twitter:image:alt"]').getAttribute('content'), 'Shenshijun');
    assert.equal(await page.locator('meta[property="og:image:width"], meta[property="og:image:height"]').count(), 0);
    console.log(`SEO SSR and no-JS pass: ${target.pathname}`);
  }
  assert.equal((await context.request.get(new URL('/not-a-real-neoverse-page', base).href)).status(), 404);
  await context.close();

  const detection = await browser.newContext({ javaScriptEnabled: false, locale: 'zh-CN' });
  const detected = await detection.newPage();
  await detected.goto(new URL('/', base).href, { waitUntil: 'domcontentloaded' });
  assert.equal(new URL(detected.url()).pathname, '/zh-CN', 'First visit should follow the system language');
  assert.equal(await detected.locator('html').getAttribute('lang'), 'zh-CN');
  assert.equal(
    (await detection.cookies()).find((cookie) => cookie.name === 'neoverse_locale')?.value,
    'zh-CN',
    'The detected language should be remembered',
  );
  await detection.addCookies([{ name: 'neoverse_locale', value: 'en', url: base }]);
  await detected.goto(new URL('/', base).href, { waitUntil: 'domcontentloaded' });
  assert.equal(new URL(detected.url()).pathname, '/', 'A remembered language should win over detection');
  await detection.close();
  console.log('First-visit language detection and cookie preference pass.');

  const failedHydration = await browser.newContext();
  const fallback = await failedHydration.newPage();
  await fallback.route('**/_nuxt/**', (route) =>
    route.request().resourceType() === 'script' ? route.abort() : route.continue(),
  );
  await fallback.goto(new URL('/', base).href, { waitUntil: 'domcontentloaded' });
  await fallback.waitForFunction(() => !document.documentElement.classList.contains('neoverse-boot-active'), {
    timeout: 12_000,
  });
  await fallback.locator('main h1').waitFor({ state: 'visible' });
  assert.ok(await fallback.locator('.bottom-dock__locale-fallback').isVisible());
  assert.equal(await fallback.locator('main').evaluate((el) => !!el.closest('[inert], [aria-hidden="true"]')), false);
  await failedHydration.close();
  console.log('SEO failed-hydration fallback passes.');

  const interactive = await browser.newContext({ reducedMotion: 'reduce' });
  const live = await interactive.newPage();
  const errors: string[] = [];
  live.on('pageerror', (error) => errors.push(error.message));
  await live.goto(new URL('/zh-CN', base).href);
  await live.waitForSelector('.app-view-content--booting', { state: 'detached', timeout: 30_000 });
  await live.locator('.bottom-dock a[href="/zh-CN/focus"]').click();
  await live.waitForURL((url) => url.pathname === '/zh-CN/focus');
  await live.locator('main h1').filter({ hasText: '近期方向' }).waitFor();
  await live.getByRole('radio', { name: '选择English' }).click();
  await live.waitForURL((url) => url.pathname === '/focus');
  await live.waitForFunction(() => document.documentElement.lang === 'en');
  await live.locator('main h1').filter({ hasText: 'Current Focus' }).waitFor();
  assert.equal(
    (await interactive.cookies()).find((cookie) => cookie.name === 'neoverse_locale')?.value,
    'en',
    'A manual language switch should be remembered',
  );
  await live.waitForFunction(
    () =>
      document.querySelector('link[rel=canonical]')?.getAttribute('href')?.endsWith('/focus') &&
      !document.querySelector('link[rel=canonical]')?.getAttribute('href')?.includes('/zh-CN/'),
  );
  assert.deepEqual(errors, []);
  await interactive.close();
  console.log('SEO localized navigation, language switching and 404 pass.');
} finally {
  await browser.close();
}
