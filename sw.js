/*
 * 连珠杂箱 - Service Worker（离线可用）
 * ------------------------------------------------------------
 * 棋友常在赛场，信号未必好。打谱、禁手、VCF 这几个工具页本身不依赖网络，
 * 把样式、脚本、字体和棋盘缓存下来，第二次打开就基本不用等。
 *
 * 策略（按代价从高到低排）：
 *   HTML      网络优先，失败回落缓存 —— 内容更新永远不会被缓存卡住；
 *   CSS/JS    缓存优先、后台更新 —— 首屏快，同时下次进来就是新的；
 *   字体/图片/WASM  缓存优先，不更新 —— 这些带内容哈希或极少变动；
 *   音频、大模型、?t= 探针  一律不缓存 —— 体积大或明确要求不走缓存。
 *
 * 版本号写在 CACHE 里：改了缓存策略就改这个常量，旧缓存会在激活时清掉。
 * 想彻底关掉：在地址后加 ?nosw=1，layout.js 会注销已注册的 Service Worker。
 */

var CACHE = 'zbx-v2';
var MAX_BYTES = 4 * 1024 * 1024;          /* 单个响应超过 4MB 不进缓存 */
var HTML_FALLBACK = '/404.html';

/* 预热：首页与全站共用的几样。失败不影响其它请求。
   样式与脚本的地址带 ?v= 版本号，这里先读一次 VERSION 才拼得对，
   否则预热下来的那份永远对不上页面真正要的地址。 */
var WARM_HTML = ['/', '/index.html'];
var WARM_ASSET = ['/assets/style.css', '/assets/layout.js'];

function readVersion() {
    return fetch(new Request('/VERSION', { cache: 'no-store' }))
        .then(function (res) { return res.ok ? res.text() : ''; })
        .then(function (txt) {
            var v = String(txt || '').split('\n')[0].trim();
            return /^\d+\.\d+\.\d+$/.test(v) ? v : '';
        })['catch'](function () { return ''; });
}

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            return readVersion().then(function (ver) {
                var urls = WARM_HTML.concat(WARM_ASSET.map(function (u) {
                    return ver ? u + '?v=' + ver : u;
                }));
                return Promise.all(urls.map(function (url) {
                    return fetch(new Request(url, { cache: 'reload' }))
                        .then(function (res) {
                            if (res && res.ok) { return cache.put(url, res); }
                        })['catch'](function () { /* 预热失败就跳过 */ });
                }));
            });
        }).then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) {
                return k === CACHE ? null : caches['delete'](k);
            }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

function isHtml(req, url) {
    if (req.mode === 'navigate') { return true; }
    if (req.destination === 'document') { return true; }
    return /\.html?$/i.test(url.pathname) || /\/$/.test(url.pathname);
}

function isAsset(url) {
    return /\.(?:css|js|mjs|json)$/i.test(url.pathname);
}

function isStatic(url) {
    return /\.(?:woff2?|ttf|otf|svg|png|jpe?g|gif|webp|avif|ico|wasm|data)$/i.test(url.pathname);
}

function tooBig(res) {
    var len = res.headers.get('content-length');
    return !!len && parseInt(len, 10) > MAX_BYTES;
}

function cacheable(res) {
    return res && res.status === 200 && res.type === 'basic' && !tooBig(res);
}

function put(cache, req, res) {
    if (!cacheable(res)) { return; }
    cache.put(req, res.clone())['catch'](function () { /* 配额满了就算了 */ });
}

/* 网络优先：拿到新的就顺手存一份 */
function networkFirst(req) {
    return fetch(req).then(function (res) {
        if (cacheable(res)) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { put(c, req, copy); });
        }
        return res;
    })['catch'](function () {
        return caches.match(req).then(function (hit) {
            return hit || caches.match(HTML_FALLBACK) || Promise.reject(new Error('offline'));
        });
    });
}

/* 缓存优先、后台更新：首屏不等网络 */
function staleWhileRevalidate(req) {
    return caches.open(CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
            var net = fetch(req).then(function (res) {
                put(cache, req, res);
                return res;
            });
            if (hit) {
                net['catch'](function () { /* 离线：手里这份就够了 */ });
                return hit;
            }
            return net;
        });
    });
}

/* 缓存优先：没有再取，取到也不回写（内容很少变） */
function cacheFirst(req) {
    return caches.match(req).then(function (hit) {
        if (hit) { return hit; }
        return fetch(req).then(function (res) {
            if (cacheable(res)) {
                var copy = res.clone();
                caches.open(CACHE).then(function (c) { put(c, req, copy); });
            }
            return res;
        });
    });
}

self.addEventListener('fetch', function (event) {
    var req = event.request;

    if (req.method !== 'GET') { return; }

    var url;
    try {
        url = new URL(req.url);
    } catch (e) {
        return;
    }

    if (url.origin !== self.location.origin) { return; }

    /* 明确要求不走缓存的探针（页脚读 VERSION、后台预览等）直接放行 */
    if (url.search.indexOf('t=') !== -1 || url.search.indexOf('nosw=1') !== -1) {
        return;
    }
    if (url.pathname === '/VERSION') { return; }
    if (req.cache === 'no-store' || req.cache === 'reload') { return; }

    /* 音频与模型文件体积大、几乎不复用，不进缓存 */
    if (/\.(?:mp3|ogg|wav|m4a|onnx|db|csv|ndjson|gz)$/i.test(url.pathname)) {
        return;
    }

    if (isHtml(req, url)) {
        event.respondWith(networkFirst(req));
        return;
    }
    if (isAsset(url)) {
        event.respondWith(staleWhileRevalidate(req));
        return;
    }
    if (isStatic(url)) {
        event.respondWith(cacheFirst(req));
    }
});
