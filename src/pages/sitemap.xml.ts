// Карта сайта: каждая страница из списка на каждом языке, рядом её языковые версии.
// Список страниц один на весь сайт: src/lib/seo.ts. Дат в карте нет, следить за ними не нужно.
import type { APIRoute } from 'astro';

import { locales } from '../i18n';
import { absoluteUrl, alternates, indexablePages } from '../lib/seo';

export const GET: APIRoute = ({ site }) => {
  const entries = indexablePages.flatMap((path) => {
    const versions = alternates(site, path)
      .map((item) => `    <xhtml:link rel="alternate" hreflang="${item.hreflang}" href="${item.href}"/>`)
      .join('\n');
    return locales.map((locale) => `  <url>\n    <loc>${absoluteUrl(site, locale, path)}</loc>\n${versions}\n  </url>`);
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
