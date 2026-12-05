<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/images/neoverse-white.svg">
    <source media="(prefers-color-scheme: light)" srcset="public/images/neoverse.svg">
    <img src="public/images/neoverse.svg" alt="Neoverse" width="320">
  </picture>
</h1>

<p><strong>Explore. Dream. Discover.</strong></p>

<p>Shenshijun's personal space.</p>

<p>
  <a href="https://shenshijun.space">Preview</a> · <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://nuxt.com"><img alt="Nuxt" src="https://img.shields.io/badge/Nuxt-framework-3dd6a6?style=flat&amp;labelColor=132134&amp;logo=nuxt&amp;logoColor=f4f8fc"></a>
  <a href="https://vuejs.org"><img alt="Vue" src="https://img.shields.io/badge/Vue-interface-3dd6a6?style=flat&amp;labelColor=132134&amp;logo=vue.js&amp;logoColor=f4f8fc"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-language-8c9bff?style=flat&amp;labelColor=132134&amp;logo=typescript&amp;logoColor=f4f8fc"></a>
  <a href="https://tailwindcss.com"><img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-styling-38bdf8?style=flat&amp;labelColor=132134&amp;logo=tailwindcss&amp;logoColor=f4f8fc"></a>
  <a href="https://bun.sh"><img alt="Bun" src="https://img.shields.io/badge/Bun-runtime-38bdf8?style=flat&amp;labelColor=132134&amp;logo=bun&amp;logoColor=f4f8fc"></a>
</p>

</div>

## About

Neoverse is a bilingual personal website built with Nuxt and [Neoverse UI](https://github.com/SSJ-ZYJ/Neoverse-UI), featuring glass surfaces and continuous animated city scenery.

<p align="center">
  <img src="docs/screenshots/home.webp" alt="Neoverse interface preview" width="100%" />
</p>

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [Nuxt](https://nuxt.com) · [Vue](https://vuejs.org) |
| Language | [TypeScript](https://www.typescriptlang.org) |
| UI & Styling | [Neoverse UI](https://github.com/SSJ-ZYJ/Neoverse-UI) · [Tailwind CSS](https://tailwindcss.com) |
| Localization | [Nuxt i18n](https://i18n.nuxtjs.org) |
| Toolchain | [Bun](https://bun.sh) · [Biome](https://biomejs.dev) · [Playwright](https://playwright.dev) |

## Local Development

Install [Bun](https://bun.sh) and Node.js, then run:

```bash
bun install
bun run dev
```

The development server will be available at [http://localhost:3006](http://localhost:3006).

### Environment Variables

Create a local `.env` file using `.env.example` as a reference. Both settings are optional.

| Variable | Purpose |
| --- | --- |
| `NUXT_GITHUB_TOKEN` | Server-side GitHub API token; do not commit it |
| `NUXT_PUBLIC_SITE_URL` | Canonical site origin; defaults to `https://shenshijun.space` |

### Build and Verification

```bash
bun run typecheck
bun run build
bun run preview
```

Production SEO checks:

```bash
bunx playwright install chromium
bun run test:seo:production
```

See [docs/seo.md](docs/seo.md) for SEO and post-deployment verification details.

## License

[Star And Thank Author License 2.0](LICENSE)
