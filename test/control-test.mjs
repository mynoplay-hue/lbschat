/**
 * Проверка удалённого управления: подставляет разные ответы control.json
 * и смотрит, запускается ли чат, показывается ли уведомление, работает ли
 * аварийное отключение на лету.
 *
 * Запуск: node test/control-test.mjs
 */
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const code = readFileSync(new URL('../ChatPro.user.js', import.meta.url), 'utf8');

function scenario(name, control, options = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body><canvas id="game"></canvas><div id="gameRoot"></div></body></html>`,
    { url: 'https://littlebigsnake.com/', runScripts: 'outside-only', pretendToBeVisual: true },
  );
  const { window } = dom;

  if (options.cache) {
    window.localStorage.setItem('chatProControlCache', JSON.stringify({
      ts: options.staleCache ? 0 : Date.now(),
      data: options.cache,
    }));
  }

  const errors = [];
  window.console = { log() {}, info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) };

  let fetchCount = 0;
  window.fetch = () => {
    fetchCount++;
    return Promise.resolve({ ok: !!control, json: () => Promise.resolve(control) });
  };

  const refStub = () => new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then' || prop === 'catch') return undefined;
      if (prop === 'key') return 'k';
      if (prop === 'push') return () => ({ key: 'k1', set: () => Promise.resolve() });
      if (prop === 'on' || prop === 'off' || prop === 'remove') return () => {};
      if (prop === 'once') return () => Promise.resolve({ val: () => null, forEach() {} });
      if (prop === 'toString' || prop === Symbol.toPrimitive) return () => '[ref]';
      return () => refStub();
    },
  });

  window.APP = { onClientReady() {} };
  window.DEFAULT_SCALE = 600;
  window.UnityBridge = { unityInstance: { Module: { HEAPU8: new Uint8Array(0), HEAP8: new Int8Array(0) } } };
  window.firebase = {
    apps: [],
    initializeApp: () => ({ name: 'x', options: { projectId: 'lbs-24b81' } }),
    database: Object.assign(() => ({ ref: () => refStub(), goOffline() {} }), { ServerValue: { TIMESTAMP: 1 } }),
  };

  let thrown = null;
  try { window.eval(code); } catch (e) { thrown = String(e); }

  return new Promise((resolve) => {
    setTimeout(() => {
      const doc = window.document;
      const result = {
        scenario: name,
        thrown,
        errors,
        chatBuilt: doc.querySelectorAll('button').length,
        notice: doc.getElementById('chatProDisabledNotice')?.textContent || null,
        updateNotice: doc.getElementById('chatProUpdateNotice')?.textContent || null,
        teardown: typeof window.__chatProTeardown,
        fetchCount,
        disabledFlag: window.localStorage.getItem('chatProDisabled'),
      };
      dom.window.close();
      resolve(result);
    }, 800);
  });
}

const cases = [
  ['enabled:true — всё запускается', { enabled: true, latestVersion: '3.6' }, {}],
  ['enabled:false — новый пользователь', { enabled: false, message: 'Тех.работы' }, {}],
  ['enabled:false из кэша — даже не стартует', { enabled: true }, { cache: { enabled: false, message: 'Отключено из кэша' } }],
  ['minVersion 99.0.0 — блок', { enabled: true, minVersion: '99.0.0' }, {}],
  ['latestVersion 9.9 — только уведомление', { enabled: true, latestVersion: '9.9' }, {}],
  ['control.json недоступен — fail open', null, {}],
  ['был включён, автор выключил — teardown на лету', { enabled: false, message: 'Отключено на лету' }, { cache: { enabled: true }, staleCache: true }],
];

for (const [name, control, opts] of cases) {
  const r = await scenario(name, control, opts);
  console.log(JSON.stringify(r, null, 1));
}
