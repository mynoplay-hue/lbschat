#!/usr/bin/env node
/**
 * Сборка Chat Pro.
 *
 *  1. Берёт читаемый исходник src/ChatPro.user.js (заголовок + тело).
 *  2. Оборачивает тело в функцию __chatProMain(), чтобы до запуска можно было
 *     проверить control.json (kill switch) и не запускать чат вовсе.
 *  3. Добавляет guard (build/guard.js).
 *  4. Минифицирует terser'ом (без обфускации: имена и логика остаются рабочими,
 *     но читать код становится неудобно).
 *  5. Пишет готовый файл ChatPro.user.js в корень репозитория.
 *
 * Запуск:  node build/build.mjs [--version 3.7]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const OWNER = 'mynoplay-hue';
const REPO = 'lbschat';
const BRANCH = 'main';

const SRC = resolve(root, 'src/ChatPro.user.js');
const GUARD = resolve(here, 'guard.js');
const OUT = resolve(root, 'ChatPro.user.js');

const rawBase = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}`;
const mirrorBase = `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@${BRANCH}`;

function parseHeader(text) {
  const match = text.match(/^\s*\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==[ \t]*\r?\n?/);
  if (!match) throw new Error('Не найден блок ==UserScript== в ' + SRC);
  const header = match[0];
  const body = text.slice(header.length);
  const meta = {};
  header.split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\/\/\s*@(\S+)\s+(.*)$/);
    if (m) (meta[m[1]] = meta[m[1]] || []).push(m[2].trim());
  });
  return { body, meta };
}

function renderHeader(meta) {
  const order = [
    'name', 'namespace', 'version', 'description', 'author', 'copyright',
    'match', 'icon', 'require', 'updateURL', 'downloadURL', 'supportURL',
    'homepageURL', 'grant', 'run-at', 'noframes',
  ];
  const lines = ['// ==UserScript=='];
  const used = new Set();
  for (const key of order) {
    if (!meta[key]) continue;
    used.add(key);
    for (const value of meta[key]) lines.push(`// @${key}`.padEnd(15) + ' ' + value);
  }
  for (const key of Object.keys(meta)) {
    if (used.has(key)) continue;
    for (const value of meta[key]) lines.push(`// @${key}`.padEnd(15) + ' ' + value);
  }
  lines.push('// ==/UserScript==');
  return lines.join('\n');
}

function versionArg() {
  const index = process.argv.indexOf('--version');
  return index > -1 ? process.argv[index + 1] : null;
}

const source = readFileSync(SRC, 'utf8');
const { body, meta } = parseHeader(source);
const version = versionArg() || (meta.version && meta.version[0]) || '0.0.0';

// Имя и namespace обязаны совпадать с опубликованными, иначе Tampermonkey
// поставит второй скрипт вместо обновления существующего.
meta.version = [version];
meta.name = ['Chat Pro'];
meta.namespace = [`https://github.com/${OWNER}/${REPO}`];
meta.updateURL = [`${rawBase}/ChatPro.user.js`];
meta.downloadURL = [`${rawBase}/ChatPro.user.js`];
meta.supportURL = [`https://github.com/${OWNER}/${REPO}`];
if (!meta.homepageURL) meta.homepageURL = [`https://github.com/${OWNER}/${REPO}#readme`];

const guard = readFileSync(GUARD, 'utf8')
  .replace(/__VERSION__/g, version)
  .replace(/__CONTROL_URL__/g, `${rawBase}/control.json`)
  .replace(/__MIRROR_URL__/g, `${mirrorBase}/control.json`)
  .replace(/__INSTALL_URL__/g, `${mirrorBase}/ChatPro.user.js`);

const banner = `/*
 * Chat Pro ${version} — собранный файл.
 * Исходники ведутся в закрытом виде, здесь только сборка.
 * Техническая поддержка: https://github.com/${OWNER}/${REPO}
 */`;

// Внешняя обёртка: ничего не протекает в глобальную область, кроме
// явных window.*-присваиваний внутри исходника.
const bundle = `(function () {
var __CHAT_PRO_VERSION__ = ${JSON.stringify(version)};
${guard}
function __chatProMain() {
${body}
}
})();
`;

const result = await minify(bundle, {
  // 2017: исходник использует ES6+, но не хотим, чтобы terser добавлял
  // операторы ?? и ?. — старые браузеры на них падают.
  ecma: 2017,
  compress: {
    ecma: 2017,
    passes: 2,
    drop_debugger: true,
    // console не трогаем: логи помогают диагностировать проблемы у игроков
    drop_console: false,
    unsafe: false,
    unsafe_methods: false,
    pure_getters: false,
    typeofs: false,
  },
  mangle: {
    toplevel: false,
    keep_fnames: false,
    properties: false,
    reserved: ['__chatProMain', 'CP_GUARD'],
  },
  format: { comments: false, ascii_only: false, beautify: false, semicolons: true },
});

if (!result.code) throw new Error('terser вернул пустой результат');

const output = `${renderHeader(meta)}\n\n${banner}\n${result.code}\n`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, output);

const kb = (n) => (n / 1024).toFixed(1) + ' КБ';
console.log(`Готово: ${OUT}`);
console.log(`Версия: ${version}`);
console.log(`Размер: ${kb(Buffer.byteLength(source))} -> ${kb(Buffer.byteLength(output))}`);
