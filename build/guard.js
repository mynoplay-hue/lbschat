/* =========================================================================
   Chat Pro :: runtime guard
   -------------------------------------------------------------------------
   Выполняется до основного кода. Отвечает за:
     * удалённое отключение (control.json -> "enabled": false)
     * минимальную разрешённую версию ("minVersion")
     * уведомление о новой версии ("latestVersion")
   Принцип "fail open": если control.json недоступен (нет сети, GitHub лёг,
   провайдер блокирует) — чат запускается как обычно.
   ========================================================================= */
var CP_GUARD = (function () {
    var VERSION = '__VERSION__';
    var CONTROL_URLS = ['__CONTROL_URL__', '__MIRROR_URL__'];
    var INSTALL_URL = '__INSTALL_URL__';
    var CACHE_KEY = 'chatProControlCache';
    var BLOCK_FLAG = 'chatProDisabled';
    var NOTICE_KEY = 'chatProUpdateNotice';
    var CACHE_TTL = 15 * 60 * 1000;
    var RECHECK_EVERY = 20 * 60 * 1000;
    var REQUEST_TIMEOUT = 4000;

    // На первом запуске ждём ответ control.json недолго (игра всё равно
    // грузится дольше), без ответа стартуем — fail open.
    var BOOT_TIMEOUT = 1400;
    var BOOT_REQUEST_TIMEOUT = 650;

    var started = false;
    var blocked = false;
    var timer = null;

    function safeGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
    function safeSet(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
    function safeDel(key) { try { localStorage.removeItem(key); } catch (e) {} }

    // Скрипт запускается на document-start: body может ещё не существовать.
    function whenBody(fn) {
        if (document.body) { fn(); return; }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function () { fn(); }, { once: true });
        } else {
            setTimeout(function () { whenBody(fn); }, 50);
        }
    }

    function readCache() {
        try {
            var raw = safeGet(CACHE_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
            return parsed;
        } catch (e) { return null; }
    }

    function writeCache(data) {
        try { safeSet(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: data })); } catch (e) {}
    }

    function parts(v) {
        var out = String(v == null ? '' : v).replace(/^v/i, '').split('-')[0].split('.');
        var nums = [];
        for (var i = 0; i < 3; i++) nums.push(parseInt(out[i], 10) || 0);
        return nums;
    }

    function versionLess(a, b) {
        var x = parts(a), y = parts(b);
        for (var i = 0; i < 3; i++) {
            if (x[i] < y[i]) return true;
            if (x[i] > y[i]) return false;
        }
        return false;
    }

    // Возвращает { block, reason, update }
    function evaluate(data) {
        var result = { block: false, reason: '', update: false };
        if (!data || typeof data !== 'object') return result;

        var msg = typeof data.message === 'string' ? data.message : '';

        if (data.enabled === false) {
            result.block = true;
            result.reason = msg || 'Chat Pro временно отключён автором.';
            return result;
        }

        if (Object.prototype.toString.call(data.blockedVersions) === '[object Array]' &&
            data.blockedVersions.indexOf(VERSION) !== -1) {
            result.block = true;
            result.reason = msg || 'Эта версия Chat Pro больше не поддерживается. Установите свежую.';
            return result;
        }

        if (data.minVersion && versionLess(VERSION, data.minVersion)) {
            result.block = true;
            result.reason = msg || ('Требуется обновление Chat Pro (минимум ' + data.minVersion + ').');
            return result;
        }

        if (data.latestVersion && versionLess(VERSION, data.latestVersion)) {
            result.update = true;
        }
        return result;
    }

    function showBlocked(reason) {
        whenBody(function () {
            try {
                if (document.getElementById('chatProDisabledNotice')) return;
                var box = document.createElement('div');
                box.id = 'chatProDisabledNotice';
                box.style.cssText = 'position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:2147483647;' +
                    'max-width:440px;padding:14px 18px;border-radius:12px;background:rgba(20,25,45,.97);color:#fff;' +
                    'border:1px solid rgba(150,100,255,.55);font:14px/1.45 Segoe UI,Arial,sans-serif;' +
                    'box-shadow:0 10px 40px rgba(0,0,0,.6);';
                box.textContent = reason;
                var hide = function () { if (box.parentNode) box.parentNode.removeChild(box); };
                box.addEventListener('click', hide);
                document.body.appendChild(box);
                setTimeout(hide, 9000);
            } catch (e) {}
        });
        try { console.warn('[ChatPro] disabled:', reason); } catch (e) {}
    }

    function notifyUpdate(info) {
        try {
            if (safeGet(NOTICE_KEY) === info.latestVersion) return;
            safeSet(NOTICE_KEY, info.latestVersion);
        } catch (e) {}

        try { console.info('[ChatPro] доступна версия ' + info.latestVersion + ': ' + INSTALL_URL); } catch (e) {}

        whenBody(function () {
            try {
                if (document.getElementById('chatProUpdateNotice')) return;
                var box = document.createElement('div');
                box.id = 'chatProUpdateNotice';
                box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:320px;' +
                    'padding:12px 14px;border-radius:12px;background:rgba(20,25,45,.97);color:#fff;' +
                    'border:1px solid rgba(150,100,255,.55);font:13px/1.45 Segoe UI,Arial,sans-serif;' +
                    'box-shadow:0 10px 30px rgba(0,0,0,.55);';
                var title = document.createElement('div');
                title.textContent = 'Доступно обновление Chat Pro ' + info.latestVersion;
                title.style.cssText = 'font-weight:600;margin-bottom:8px;';

                var link = document.createElement('a');
                link.href = INSTALL_URL;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = 'Обновить';
                link.style.cssText = 'display:inline-block;padding:6px 14px;border-radius:8px;background:#258b9a;' +
                    'color:#fff;text-decoration:none;font-weight:600;';

                var close = document.createElement('span');
                close.textContent = '✕';
                close.style.cssText = 'position:absolute;right:10px;top:8px;cursor:pointer;opacity:.6;';
                close.addEventListener('click', function () {
                    if (box.parentNode) box.parentNode.removeChild(box);
                });

                box.appendChild(close);
                box.appendChild(title);
                box.appendChild(link);
                document.body.appendChild(box);
                setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 20000);
            } catch (e) {}
        });
    }

    // Чат в 3.5+ инициализируется не сразу (ждёт готовности игры), поэтому
    // teardown может появиться позже — ждём его до ~6 секунд.
    function teardownWhenReady(reason, attempts) {
        var left = attempts == null ? 40 : attempts;
        if (typeof window.__chatProTeardown === 'function') {
            try { window.__chatProTeardown(reason); } catch (e) {}
            return;
        }
        if (left <= 0) { showBlocked(reason); return; }
        setTimeout(function () { teardownWhenReady(reason, left - 1); }, 150);
    }

    function applyControl(data, opts) {
        var verdict = evaluate(data);
        if (verdict.block) {
            blocked = true;
            // Флаг читает хук в исходнике: он не даёт чату стартовать,
            // если игра ещё не была готова в момент проверки.
            try { window.__chatProBlocked = true; } catch (e) {}
            safeSet(BLOCK_FLAG, '1');
            if (started) {
                teardownWhenReady(verdict.reason);
            } else if (!opts || !opts.quiet) {
                showBlocked(verdict.reason);
            }
            return verdict;
        }
        blocked = false;
        try { window.__chatProBlocked = false; } catch (e) {}
        safeDel(BLOCK_FLAG);
        if (verdict.update && started) notifyUpdate(data);
        return verdict;
    }

    function fetchControl(callback, attemptTimeout) {
        var perAttempt = attemptTimeout || REQUEST_TIMEOUT;
        var index = 0;
        function attempt() {
            if (index >= CONTROL_URLS.length) { callback(null); return; }
            var base = CONTROL_URLS[index++];
            var url = base + (base.indexOf('?') === -1 ? '?' : '&') + '_=' + Date.now();
            var settled = false;
            var timeout = setTimeout(function () {
                if (settled) return;
                settled = true;
                attempt();
            }, perAttempt);

            function finish(data) {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                if (data && typeof data === 'object') callback(data);
                else attempt();
            }

            try {
                if (typeof fetch !== 'function') { finish(null); return; }
                fetch(url, { cache: 'no-store', credentials: 'omit' })
                    .then(function (response) { return response.ok ? response.json() : null; })
                    .then(function (json) { finish(json); })
                    .catch(function () { finish(null); });
            } catch (e) { finish(null); }
        }
        attempt();
    }

    function check(options) {
        fetchControl(function (data) {
            if (!data) return; // fail open: сеть недоступна — ничего не меняем
            writeCache(data);
            applyControl(data, options || {});
        });
    }

    function start() {
        if (started || blocked) return;
        started = true;
        try {
            __chatProMain();
        } catch (error) {
            console.error('[ChatPro] не удалось запустить чат:', error);
        }
    }

    function boot() {
        var cached = readCache();

        if (cached) {
            var cachedVerdict = evaluate(cached.data);
            if (cachedVerdict.block) {
                blocked = true;
                applyControl(cached.data, { quiet: false });
                return;
            }
            start();
            if (cachedVerdict.update) notifyUpdate(cached.data);
            if (Date.now() - (cached.ts || 0) < CACHE_TTL) {
                schedule();
                return;
            }
            check({ quiet: true });
            schedule();
            return;
        }

        // Первый запуск: короткое ожидание ответа, иначе стартуем (fail open).
        var settled = false;
        var fallback = setTimeout(function () {
            if (settled) return;
            settled = true;
            start();
        }, BOOT_TIMEOUT);

        fetchControl(function (data) {
            if (settled) return;
            settled = true;
            clearTimeout(fallback);
            if (!data) { start(); return; }
            writeCache(data);
            var verdict = evaluate(data);
            if (verdict.block) { applyControl(data, {}); return; }
            start();
            if (verdict.update) notifyUpdate(data);
        }, BOOT_REQUEST_TIMEOUT);

        schedule();
    }

    function schedule() {
        if (timer) return;
        timer = setInterval(function () { check({ quiet: true }); }, RECHECK_EVERY);
    }

    return { boot: boot, check: check, version: VERSION };
})();

CP_GUARD.boot();
