import en from '../../i18n/locales/en.json';
import zh from '../../i18n/locales/zh-CN.json';
import { escapeXml } from '../utils/sitemap-xml';

const title = escapeXml(en.sitemap.title);
const titleZh = escapeXml(zh.sitemap.title);
const description = escapeXml(en.sitemap.description);
const descriptionZh = escapeXml(zh.sitemap.description);
const entries = escapeXml(en.sitemap.entries);
const entriesZh = escapeXml(zh.sitemap.entries);

// Optional human-readable view. The XML remains the index contract.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'application/xslt+xml; charset=utf-8');
  setResponseHeader(event, 'x-robots-tag', 'noindex');
  return `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:s="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml" exclude-result-prefixes="s xhtml">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <title>Neoverse — ${title}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <style>
          :root{color-scheme:light dark;font-family:system-ui,sans-serif;background:#f4f7fa;color:#15283a}
          body{margin:0;padding:clamp(1rem,4vw,3.5rem)}
          main{max-width:1080px;margin:auto}
          header{margin-bottom:1.5rem}
          h1{font-size:clamp(1.8rem,4vw,2.6rem);margin:.5rem 0;letter-spacing:-.035em}
          p{line-height:1.6;margin:.35rem 0;color:#526677}
          .brand{font-size:.8rem;font-weight:700;letter-spacing:.12em;color:#176781}
          .count{display:inline-block;margin-top:.8rem;padding:.4rem .8rem;border-radius:999px;background:#e0eef4;color:#175975}
          .table-wrap{overflow-x:auto;border:1px solid #dce5eb;border-radius:16px;background:white}
          table{width:100%;border-collapse:collapse;text-align:left;font-size:.9rem}
          th,td{padding:.9rem 1rem;vertical-align:top;border-bottom:1px solid #e4ebf0}
          th{font-weight:600;background:#f2f6f8}
          tbody tr:last-child td{border-bottom:0}
          td:first-child{min-width:16rem}
          a{color:#176781;overflow-wrap:anywhere;text-decoration:none}
          a:hover{text-decoration:underline}
          .alternates{display:flex;flex-wrap:wrap;gap:.55rem}
          .alternates a{padding:.25rem .55rem;border-radius:7px;background:#e9f1f5;white-space:nowrap}
          @media(prefers-color-scheme:dark){
            :root{background:#080f19;color:#eef5fb}
            p{color:#a6b9c9}.brand,a{color:#9bd5e7}
            .count,.alternates a{background:#173044;color:#b4ddec}
            .table-wrap{background:#101c2a;border-color:#293b4c}
            th{background:#172638}th,td{border-color:#293b4c}
          }
        </style>
      </head>
      <body>
        <main>
          <header>
            <span class="brand">NEOVERSE</span>
            <h1>${title} <span lang="zh-CN">· ${titleZh}</span></h1>
            <p>${description}</p>
            <p lang="zh-CN">${descriptionZh}</p>
            <span class="count"><xsl:value-of select="count(s:urlset/s:url)"/> ${entries} · <span lang="zh-CN">${entriesZh}</span></span>
          </header>
          <div class="table-wrap">
            <table>
              <thead><tr><th scope="col">URL</th><th scope="col">hreflang</th></tr></thead>
              <tbody>
                <xsl:for-each select="s:urlset/s:url">
                  <tr>
                    <td><a href="{s:loc}"><xsl:value-of select="s:loc"/></a></td>
                    <td><div class="alternates">
                      <xsl:for-each select="xhtml:link">
                        <a href="{@href}" hreflang="{@hreflang}" title="{@href}"><xsl:value-of select="@hreflang"/></a>
                      </xsl:for-each>
                    </div></td>
                  </tr>
                </xsl:for-each>
              </tbody>
            </table>
          </div>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
`;
});
