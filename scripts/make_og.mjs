// Картинки превью ссылок (Open Graph): 1200×630, своя для каждого языка.
// Запуск: npm run og. Результат: public/og/en.jpg, ru.jpg, sr.jpg.
//
// Картинка собирается из HTML и снимается в headless Chrome. Тексты берутся из
// src/texts/home.<язык>.yaml (имя, заголовок и строка под ним из hero), цвета из tokens.css,
// шрифты из пакетов @fontsource. После правки этих текстов картинки пересобираются.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parse } from 'yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'og');
const WIDTH = 1200;
const HEIGHT = 630;
const PORT = 9366;

const fileUrl = (...parts) => pathToFileURL(join(root, ...parts)).href;
const read = (...parts) => readFileSync(join(root, ...parts), 'utf8');
const escapeHtml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const facts = parse(read('src', 'data', 'facts.yaml'));
const sinceYear = facts.career.since_year.value;
const logo = read('src', 'assets', 'brand', 'logo-mark.svg');
const tokens = read('src', 'styles', 'tokens.css');

const font = (family, pack, file, style = 'normal') =>
  `@font-face { font-family: "${family}"; font-style: ${style}; font-weight: 100 900; src: url("${fileUrl('node_modules', ...pack.split('/'), 'files', file)}") format("woff2-variations"); unicode-range: ${file.includes('cyrillic') ? 'U+0400-045F' : file.includes('latin-ext') ? 'U+0100-02FF' : 'U+0000-00FF, U+2000-206F'}; }`;
const fonts = ['cyrillic', 'latin-ext', 'latin']
  .flatMap((set) => [
    font('Onest', '@fontsource-variable/onest', `onest-${set}-wght-normal.woff2`),
    font('Playfair Display', '@fontsource/playfair-display', `playfair-display-${set}-500-normal.woff2`),
    font('Playfair Display', '@fontsource/playfair-display', `playfair-display-${set}-500-italic.woff2`, 'italic'),
    font('JetBrains Mono', '@fontsource-variable/jetbrains-mono', `jetbrains-mono-${set}-wght-normal.woff2`),
  ])
  .join('\n');

function page(lang) {
  const hero = parse(read('src', 'texts', `home.${lang}.yaml`)).hero;
  // Звёздочки в заголовке выделяют слова, как на сайте.
  const title = escapeHtml(hero.title.replace('{sinceYear}', sinceYear)).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return `<!doctype html>
<html lang="${lang}" data-theme="light">
<meta charset="utf-8">
<style>
${fonts}
${tokens}
* { box-sizing: border-box; margin: 0; }
html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
body {
  display: grid; grid-template-columns: 1fr 372px; gap: 64px; align-items: center;
  padding: 64px 86px 64px 72px;
  background: var(--color-bg); color: var(--color-text); font-family: var(--font-text);
}
.brand { display: flex; align-items: center; gap: 18px; margin-bottom: 40px; }
.brand svg { width: 34px; height: 50px; flex: none; }
.name { font: 500 22px / 1 var(--font-mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-accent-text); }
h1 { font: 500 56px / 1.14 var(--font-display); font-variant-numeric: lining-nums; letter-spacing: -0.012em; text-wrap: balance; }
h1 em { font-style: italic; color: var(--color-accent-text); }
.lead { margin-top: 28px; font-size: 25px; line-height: 1.45; color: var(--color-text-muted); text-wrap: balance; }
.site { margin-top: 36px; font: 500 20px / 1 var(--font-mono); letter-spacing: 0.04em; }
.photo {
  width: 372px; height: 465px; object-fit: cover;
  border: 1px solid var(--color-line); border-radius: 3px; box-shadow: 14px 14px 0 var(--color-line);
}
</style>
<div>
  <div class="brand">${logo}<span class="name">${escapeHtml(hero.name)}</span></div>
  <h1>${title}</h1>
  <p class="lead">${escapeHtml(hero.lead)}</p>
  <p class="site">ganiev.pro</p>
</div>
<img class="photo" src="${fileUrl('src', 'assets', 'photos', 'portrait.jpg')}" alt="">
</html>`;
}

const chromePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((path) => existsSync(path));
if (!chromePath) throw new Error('Chrome не найден');

const work = mkdtempSync(join(tmpdir(), 'og-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${join(work, 'profile')}`,
  '--hide-scrollbars',
  '--no-first-run',
  '--allow-file-access-from-files',
  'about:blank',
]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let socket;
for (let attempt = 0; attempt < 50 && !socket; attempt++) {
  try {
    const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const tab = tabs.find((item) => item.type === 'page');
    if (tab) socket = new WebSocket(tab.webSocketDebuggerUrl);
  } catch {
    // Chrome ещё запускается.
  }
  if (!socket) await sleep(200);
}
if (!socket) throw new Error('Chrome не ответил');
await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));

let lastId = 0;
const pending = new Map();
const waiting = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id) pending.get(message.id)?.(message.result ?? message.error);
  else waiting.get(message.method)?.();
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    pending.set(++lastId, resolve);
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
const once = (method) => new Promise((resolve) => waiting.set(method, resolve));

try {
  mkdirSync(outDir, { recursive: true });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });

  for (const lang of ['en', 'ru', 'sr']) {
    const html = join(work, `${lang}.html`);
    writeFileSync(html, page(lang));
    const loaded = once('Page.loadEventFired');
    await send('Page.navigate', { url: pathToFileURL(html).href });
    await loaded;
    await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => document.querySelector("img").decode())', awaitPromise: true });
    await sleep(200);
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
    const file = join(outDir, `${lang}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`${lang}.jpg: ${Math.round(Buffer.from(data, 'base64').length / 1024)} КБ`);
  }
} finally {
  socket.close();
  chrome.kill();
  await sleep(300);
  try {
    rmSync(work, { recursive: true, force: true });
  } catch {
    // Временная папка, система удалит её позже.
  }
}
