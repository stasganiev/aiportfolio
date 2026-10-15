// robots.txt: сайт открыт целиком, адрес карты сайта берётся из настройки site.
import type { APIRoute } from 'astro';

import { publicPath } from '../i18n';

export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(publicPath('sitemap.xml'), site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
