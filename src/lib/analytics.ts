// Аналитика: Umami Cloud. Сервис не ставит cookies, баннер согласия не нужен.
// Скрипт сервиса подключает Base.astro. События размечены атрибутом data-event прямо в разметке,
// отдельного кода на каждую кнопку нет: <a {...track('telegram')}>. Клики слушает один обработчик
// в Base.astro и передаёт имя события сервису. Переходу по ссылке он не мешает.

export const analytics = {
  /** Идентификатор сайта в Umami. Не секрет: он виден в коде любой страницы. Пустая строка выключает аналитику. */
  websiteId: '02fb8adb-2798-472a-8ee4-0999142a2bd2',
  script: 'https://cloud.umami.is/script.js',
  /** Считаются только посещения с этих адресов: локальный просмотр в статистику не попадает. */
  domains: 'ganiev.pro,www.ganiev.pro',
};

/**
 * Имена событий. Список один на весь сайт, чтобы в панели не появлялись опечатки.
 * Курс и язык стоят в самом имени: так событие читается в панели без раскрытия свойств.
 */
export type EventName =
  | 'telegram'
  | 'email'
  | 'companies-discuss'
  | `course-${string}`
  | `lang-${string}`
  | 'speaker-page'
  | 'speaker-invite'
  | 'photo-download'
  | 'bio-copy'
  | 'form-sent';

/** Атрибут события для ссылки или кнопки. */
export function track(name: EventName): Record<string, string> {
  return { 'data-event': name };
}

/** Событие для контакта из links.yaml: считаются Telegram и почта, остальные ссылки нет. */
export function trackContact(url: string): Record<string, string> {
  if (url.startsWith('https://t.me/')) return track('telegram');
  if (url.startsWith('mailto:')) return track('email');
  return {};
}
