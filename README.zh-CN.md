<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/images/neoverse-white.svg">
    <source media="(prefers-color-scheme: light)" srcset="public/images/neoverse.svg">
    <img src="public/images/neoverse.svg" alt="Neoverse" width="320">
  </picture>
</h1>

<p><strong>去探索 · 去梦想 · 去发现</strong></p>

<p>Shenshijun 的个人空间。</p>

<p>
  <a href="https://shenshijun.space">预览</a> · <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://nuxt.com"><img alt="Nuxt" src="https://img.shields.io/badge/Nuxt-framework-3dd6a6?style=flat&amp;labelColor=132134&amp;logo=nuxt&amp;logoColor=f4f8fc"></a>
  <a href="https://vuejs.org"><img alt="Vue" src="https://img.shields.io/badge/Vue-interface-3dd6a6?style=flat&amp;labelColor=132134&amp;logo=vue.js&amp;logoColor=f4f8fc"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-language-8c9bff?style=flat&amp;labelColor=132134&amp;logo=typescript&amp;logoColor=f4f8fc"></a>
  <a href="https://tailwindcss.com"><img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-styling-38bdf8?style=flat&amp;labelColor=132134&amp;logo=tailwindcss&amp;logoColor=f4f8fc"></a>
  <a href="https://bun.sh"><img alt="Bun" src="https://img.shields.io/badge/Bun-runtime-38bdf8?style=flat&amp;labelColor=132134&amp;logo=bun&amp;logoColor=f4f8fc"></a>
</p>

</div>

## 简介

Neoverse 是基于 Nuxt 与 [Neoverse UI](https://github.com/SSJ-ZYJ/Neoverse-UI) 构建的中英双语个人网站，采用玻璃质感界面与连续的城市光影动效。

<p align="center">
  <img src="docs/screenshots/home.webp" alt="Neoverse 界面预览" width="100%" />
</p>

## 技术栈

| 层次 | 选型 |
| --- | --- |
| 应用框架 | [Nuxt](https://nuxt.com) · [Vue](https://vuejs.org) |
| 开发语言 | [TypeScript](https://www.typescriptlang.org) |
| UI 与样式 | [Neoverse UI](https://github.com/SSJ-ZYJ/Neoverse-UI) · [Tailwind CSS](https://tailwindcss.com) |
| 国际化 | [Nuxt i18n](https://i18n.nuxtjs.org) |
| 工具链 | [Bun](https://bun.sh) · [Biome](https://biomejs.dev) · [Playwright](https://playwright.dev) |

## 本地开发

安装 [Bun](https://bun.sh) 与 Node.js 后运行：

```bash
bun install
bun run dev
```

默认开发服务器地址：[http://localhost:3006](http://localhost:3006)。

### 环境变量

可参考根目录的 `.env.example`，在本地创建 `.env` 文件。以下配置均为可选项。

| 变量 | 用途 |
| --- | --- |
| `NUXT_GITHUB_TOKEN` | 服务端 GitHub API 访问令牌，请勿提交至仓库 |
| `NUXT_PUBLIC_SITE_URL` | 站点规范域名，默认为 `https://shenshijun.space` |

### 构建与检查

```bash
bun run typecheck
bun run build
bun run preview
```

SEO 生产环境验收：

```bash
bunx playwright install chromium
bun run test:seo:production
```

更多 SEO 与部署后的检查说明见 [docs/seo.md](docs/seo.md)。

## 开源协议

[Star And Thank Author License 2.0](LICENSE)
