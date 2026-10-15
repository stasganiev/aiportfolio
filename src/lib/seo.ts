// Что видят поисковики и превью ссылок: список страниц для карты сайта,
// полные адреса, картинка превью и разметка JSON-LD.

import { experience, links } from '../data';
import { defaultLocale, htmlLang, locales, localePath, publicPath, type Locale } from '../i18n';
import { homeTexts } from '../texts';
import { tr } from './localized';

/** Страницы для поисковиков: путь без приставки языка. Страниц 404 здесь нет. */
export const indexablePages = ['', 'speaker/'] as const;

/** Язык страницы в записи Open Graph. */
export const ogLocale: Record<Locale, string> = { en: 'en_US', ru: 'ru_RU', sr: 'sr_RS' };

/** Размер картинок превью. Их собирает scripts/make_og.mjs в public/og/. */
export const ogImageSize = { width: 1200, height: 630 };

export function absoluteUrl(site: URL | undefined, locale: Locale, path = ''): string {
  return new URL(localePath(locale, path), site).href;
}

export function ogImageUrl(site: URL | undefined, locale: Locale): string {
  return new URL(publicPath(`og/${locale}.jpg`), site).href;
}

/** Языковые версии страницы для hreflang: три языка и x-default на язык по умолчанию. */
export function alternates(site: URL | undefined, path = ''): { hreflang: string; href: string }[] {
  return [
    ...locales.map((locale) => ({ hreflang: htmlLang[locale], href: absoluteUrl(site, locale, path) })),
    { hreflang: 'x-default', href: absoluteUrl(site, defaultLocale, path) },
  ];
}

interface ProfileOptions {
  site: URL | undefined;
  lang: Locale;
  /** Путь страницы без приставки языка. */
  path: string;
  title: string;
  description: string;
  /** Полный адрес портрета. */
  photo: string;
}

/**
 * JSON-LD страницы: ProfilePage с человеком внутри.
 * Должность и город идут из текстов, работодатель из первой записи опыта, ссылки из links.yaml.
 */
export function profileSchema({ site, lang, path, title, description, photo }: ProfileOptions) {
  const texts = homeTexts(lang);
  const currentJob = experience.find((job) => !job.to) ?? experience[0]!;
  const profiles = links.contacts
    .filter((item) => item.show !== false && item.url.startsWith('https://'))
    .map((item) => item.url);

  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: absoluteUrl(site, lang, path),
    name: title,
    description,
    inLanguage: htmlLang[lang],
    mainEntity: {
      '@type': 'Person',
      // Один и тот же человек на всех страницах и языках.
      '@id': `${absoluteUrl(site, defaultLocale)}#person`,
      name: texts.hero.name,
      jobTitle: texts.meta.job_title,
      worksFor: { '@type': 'Organization', name: tr(currentJob.company, lang) },
      address: { '@type': 'PostalAddress', addressLocality: texts.meta.city, addressCountry: 'RS' },
      url: absoluteUrl(site, lang),
      image: photo,
      sameAs: profiles,
    },
  };
}
