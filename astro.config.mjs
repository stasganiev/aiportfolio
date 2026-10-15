import { defineConfig } from 'astro/config';

// Статическая сборка: у каждого языка своя готовая HTML-страница.
export default defineConfig({
  site: 'https://ganiev.pro',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  // Стили встроены в страницу: отдельный запрос за ними задерживал первый экран почти на секунду.
  build: { inlineStylesheets: 'always' },
});
