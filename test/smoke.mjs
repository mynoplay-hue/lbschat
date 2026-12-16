/**
 * Дымовой тест: прогоняет userscript в jsdom с заглушками игры/Firebase.
 * Печатает диагностику (JSON) — удобно сравнивать исходник и сборку.
 *
 * Запуск: node test/smoke.mjs src/ChatPro.user.js
 *         node test/smoke.mjs ChatPro.user.js
 */
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const file = process.argv[2];
if (!file) { console.error('укажите файл'); process.exit(1); }

const dom = new JSDOM(
  `<!doctype html><html><head></head><body>
     <canvas id="game" width="800" height="600"></canvas>
     <div id="gameRoot"></div>
   </body></html>`,
  { url: 'https://littlebigsnake.com/', runScripts: 'outside-only', pretendToBeVisual: true },
);

const { window } = dom;
const errors = [];
const logs = [];

window.console = {
  log: (...a) => logs.push(['log', a.join(' ')]),
  info: (...a) => logs.push(['info', a.join(' ')]),
  warn: (...a) => logs.push(['warn', a.join(' ')]),
  error: (...a) => { errors.push(a.map(String).join(' ')); },
  debug: () => {},
};

window.fetch = () => Promise.resolve({ ok: false, json: () => Promise.resolve(null) });

function refStub() {
  return new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then' || prop === 'catch') return undefined;
      if (prop === 'key') return '-test-key';
      if (prop === 'push') return () => ({ key: 'k1', set: () => Promise.resolve(), then: undefined });
      if (prop === 'on' || prop === 'off' || prop === 'remove') return () => {};
      if (prop === 'once') return () => Promise.resolve({ val: () => null, forEach() {}, key: 'k', exists: () => false });
      if (prop === 'toString' || prop === Symbol.toPrimitive) return () => '[ref]';
      return () => refStub();
    },
  });
}

// Глобалы игры
window.APP = { onClientReady: function () {} };
window.DEFAULT_SCALE = 600;
window.UnityBridge = { unityInstance: { Module: { HEAPU8: new Uint8Array(0), HEAP8: new Int8Array(0) } } };

window.firebase = {
  apps: [],
  initializeApp: () => ({ name: 'ChatPro', options: { projectId: 'lbs-24b81' } }),
  database: Object.assign(() => ({ ref: () => refStub(), goOffline: () => {} }), { ServerValue: { TIMESTAMP: 1 } }),
};

const code = readFileSync(file, 'utf8');
let thrown = null;
try {
  window.eval(code);
} catch (e) {
  thrown = String(e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e);
}

// Чат стартует после готовности игры (интервал 50 мс), поэтому ждём
setTimeout(() => {
  const doc = window.document;
  const bodyChildren = Array.from(doc.body.children).map(
    (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className ? '.' + String(el.className).split(' ')[0] : ''),
  );

  const globals = ['cancelReply', 'scrollToMessage', 'showServerModeDialog', 'showRoomDialog',
    'showDisplaySettings', 'sendMessage', 'toggleEmojiPanel', 'showThemeSelector',
    'reconnectToFirebase', 'clearAllMessages', 'applyTheme', 'initializeFirebase',
    'ADS', '__chatProTeardown', '__chatProNotify'];

  const present = {};
  for (const g of globals) present[g] = typeof window[g];

  const counts = {
    styleCount: doc.querySelectorAll('style').length,
    buttons: doc.querySelectorAll('button').length,
    inputs: doc.querySelectorAll('input').length,
    bodyChildren: bodyChildren.length,
  };
  const logsTail = logs.slice(-3);

  dom.window.close();

  console.log(JSON.stringify({
    file,
    thrown,
    errors: errors.slice(0, 5),
    bodyChildren,
    globals: present,
    counts,
    lastLogs: logsTail,
  }, null, 2));
}, 600);
