// Шрифты для предзагрузки: их страница начинает качать сразу, не дожидаясь разбора стилей.
// Сами начертания подключены в src/styles/fonts.css, здесь только список адресов.
//
// Предзагружаются два файла на язык: заголовок и основной текст первого экрана.
// Курсив и моноширинный шрифт приходят обычным порядком. Замеры этапа 10 показали,
// что предзагрузка всех восьми файлов русской главной не ускоряет первый экран,
// а на слабом телефоне добавляет ему работы сразу после появления.
//
// Список сверяет work/site_check.mjs: всё предзагруженное должно пригодиться первому экрану.

import textCyrillic from '@fontsource-variable/onest/files/onest-cyrillic-wght-normal.woff2?url';
import textLatin from '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url';
import displayCyrillic from '@fontsource/playfair-display/files/playfair-display-cyrillic-500-normal.woff2?url';
import displayLatin from '@fontsource/playfair-display/files/playfair-display-latin-500-normal.woff2?url';

import type { Locale } from '../i18n';

/** Шрифты заголовка и текста первого экрана. Сербский текст почти весь в обычной латинице. */
export const firstScreenFonts: Record<Locale, string[]> = {
  en: [textLatin, displayLatin],
  ru: [textCyrillic, displayCyrillic],
  sr: [textLatin, displayLatin],
};
