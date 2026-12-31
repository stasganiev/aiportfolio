// Забирает доклады, статьи и выпускников из публичной карточки Стаса
// (репо claude, about_me/public-profile.md) в данные сайта:
//   src/data/talks.yaml, articles.yaml, счётчики в facts.yaml,
//   src/data/profile_sync.yaml (отпечаток карточки для audit.py в репо claude).
// Переводы, featured и format остаются из текущего YAML, связь по id.
// Запись без перевода получает в en и sr русский текст и комментарий «# нужен перевод».
//
// Запуск: npm run sync (сам вызывается перед dev и build).
// Нет файла карточки (GitHub Actions): молча выходит с кодом 0, сборка берёт закоммиченный YAML.
// Карточка нарушает контракт: код 1 и описание ошибки.
// PROFILE_CARD=<путь> подставляет другую карточку (для проверок).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse } from 'yaml';

const CARD = process.env.PROFILE_CARD || 'C:/AI_dev/claude/about_me/public-profile.md';
const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');

const TALK_COLUMNS = ['№', 'дата', 'доклад', 'площадка', 'место', 'запись', 'презентация', 'статья', 'id'];
const ARTICLE_COLUMNS = ['№', 'дата', 'статья', 'площадка', 'ссылка', 'отметка', 'id'];
const COHORT_COLUMNS = ['курс', 'поток', 'где', 'учеников'];
const NEEDS_TRANSLATION = '# нужен перевод';

const problems = [];
const cyrillic = /[\u0400-\u04FF]/;
/** Сравнение текста без учёта «ё»: в карточке её нет, на сайте могла остаться. */
const same = (a, b) => String(a).replace(/ё/g, 'е').replace(/Ё/g, 'Е') === String(b).replace(/ё/g, 'е').replace(/Ё/g, 'Е');

if (!existsSync(CARD)) process.exit(0);

const card = readFileSync(CARD, 'utf8').replace(/\r\n/g, '\n');
const readData = (file) => readFileSync(join(DATA, file), 'utf8');

// ---------- Карточка ----------

/** Первая таблица раздела с якорем id: строки в виде объектов по заголовку. */
function table(anchor, columns) {
  const start = card.indexOf(`<a id="${anchor}"></a>`);
  if (start < 0) {
    problems.push(`#${anchor}: нет якоря <a id="${anchor}"></a>`);
    return [];
  }
  const next = card.indexOf('<a id="', start + 1);
  const lines = card.slice(start, next < 0 ? undefined : next).split('\n');
  const first = lines.findIndex((line) => line.trimStart().startsWith('|'));
  if (first < 0) {
    problems.push(`#${anchor}: в разделе нет таблицы`);
    return [];
  }
  const rows = [];
  for (const line of lines.slice(first)) {
    if (!line.trimStart().startsWith('|')) break;
    rows.push(line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
  }
  const [head, , ...body] = rows;
  if (head.join('|') !== columns.join('|')) {
    problems.push(`#${anchor}: столбцы «${head.join(' | ')}», ожидаются «${columns.join(' | ')}»`);
    return [];
  }
  return body.map((cells, index) => {
    if (cells.length !== columns.length) {
      problems.push(`#${anchor}, строка ${index + 1}: ячеек ${cells.length}, ожидается ${columns.length}`);
    }
    return Object.fromEntries(columns.map((column, i) => [column, cells[i] ?? '']));
  });
}

function check(anchor, row, ok, what) {
  if (!ok) problems.push(`#${anchor}, ${row.id || row['№'] || '?'}: ${what}`);
}

const isUrl = (value) => /^https?:\/\/\S+$/.test(value);
const isDate = (value) => /^\d{4}-\d{2}(-\d{2})?$/.test(value);
const isId = (value) => /^[a-z0-9][a-z0-9-]*$/.test(value);

function checkRows(anchor, rows) {
  const seen = new Set();
  for (const row of rows) {
    check(anchor, row, isId(row.id), `id «${row.id}» не в виде латиница-через-дефис`);
    check(anchor, row, !seen.has(row.id), `id «${row.id}» повторяется`);
    seen.add(row.id);
    check(anchor, row, isDate(row['дата']), `дата «${row['дата']}» не в виде ГГГГ-ММ или ГГГГ-ММ-ДД`);
  }
}

const names = parse(readData('names.yaml'));
/** Ключ names.yaml по русскому названию из карточки. */
function nameKey(group, ru) {
  return Object.keys(names[group]).find((key) => {
    const value = names[group][key];
    return typeof value === 'string' ? value === ru : value.ru === ru;
  });
}

const talkRows = table('talks', TALK_COLUMNS);
const articleRows = table('articles', ARTICLE_COLUMNS);
const cohortRows = table('cohorts', COHORT_COLUMNS);
checkRows('talks', talkRows);
checkRows('articles', articleRows);

for (const row of talkRows) {
  row.place = nameKey('places', row['место']);
  check('talks', row, row.place, `места «${row['место']}» нет в names.yaml`);
  for (const column of ['запись', 'презентация', 'статья']) {
    check('talks', row, !row[column] || isUrl(row[column]), `${column}: «${row[column]}» не ссылка`);
  }
  check('talks', row, row['доклад'] && row['площадка'], 'пустое название или площадка');
}

for (const row of articleRows) {
  row.publisher = nameKey('publishers', row['площадка']);
  check('articles', row, row.publisher, `издания «${row['площадка']}» нет в names.yaml`);
  const link = row['ссылка'].match(/^(\S+?)(?:,\s*часть 2:\s*(\S+))?$/);
  row.url = link?.[1];
  row.url_part_2 = link?.[2];
  check('articles', row, isUrl(row.url ?? '') && (!row.url_part_2 || isUrl(row.url_part_2)),
    `ссылка «${row['ссылка']}» не в виде «URL» или «URL, часть 2: URL»`);
  check('articles', row, row['статья'], 'пустое название');
}

let graduates = 0;
for (const row of cohortRows) {
  const n = Number(row['учеников']);
  check('cohorts', { id: `${row['курс']} поток ${row['поток']}` }, Number.isInteger(n) && n > 0,
    `учеников «${row['учеников']}» не целое положительное`);
  graduates += n;
}

if (talkRows.length === 0) problems.push('#talks: таблица пустая');
if (articleRows.length === 0) problems.push('#articles: таблица пустая');
if (cohortRows.length === 0) problems.push('#cohorts: таблица пустая');

if (problems.length > 0) {
  console.error(`sync_profile: карточка ${CARD} не по контракту:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

// ---------- Запись YAML ----------

/** Скаляр YAML: без кавычек, если это безопасно, иначе в двойных кавычках. */
function scalar(value, quote = false) {
  if (typeof value === 'boolean') return String(value);
  const text = String(value);
  const risky =
    quote ||
    text === '' ||
    /: |:$| #|^[-?:,[\]{}#&*!|>'"%@`\s]|\s$/.test(text) ||
    /^(true|false|null|~|yes|no|on|off)$/i.test(text) ||
    /^[-+]?(\d[\d_]*)?(\.\d+)?([eE][-+]?\d+)?$/.test(text);
  return risky ? JSON.stringify(text) : text;
}

/** Русский текст из карточки. Если на сайте он отличается только буквой «ё», остаётся вариант сайта. */
const keepYo = (ru, old) => (typeof old === 'string' && same(ru, old) ? old : ru);

/** Перевод, который больше не соответствует русскому тексту или отсутствует: подставить русский. */
function translated(ru, oldRu, old) {
  if (old && oldRu !== undefined && same(ru, oldRu)) return { en: old.en, sr: old.sr };
  return { en: ru, sr: ru };
}

function localizedField(ruNew, old) {
  // old: строка (одинакова на всех языках) или { ru, en, sr }
  if (typeof old === 'object' && old !== null) {
    return { ru: keepYo(ruNew, old.ru), ...translated(ruNew, old.ru, old) };
  }
  if (typeof old === 'string' && same(old, ruNew)) return old;
  if (!cyrillic.test(ruNew)) return ruNew;
  return { ru: ruNew, en: ruNew, sr: ruNew };
}

function emitLocalized(key, value) {
  if (typeof value === 'string') return [`  ${key}: ${scalar(value)}`];
  return [`  ${key}:`, ...['ru', 'en', 'sr'].map((lang) => `    ${lang}: ${scalar(value[lang])}`)];
}

function needsTranslation(entry) {
  const parts = [entry.title_translation, entry.venue, entry.award].filter((p) => typeof p === 'object' && p);
  return parts.some((p) => cyrillic.test(p.en) || cyrillic.test(p.sr));
}

function emitEntries(header, entries, fields) {
  const blocks = entries.map((entry) => {
    const lines = [];
    if (needsTranslation(entry)) lines.push(NEEDS_TRANSLATION);
    for (const field of fields) {
      const value = entry[field];
      if (value === undefined) continue;
      if (field === 'id') lines.push(`- id: ${scalar(value)}`);
      else if (field === 'title') lines.push(`  title: ${scalar(value, true)}`);
      else if (field === 'title_translation') {
        lines.push('  title_translation:', `    en: ${scalar(value.en)}`, `    sr: ${scalar(value.sr)}`);
      } else if (field === 'venue' || field === 'award') lines.push(...emitLocalized(field, value));
      else lines.push(`  ${field}: ${scalar(value)}`);
    }
    return lines.join('\n');
  });
  return `${header}\n\n${blocks.join('\n\n')}\n`;
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const byId = (list) => new Map((list ?? []).map((item) => [item.id, item]));

// ---------- Доклады ----------

const oldTalks = byId(parse(readData('talks.yaml')));
const talks = talkRows.map((row) => {
  const old = oldTalks.get(row.id);
  return {
    id: row.id,
    date: row['дата'],
    title: keepYo(row['доклад'], old?.title),
    title_translation: translated(row['доклад'], old?.title, old?.title_translation),
    venue: localizedField(row['площадка'], old?.venue),
    place: row.place,
    format: old?.format ?? (row.place === 'online' ? 'online' : 'offline'),
    featured: old?.featured,
    video: row['запись'] || undefined,
    slides: row['презентация'] || undefined,
    article: row['статья'] || undefined,
  };
});

const TALKS_HEADER = `# Доклады в хронологическом порядке. Файл собирает scripts/sync_profile.mjs
# из карточки C:/AI_dev/claude/about_me/public-profile.md (раздел #talks) перед dev и build.
# Даты, названия, площадки, места и ссылки правятся в карточке, здесь их правка затрётся.
# Исключение: буква «ё». В карточке её нет, поставленная здесь сохраняется.
# Здесь правятся только переводы (title_translation, venue.en, venue.sr), featured и format.
# «${NEEDS_TRANSLATION}»: en и sr пока русские, перевести вручную, пометка уйдёт сама.
# featured: показывается в избранном на главной.
# title: название на языке доклада (все доклады на русском). title_translation: перевод для EN и SR.
# place: ключ из names.yaml. venue: строка, если название одинаково на всех языках, иначе три варианта.`;

// ---------- Статьи ----------

const oldArticles = byId(parse(readData('articles.yaml')));
const articles = articleRows.map((row) => {
  const old = oldArticles.get(row.id);
  const awardRu = row['отметка'] ? capitalize(row['отметка']) : undefined;
  return {
    id: row.id,
    date: row['дата'],
    title: keepYo(row['статья'], old?.title),
    title_translation: translated(row['статья'], old?.title, old?.title_translation),
    publisher: row.publisher,
    url: row.url,
    url_part_2: row.url_part_2,
    award: awardRu && { ru: keepYo(awardRu, old?.award?.ru), ...translated(awardRu, old?.award?.ru, old?.award) },
    featured: old?.featured,
  };
});

const ARTICLES_HEADER = `# Статьи в хронологическом порядке. Файл собирает scripts/sync_profile.mjs
# из карточки C:/AI_dev/claude/about_me/public-profile.md (раздел #articles) перед dev и build.
# Даты, названия, издания, ссылки и отметки правятся в карточке, здесь их правка затрётся.
# Исключение: буква «ё». В карточке её нет, поставленная здесь сохраняется.
# Здесь правятся только переводы (title_translation, award.en, award.sr) и featured.
# «${NEEDS_TRANSLATION}»: en и sr пока русские, перевести вручную, пометка уйдёт сама.
# featured: показывается в избранном на главной.
# title: название на языке статьи (все статьи на русском). title_translation: перевод для EN и SR.
# publisher: ключ из names.yaml.`;

// ---------- Счётчики ----------

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Меняет value и source факта; checked ставит сегодняшний, только если что-то поменялось. */
function setFact(text, key, value, source) {
  const rx = new RegExp(`(^  ${key}:\\n    value: )(.*)(\\n(?:    note: .*\\n)?    source: )(.*)(\\n    checked: )(.*)$`, 'm');
  const m = text.match(rx);
  if (!m) {
    console.error(`sync_profile: в facts.yaml не найден факт ${key}`);
    process.exit(1);
  }
  if (m[2] === String(value) && m[4] === source) return text;
  return text.replace(rx, `$1${value}$3${source}$5${today()}`);
}

let facts = readData('facts.yaml');
facts = setFact(facts, 'talks', talks.length, 'карточка about_me/public-profile.md#talks, число строк');
facts = setFact(facts, 'articles', articles.length, 'карточка about_me/public-profile.md#articles, число строк');
facts = setFact(facts, 'graduates', graduates, 'карточка about_me/public-profile.md#cohorts, сумма учеников');

// ---------- Отпечаток ----------

const sha = createHash('sha256').update(card, 'utf8').digest('hex');
const SYNC = `# Отпечаток карточки C:/AI_dev/claude/about_me/public-profile.md после последней синхронизации.
# Пишет scripts/sync_profile.mjs. По нему audit.py в репо claude видит, что сайт отстаёт от карточки.
card_sha256: ${sha}
`;

// ---------- Запись файлов ----------

const outputs = {
  'talks.yaml': emitEntries(TALKS_HEADER, talks,
    ['id', 'date', 'title', 'title_translation', 'venue', 'place', 'format', 'featured', 'video', 'slides', 'article']),
  'articles.yaml': emitEntries(ARTICLES_HEADER, articles,
    ['id', 'date', 'title', 'title_translation', 'publisher', 'url', 'url_part_2', 'award', 'featured']),
  'facts.yaml': facts,
  'profile_sync.yaml': SYNC,
};

const changed = [];
for (const [file, text] of Object.entries(outputs)) {
  const path = join(DATA, file);
  if (existsSync(path) && readFileSync(path, 'utf8') === text) continue;
  writeFileSync(path, text, 'utf8');
  changed.push(file);
}

const untranslated = [...talks, ...articles].filter(needsTranslation).map((entry) => entry.id);
console.log(
  `sync_profile: докладов ${talks.length}, статей ${articles.length}, выпускников ${graduates}; ` +
    (changed.length ? `обновлено: ${changed.join(', ')}` : 'данные совпадают с карточкой'),
);
if (untranslated.length) console.log(`sync_profile: нужен перевод: ${untranslated.join(', ')}`);
