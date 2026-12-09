/* 杂技 · 连珠英语 v3：四级词汇与连珠术语的背词台。
 * ---------------------------------------------------------------------------
 * 玩法：今日学习 / 只复习 / 四选一 / 拼写 / 听写 / 错词本 / 阅读 / 统计 / 词表。
 * 记忆：每张卡带 ef（难度因子）与 iv（当前间隔），按 SM-2 简版推进——
 *       认识 → 间隔 × ef；太简单 → 再放宽；模糊 → 小步走；不认识 → 退回 1 天并记账。
 *       间隔满 21 天算「掌握」，遗忘次数（lapse）多于攻克次数（fix）的词进错词本。
 * 已掌握：卡片上的「已掌握」（快捷键 5）把词标记为永久掌握，之后不再排进任何
 *       学习、复习、练习池；词表里可随时撤销。今日学习学完一组后必须做四选一，
 *       做完才算今日完成，另有「再学一组」可以继续加量。
 * 数据：assets/words-cet4.js、assets/words-renju.js、assets/reading-articles.js
 *       （tools/build_english_words.py 生成）。
 * 账号：右上角登录，全站共用一个云端账号（window.ZBX_ACCOUNT），
 *       背词进度随账号存云端，换设备登录同一账号即恢复，不用备份文件。
 * 换页：全站无刷新换页，本脚本只被注入一次，状态挂在 window.ZBX_EN 上，
 *       每次进入页面用 boot() 重建 DOM，监听器只绑一次（document 级委托）。
 */
(function () {
    'use strict';

    if (window.ZBX_EN) {
        window.ZBX_EN.boot();
        return;
    }

    /* ---------- 常量 ---------- */

    var K_PROG = 'zbxEn.p.';
    var EF0 = 2.5;          // 难度因子初值
    var EF_MIN = 1.3;
    var EF_MAX = 2.8;
    var MASTER_IV = 21;     // 间隔满 21 天算掌握
    var SPELL_ROUND = 30;   // 拼写 / 听写一组多少词
    var QUIZ_ROUND = 20;    // 四选一一轮多少题
    var LIST_STEP = 60;
    var CHART_DAYS = 14;

    var state = {
        user: null,
        data: null,
        mode: 'study',
        queue: [], idx: 0, flipped: false,
        studyKeys: [],          // 当前这一组学过的词，学完用来出「四选一」
        sess: { n: 0, ok: 0, bad: 0 },
        note: '',
        spell: null,
        listen: null,
        quiz: null,
        listFilter: 'all',
        listQuery: '',
        termQuery: '',
        termTag: 'all',
        listShown: LIST_STEP,
        listOpen: '',
        read: blankRead(),
        help: false
    };

    /* ---------- 小工具 ---------- */

    function $(sel, root) { return (root || document).querySelector(sel); }
    function el(id) { return document.getElementById(id); }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function storeGet(k) {
        try { return window.localStorage.getItem(k); } catch (err) { return null; }
    }
    function storeSet(k, v) {
        try { window.localStorage.setItem(k, v); return true; } catch (err) { return false; }
    }

    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function dstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function today() { return dstr(new Date()); }
    function shift(n) { var d = new Date(); d.setDate(d.getDate() + n); return dstr(d); }
    function dnum(s) {
        var p = String(s || '').split('-');
        if (p.length !== 3) { return 0; }
        return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
    }

    function secText(ms) {
        var s = Math.max(0, Math.round(ms / 1000));
        if (s < 60) { return s + ' 秒'; }
        var m = Math.floor(s / 60);
        if (m < 60) { return m + ' 分 ' + (s % 60 ? (s % 60) + ' 秒' : '整'); }
        return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分';
    }

    function shuffle(a) {
        var arr = a.slice();
        for (var i = arr.length - 1; i > 0; i -= 1) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = arr[j]; arr[j] = arr[i]; arr[i] = t;
        }
        return arr;
    }

    /* 稳定洗牌：同一个种子得到同一个顺序，刷新页面不会乱跳 */
    function seededShuffle(list, seedText) {
        var seed = 2166136261;
        var s = String(seedText || '');
        for (var i = 0; i < s.length; i += 1) {
            seed ^= s.charCodeAt(i);
            seed = (seed * 16777619) >>> 0;
        }
        var arr = list.slice();
        for (var j = arr.length - 1; j > 0; j -= 1) {
            seed = (seed * 1103515245 + 12345) >>> 0;
            var r = seed % (j + 1);
            var tmp = arr[j]; arr[j] = arr[r]; arr[r] = tmp;
        }
        return arr;
    }

    function toast(msg) {
        var t = el('en-toast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'en-toast';
            t.className = 'en-toast';
            document.body.appendChild(t);
        }
        t.textContent = msg;
        t.className = 'en-toast is-on';
        clearTimeout(toast.t);
        toast.t = setTimeout(function () { t.className = 'en-toast'; }, 1900);
    }

    /* ---------- 词库 ---------- */

    var WORDS = null;      // [{k,w,ph,tr,tag,bk,ex}]
    var BYKEY = null;      // k -> 词条
    var WORDIX = null;     // 小写词形 -> k（阅读点词用）

    function buildWords() {
        if (WORDS) { return; }
        var list = [];
        var ix = {};
        var rj = window.ZBX_WORDS_RENJU;
        var cet = window.ZBX_WORDS_CET4;
        if (rj && rj.words) {
            rj.words.forEach(function (r) {
                list.push({ k: 'r:' + r[0], w: r[0], ph: r[1], tr: r[2], tag: r[3] || '术语', bk: 'renju', ex: r[4] || '' });
            });
        }
        if (cet && cet.words) {
            cet.words.forEach(function (r) {
                list.push({
                    k: 'c:' + r[0], w: r[0], ph: r[1], tr: r[2], tag: '四级', bk: 'cet4', ex: '',
                    f: r[3] || '', rank: r[4] || 0
                });
            });
        }
        WORDS = list;
        BYKEY = {};
        list.forEach(function (w) { BYKEY[w.k] = w; });
        /* 术语优先入索引：同一个词两边都有时，文章里点开看到的是连珠那一条 */
        list.forEach(function (w) {
            var k = String(w.w).toLowerCase();
            if (!ix[k]) { ix[k] = w.k; }
        });
        WORDIX = ix;
    }

    function bookWords(bk) {
        buildWords();
        if (bk === 'all' || !bk) { return WORDS; }
        return WORDS.filter(function (w) { return w.bk === bk; });
    }

    function wordCounts() {
        buildWords();
        var c = { all: WORDS.length, cet4: 0, renju: 0 };
        WORDS.forEach(function (w) { c[w.bk] += 1; });
        return c;
    }

    function focusLabel(w) {
        if (!w || !w.f) { return ''; }
        return w.f === 'H' ? '高频' : (w.f === 'K' ? '重点' : '');
    }

    function focusHtml(w) {
        var s = focusLabel(w);
        if (!s) { return ''; }
        return '<span class="en-focus en-focus-' + (w.f === 'H' ? 'high' : 'key') + '" title="'
            + (w.f === 'H' ? '常用词频前 1200' : '四级重点考点词') + '">' + s + '</span>';
    }

    function focusCounts() {
        buildWords();
        var c = { high: 0, key: 0 };
        WORDS.forEach(function (w) { if (w.f === 'H') { c.high += 1; } else if (w.f === 'K') { c.key += 1; } });
        return c;
    }

    /* 阅读里点到的词形可能有变形，先直查，再按常见词尾回退 */
    function lookupKey(tok) {
        buildWords();
        var w = String(tok || '').toLowerCase().replace(/[’']s$/, '');
        if (!w) { return ''; }
        if (WORDIX[w]) { return WORDIX[w]; }
        var c = [];
        if (/ies$/.test(w)) { c.push(w.slice(0, -3) + 'y'); }
        if (/es$/.test(w)) { c.push(w.slice(0, -2)); }
        if (/s$/.test(w)) { c.push(w.slice(0, -1)); }
        if (/ed$/.test(w)) { c.push(w.slice(0, -2)); c.push(w.slice(0, -1)); }
        if (/ing$/.test(w)) { c.push(w.slice(0, -3)); c.push(w.slice(0, -3) + 'e'); }
        if (/([bdfglmnprst])\1(ed|ing)$/.test(w)) { c.push(w.replace(/([bdfglmnprt])\1(ed|ing)$/, '$1')); }
        if (/ly$/.test(w)) { c.push(w.slice(0, -2)); }
        for (var i = 0; i < c.length; i += 1) {
            if (WORDIX[c[i]]) { return WORDIX[c[i]]; }
        }
        return '';
    }

    /* ---------- 数据模型 ---------- */

    function blankData() {
        return {
            v: 5, book: 'all', dir: 'en2cn', goal: 20, speech: 1, rate: 0.95, focusOnly: 0,
            cards: {}, days: {}, reading: {},
            rev: 0, updatedMs: 0, created: today(), updated: today()
        };
    }

    function normalizeEnData(d) {
        if (!d || typeof d !== 'object') { return blankData(); }
        var base = blankData();
        ['book', 'dir', 'goal', 'speech', 'rate', 'focusOnly'].forEach(function (k) {
            if (d[k] == null) { d[k] = base[k]; }
        });
        if (!d.cards || typeof d.cards !== 'object') { d.cards = {}; }
        if (!d.days || typeof d.days !== 'object') { d.days = {}; }
        if (!d.reading || typeof d.reading !== 'object') { d.reading = {}; }
        /* 老卡只有 Leitner 盒位，补上 ef / iv / lapse，间隔按老盒子折算，进度不丢 */
        var OLD = [0, 1, 2, 4, 8, 16, 32, 60];
        Object.keys(d.cards).forEach(function (k) {
            var c = d.cards[k];
            if (!c || typeof c !== 'object') { delete d.cards[k]; return; }
            if (c.ef == null) { c.ef = EF0; }
            if (c.iv == null) {
                var b = Math.max(0, Math.min(OLD.length - 1, +(c.b || 0)));
                c.iv = Math.max(1, OLD[b]);
            }
            if (c.lapse == null) { c.lapse = 0; }
            if (c.fix == null) { c.fix = 0; }
            if (c.ok == null) { c.ok = 0; }
            if (c.bad == null) { c.bad = 0; }
            if (c.n == null) { c.n = 0; }
            if (c.due == null) { c.due = today(); }
            if (c.b == null) { c.b = 0; }
        });
        if (!d.rev) { d.rev = 0; }
        if (!d.updatedMs) { d.updatedMs = 0; }
        d.v = 5;
        return d;
    }

    function progMod() { return window.ZBX_PROGRESS || null; }

    function readLocal(name) {
        var raw = storeGet(K_PROG + name);
        if (!raw) { return null; }
        try { return normalizeEnData(JSON.parse(raw)); } catch (err) { return null; }
    }

    function stampOf(d) {
        return { ms: Number(d && d.updatedMs) || 0, rev: Number(d && d.rev) || 0 };
    }

    function isNewer(a, b) {
        var x = stampOf(a), y = stampOf(b);
        return x.ms > y.ms || (x.ms === y.ms && x.rev > y.rev);
    }

    /* 本地缓存和云端都要看：云端可能是旧档、还没拉下来，或者被别的标签页覆盖。
       谁更新用谁，并把较新的一份同步回另一边，避免「打开就被清空」。 */
    function loadData(name) {
        var local = readLocal(name);
        var gp = progMod();
        var cloud = null;
        if (gp && typeof gp.englishData === 'function') {
            try {
                var c = gp.englishData();
                if (c && typeof c === 'object') { cloud = normalizeEnData(c); }
            } catch (err) { cloud = null; }
        }
        if (!local && !cloud) { return blankData(); }
        if (!cloud) {
            try { if (gp && typeof gp.setEnglishData === 'function') { gp.setEnglishData(local); } } catch (err) { /* 云端稍后再试 */ }
            return local;
        }
        if (!local) {
            try { storeSet(K_PROG + name, JSON.stringify(cloud)); } catch (err) { /* 只读模式 */ }
            return cloud;
        }
        if (isNewer(local, cloud)) {
            try { if (gp && typeof gp.setEnglishData === 'function') { gp.setEnglishData(local); } } catch (err) { /* 云端稍后再试 */ }
            return local;
        }
        try { storeSet(K_PROG + name, JSON.stringify(cloud)); } catch (err) { /* 只读模式 */ }
        return cloud;
    }

    var saveTimer = null;
    var savePending = false;
    var quotaWarned = false;

    function writeData(payload) {
        /* 先落本机：哪怕云端未登录、网络断了、用户立刻关页，进度也留得住。 */
        var okLocal = storeSet(K_PROG + state.user, payload);
        var okCloud = false;
        var gp = progMod();
        if (gp && typeof gp.setEnglishData === 'function') {
            try {
                gp.setEnglishData(JSON.parse(payload));
                okCloud = true;
            } catch (err) { okCloud = false; }
        }
        if (!okLocal && !okCloud && !quotaWarned) {
            quotaWarned = true;
            toast('进度暂时没能保存，请检查浏览器存储或网络后重试');
        }
    }

    function flushSave() {
        clearTimeout(saveTimer);
        saveTimer = null;
        if (!savePending || !state.user || !state.data) { return; }
        savePending = false;
        writeData(JSON.stringify(state.data));
    }

    function saveData(now) {
        if (!state.user || !state.data) { return; }
        state.data.updated = today();
        state.data.rev = (state.data.rev || 0) + 1;
        state.data.updatedMs = Date.now();
        if (now) {
            savePending = true;
            flushSave();
            return;
        }
        savePending = true;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flushSave, 250);
    }

    /* ---------- 卡片与统计口径 ---------- */

    function day() {
        var t = today();
        var d = state.data.days[t];
        if (!d) { d = state.data.days[t] = { n: 0, r: 0, ok: 0, bad: 0 }; }
        return d;
    }

    function dayOf(dateStr) {
        return state.data.days[dateStr] || { n: 0, r: 0, ok: 0, bad: 0 };
    }

    function cardOf(k) {
        var c = state.data.cards[k];
        if (!c) {
            c = state.data.cards[k] = {
                b: 0, due: today(), n: 0, ok: 0, bad: 0,
                f: today(), t: today(), ef: EF0, iv: 1, lapse: 0, fix: 0
            };
        }
        return c;
    }

    /* 手动标记「已掌握」是永久的：不再进入任何学习 / 复习 / 练习池 */
    function isOwned(k) {
        var c = state.data && state.data.cards[k];
        return !!(c && c.mastered);
    }

    function inPool(k) { return !!BYKEY[k] && !isOwned(k); }

    function isMastered(c) { return !!c && (!!c.mastered || (c.iv || 0) >= MASTER_IV); }

    function statusOf(k) {
        var c = state.data.cards[k];
        if (!c || c.n === 0) { return ['new', '未学']; }
        if (isMastered(c)) { return ['done', '已掌握']; }
        return ['doing', '间隔 ' + (c.iv || 1) + ' 天'];
    }

    function dueText(c) {
        if (!c || !c.due) { return ''; }
        var gap = dnum(c.due) - dnum(today());
        if (gap <= 0) { return '今天该复习'; }
        if (gap === 1) { return '明天复习'; }
        return gap + ' 天后复习';
    }

    function dueKeys() {
        var t = today();
        var cards = state.data.cards;
        var out = [];
        Object.keys(cards).forEach(function (k) {
            var c = cards[k];
            var w = BYKEY[k];
            if (!w || isOwned(k)) { return; }
            if (state.data.book !== 'all' && w.bk !== state.data.book) { return; }
            if (c.due && c.due > t) { return; }
            if (!c.n) { return; }             /* 还没学过的不算待复习 */
            out.push({ k: k, c: c });
        });
        out.sort(function (a, b) {
            return (a.c.due || '').localeCompare(b.c.due || '') || (a.c.iv || 1) - (b.c.iv || 1);
        });
        return out.map(function (x) { return x.k; });
    }

    function newKeys(limit) {
        if (limit <= 0) { return []; }
        var pool = bookWords(state.data.book).filter(function (w) {
            if (isOwned(w.k) || (state.data.cards[w.k] && state.data.cards[w.k].n)) { return false; }
            /* 开启「优先高频重点」后，新词只从标记过的词里拿；到期的旧词照常复习。 */
            if (state.data.focusOnly && !w.f) { return false; }
            return true;
        });
        pool = seededShuffle(pool, (state.user || '') + today());
        if (state.data.focusOnly) {
            pool.sort(function (a, b) { return (a.f === 'H' ? 0 : 1) - (b.f === 'H' ? 0 : 1); });
        }
        return pool.slice(0, limit).map(function (w) { return w.k; });
    }

    function buildQueue(kind) {
        var due = dueKeys();
        if (kind === 'review') { return due; }
        /* 每日目标只是首组建议量；完成后继续进入「今日学习」仍可反复拿新词，不设总上限。 */
        return due.concat(newKeys(Math.max(1, state.data.goal || 20)));
    }

    function mistakesList() {
        var out = [];
        Object.keys(state.data.cards).forEach(function (k) {
            var c = state.data.cards[k];
            var w = BYKEY[k];
            if (!w || isOwned(k)) { return; }
            if (state.data.book !== 'all' && w.bk !== state.data.book) { return; }
            if ((c.lapse || 0) > (c.fix || 0)) {
                out.push({ k: k, gap: (c.lapse || 0) - (c.fix || 0) });
            }
        });
        out.sort(function (a, b) { return b.gap - a.gap; });
        return out.map(function (x) { return x.k; });
    }

    function masteredCount() {
        var n = 0;
        Object.keys(state.data.cards).forEach(function (k) {
            if (isMastered(state.data.cards[k])) { n += 1; }
        });
        return n;
    }

    function learnedCount() {
        var n = 0;
        Object.keys(state.data.cards).forEach(function (k) {
            if (state.data.cards[k].n > 0) { n += 1; }
        });
        return n;
    }

    function activeDays() {
        var days = state.data.days;
        return Object.keys(days).filter(function (d) {
            var x = days[d];
            return x && ((x.n || 0) + (x.r || 0)) > 0;
        }).sort();
    }

    function streak() {
        var days = state.data.days;
        var n = 0;
        var i = 0;
        if (!days[today()] || ((days[today()].n || 0) + (days[today()].r || 0)) === 0) { i = 1; }
        for (; i < 500; i += 1) {
            var d = days[shift(-i)];
            if (d && ((d.n || 0) + (d.r || 0)) > 0) { n += 1; } else { break; }
        }
        return n;
    }

    function longestStreak() {
        var list = activeDays();
        var best = 0;
        var run = 0;
        var prev = 0;
        list.forEach(function (d) {
            var x = dnum(d);
            run = (prev && x - prev === 1) ? run + 1 : 1;
            if (run > best) { best = run; }
            prev = x;
        });
        return best;
    }

    function accuracy() {
        var ok = 0;
        var bad = 0;
        Object.keys(state.data.cards).forEach(function (k) {
            var c = state.data.cards[k];
            ok += c.ok || 0;
            bad += c.bad || 0;
        });
        return { ok: ok, bad: bad, pct: ok + bad ? Math.round(ok / (ok + bad) * 100) : 0 };
    }

    /* ---------- 判分：SM-2 简版 ---------- */

    function gradeCard(c, g) {
        var old = c.iv || 1;
        var ef = c.ef || EF0;
        c.n = (c.n || 0) + 1;
        c.t = today();
        if (g === 'bad') {
            c.lapse = (c.lapse || 0) + 1;
            c.bad = (c.bad || 0) + 1;
            c.ef = Math.max(EF_MIN, ef - 0.2);
            c.iv = 1;
            c.b = 0;
        } else if (g === 'hard') {
            c.ok = (c.ok || 0) + 1;
            c.ef = Math.max(EF_MIN, ef - 0.15);
            c.iv = Math.max(1, Math.round(old * 1.2));
            if (!c.b) { c.b = 1; }
        } else if (g === 'easy') {
            c.ok = (c.ok || 0) + 1;
            c.fix = (c.fix || 0) + 1;
            c.ef = Math.min(EF_MAX, ef + 0.1);
            c.iv = Math.max(2, Math.round(old * ef * 1.35));
            c.b = Math.min(7, (c.b || 0) + 1);
        } else {
            c.ok = (c.ok || 0) + 1;
            c.fix = (c.fix || 0) + 1;
            c.iv = Math.max(1, Math.round(old * ef));
            c.b = Math.min(7, (c.b || 0) + 1);
        }
        c.due = shift(c.iv);
        return c;
    }

    /* 判分 + 记当日数：新卡计「今日新词」，老卡计「复习」 */
    function applyGrade(k, g) {
        var had = state.data.cards[k];
        var fresh = !had || !had.n;
        var c = cardOf(k);
        if (fresh) { c.f = today(); }
        gradeCard(c, g);
        var d = day();
        if (fresh) { d.n = (d.n || 0) + 1; } else { d.r = (d.r || 0) + 1; }
        if (g === 'bad') { d.bad = (d.bad || 0) + 1; } else { d.ok = (d.ok || 0) + 1; }
        return c;
    }

    function sessionScore(kind) {
        if (!state.sess.n || state.sess.scored) { return; }
        state.sess.scored = true;
        try {
            var gp = window.ZBX_PROGRESS;
            if (!gp || !gp.commit) { return; }
            var acc = state.sess.n ? Math.round(state.sess.ok / state.sess.n * 100) : 0;
            gp.commit('english', { ok: acc >= 60, ms: 0, diff: 1000 + Math.round(acc / 10) * 40, par: 0 });
            gp.changed();
        } catch (err) { /* 进度模块没加载也不影响练习 */ }
        if (kind) { /* 预留 */ }
    }

    /* ---------- 账号 ---------- */

    function validName(n) {
        var gp = progMod();
        if (gp && gp.validName) { return gp.validName(n); }
        return /^[\u4e00-\u9fa5A-Za-z0-9_-]{1,16}$/.test(String(n || '').trim());
    }

    function doEnter(name) {
        name = String(name || '').trim();
        if (!validName(name)) { return Promise.reject('用户名 2–20 位，可用中文、字母、数字、下划线或短横'); }
        enter(name);
        return Promise.resolve();
    }

    function enter(name) {
        state.user = name;
        state.data = loadData(name);
        state.mode = 'study';
        state.spell = null;
        state.listen = null;
        state.quiz = null;
        state.listFilter = 'all';
        state.listQuery = '';
        state.listShown = LIST_STEP;
        state.listOpen = '';
        state.queue = buildQueue('study');
        state.idx = 0;
        state.flipped = false;
        state.studyKeys = [];
        state.sess = { n: 0, ok: 0, bad: 0 };
        state.note = '';
        state.read = blankRead();
        state.help = false;
        hideLook();
        render();
    }

    function logout() {
        saveData(true);
        var acc = window.ZBX_ACCOUNT;
        if (acc && typeof acc.logout === 'function') {
            acc.logout().catch(function () {});
            return;
        }
        var gp = progMod();
        if (gp) { gp.setUser(''); }
        showGate();
    }

    /* ---------- 渲染：骨架 ---------- */

    function render() {
        var gate = el('en-gate');
        var body = el('en-body');
        if (!gate || !body) { return; }
        if (!state.user) {
            body.hidden = true;
            gate.hidden = false;
            renderGate();
        } else {
            gate.hidden = true;
            body.hidden = false;
            renderSide();
            renderStage();
        }
    }

    function renderGate() {
        var gate = el('en-gate');
        if (!gate) { return; }
        var acc = window.ZBX_ACCOUNT;
        var nick = acc && acc.nick ? acc.nick() : '';
        var c = wordCounts();
        gate.innerHTML = ''
            + '<div class="en-gate-in">'
            + '  <div class="en-gate-head">'
            + '    <p class="en-kicker">RENJU ENGLISH</p>'
            + '    <h2 class="en-gate-title">登录后开始背词</h2>'
            + '    <p class="en-gate-sub">用页面右上角的「登录 / 注册」进入。背词进度和各处成绩都保存在云端账号下，换设备登录同一个账号就能接着用。</p>'
            + '  </div>'
            + '  <div class="en-form">'
            + '    <p class="en-err" role="alert">' + esc(state.note || '') + '</p>'
            + '    <button type="button" class="en-btn en-btn-main" data-act="login">登录 / 注册</button>'
            + (nick ? '<p class="en-gate-foot">当前账号：' + esc(nick) + '，正在读取云端进度…</p>' : '')
            + '  </div>'
            + '  <p class="en-gate-foot">' + c.cet4 + ' 个四级词 ＋ ' + c.renju + ' 条连珠术语；'
            + '四种背词玩法、错词本、学习统计，另有 ' + articles().length + ' 篇五子棋英语阅读。</p>'
            + '</div>';
    }

    function renderSide() {
        var side = el('en-side');
        if (!side) { return; }
        var d = state.data;
        var counts = wordCounts();
        var due = dueKeys().length;
        var mist = mistakesList().length;
        var modes = [
            ['study', '今日学习', day().quizDone ? '今日已完成 · 可再学一组' : '学完需做四选一'],
            ['review', '只复习', '把到期的再过一遍'],
            ['quiz', '四选一', '看词选义 · 看义选词'],
            ['spell', '拼写', '看释义写单词'],
            ['listen', '听写', '听发音写单词'],
            ['mistakes', '错词本', mist ? mist + ' 个待攻克' : '还没有错词'],
            ['reading', '阅读', '仔细阅读 + 长篇匹配'],
            ['stats', '统计', '曲线、分布与战绩'],
            ['terms', '术语表', '212 条中英对照'],
            ['list', '词表', '检索与浏览']
        ];
        side.innerHTML = ''
            + '<div class="en-user">'
            + '  <span class="en-avatar">' + esc((state.user || '?').charAt(0)) + '</span>'
            + '  <span class="en-user-name">' + esc(state.user) + '</span>'
            + '  <button type="button" class="en-link" data-act="logout">退出</button>'
            + '</div>'
            + todayRing()
            + '<div class="en-nums" id="en-nums">' + numsHtml(due) + '</div>'
            + '<nav class="en-modes">'
            + modes.map(function (m) {
                return '<button type="button" class="en-mode' + (state.mode === m[0] ? ' is-on' : '') + '" data-act="mode" data-mode="' + m[0] + '">'
                    + '<b>' + m[1] + '</b><span>' + m[2] + '</span></button>';
            }).join('')
            + '</nav>'
            + '<div class="en-set">'
            + '  <p class="en-set-title">设置</p>'
            + '  <label class="en-row"><span>每日新词</span><select data-act="set" data-key="goal">'
            + [10, 20, 30, 50].map(function (n) {
                return '<option value="' + n + '"' + (d.goal === n ? ' selected' : '') + '>' + n + ' 个</option>';
            }).join('') + '</select></label>'
            + '  <label class="en-row"><span>词库</span><select data-act="set" data-key="book">'
            + [['all', '全部 ' + counts.all], ['cet4', '四级 ' + counts.cet4], ['renju', '连珠术语 ' + counts.renju]].map(function (o) {
                return '<option value="' + o[0] + '"' + (d.book === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></label>'
            + '  <label class="en-row en-row-sw"><span>优先高频重点</span><input type="checkbox" data-act="set" data-key="focusOnly"' + (d.focusOnly ? ' checked' : '') + '></label>'
            + '  <label class="en-row"><span>卡片方向</span><select data-act="set" data-key="dir">'
            + [['en2cn', '英 → 中'], ['cn2en', '中 → 英'], ['mix', '随机混合']].map(function (o) {
                return '<option value="' + o[0] + '"' + (d.dir === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></label>'
            + '  <label class="en-row"><span>朗读速度</span><select data-act="set" data-key="rate">'
            + [['0.8', '慢'], ['0.95', '常速'], ['1.15', '快']].map(function (o) {
                return '<option value="' + o[0] + '"' + (String(d.rate) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></label>'
            + '  <label class="en-row en-row-sw"><span>发音</span><input type="checkbox" data-act="set" data-key="speech"' + (d.speech ? ' checked' : '') + '></label>'
            + '  <div class="en-tools">'
            + '    <button type="button" class="en-btn en-btn-ghost" data-act="help">快捷键说明</button>'
            + '    <button type="button" class="en-btn en-btn-ghost en-btn-warn" data-act="reset">清空背词进度</button>'
            + '  </div>'
            + '  <p class="en-tip">进度自动保存到云端账号，换设备登录同一个账号即可接着背。</p>'
            + '</div>';
    }

    /* 今日目标环 */
    function todayRing() {
        var d = day();
        var goal = Math.max(1, state.data.goal);
        var done = Math.min(goal, (d.n || 0));
        var pct = goal ? done / goal : 0;
        var r = 26;
        var c = 2 * Math.PI * r;
        var off = (c * (1 - pct)).toFixed(1);
        return ''
            + '<div class="en-today">'
            + '  <div class="en-ring-wrap">'
            + '    <svg class="en-ring" viewBox="0 0 64 64" aria-hidden="true">'
            + '      <circle class="en-ring-bg" cx="32" cy="32" r="' + r + '"></circle>'
            + '      <circle class="en-ring-fg" cx="32" cy="32" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off + '"></circle>'
            + '    </svg>'
            + '    <span class="en-ring-t"><b>' + (d.n || 0) + '</b><i>/' + goal + '</i></span>'
            + '  </div>'
            + '  <p class="en-today-t">今日新词<b>' + (d.n || 0) + '</b>个，复习<b>' + (d.r || 0) + '</b>个，'
            + '正确率<b>' + ((d.ok || 0) + (d.bad || 0) ? Math.round((d.ok || 0) / ((d.ok || 0) + (d.bad || 0)) * 100) + '%' : '—') + '</b></p>'
            + '  <p class="en-today-step' + (d.quizDone ? ' is-done' : '') + '">'
            + (d.quizDone ? '今日四选一已完成，想多学可再学一组' : '学完一组后做四选一才算完成') + '</p>'
            + '</div>';
    }

    function numsHtml(due) {
        var ms = masteredCount();
        var total = bookWords(state.data.book).length;
        var acc = accuracy();
        var fc = focusCounts();
        return ''
            + '<div class="en-num"><b>' + (due == null ? dueKeys().length : due) + '</b><span>待复习</span></div>'
            + '<div class="en-num"><b>' + learnedCount() + '</b><span>已学</span></div>'
            + '<div class="en-num"><b>' + ms + '</b><span>已掌握</span></div>'
            + '<div class="en-num"><b>' + streak() + '</b><span>连续天数</span></div>'
            + '<div class="en-prog"><i style="width:' + Math.min(100, ms / Math.max(1, total) * 100).toFixed(1) + '%"></i></div>'
            + '<p class="en-prog-text">词库 ' + total + ' 词，掌握 ' + ms + '（' + acc.pct + '% 正确率）'
            + ' · 高频 ' + fc.high + ' / 重点 ' + fc.key
            + ' · 阅读 ' + Object.keys(state.data.reading || {}).length + '/' + articles().length + ' 篇</p>';
    }

    /* 侧栏里「错词本」的条数随手更新，省得每判一个词就整块重建侧栏 */
    function refreshMistBadge() {
        var box = $('.en-mode[data-mode="mistakes"] span');
        if (!box) { return; }
        var n = mistakesList().length;
        box.textContent = n ? n + ' 个待攻克' : '还没有错词';
    }

    function renderNums() {
        var box = el('en-nums');
        if (box) { box.innerHTML = numsHtml(); }
        refreshMistBadge();
        var ring = $('.en-today');
        if (ring && ring.parentNode) {
            var wrap = document.createElement('div');
            wrap.innerHTML = todayRing();
            ring.parentNode.replaceChild(wrap.firstChild, ring);
        }
    }

    function renderStage() {
        var main = el('en-main');
        if (!main) { return; }
        hideLook();
        if (state.mode === 'list') { renderList(main); return; }
        if (state.mode === 'spell') { renderSpell(main); return; }
        if (state.mode === 'listen') { renderListen(main); return; }
        if (state.mode === 'quiz') { renderQuiz(main); return; }
        if (state.mode === 'reading') { renderReading(main); return; }
        if (state.mode === 'stats') { renderStats(main); return; }
        if (state.mode === 'terms') { renderTerms(main); return; }
        renderCards(main);
    }

    /* ---------- 朗读 ---------- */

    function canSpeak() {
        return !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
    }

    function say(text, force) {
        if (!text) { return; }
        if (!force && !state.data.speech) { return; }
        if (!canSpeak()) { return; }
        try {
            window.speechSynthesis.cancel();
            var u = new window.SpeechSynthesisUtterance(String(text));
            u.lang = 'en-US';
            u.rate = +(state.data.rate || 0.95) || 0.95;
            window.speechSynthesis.speak(u);
        } catch (err) { /* 忽略 */ }
    }

    function dirOf(k) {
        var dir = state.data.dir;
        if (dir === 'en2cn') { return 'en2cn'; }
        if (dir === 'cn2en') { return 'cn2en'; }
        var h = 0;
        for (var i = 0; i < k.length; i += 1) { h = (h * 31 + k.charCodeAt(i)) >>> 0; }
        return h % 2 ? 'cn2en' : 'en2cn';
    }

    /* ---------- 卡片（今日学习 / 只复习 / 错词本） ---------- */

    function renderCards(main) {
        var q = state.queue;
        if (!q.length) {
            main.innerHTML = state.mode === 'mistakes'
                ? emptySession('错词本已经清空了', '答对的词会自动出本，接着往下走吧。')
                : emptySession('这一轮没有要过的词', '去「今日学习」拿新词，或在设置里换个词库。');
            return;
        }
        if (state.idx >= q.length) {
            sessionScore('card');
            var acc = state.sess.n ? Math.round(state.sess.ok / state.sess.n * 100) : 0;
            main.innerHTML = ''
                + '<div class="en-done">'
                + '  <p class="en-kicker">' + (state.mode === 'review' ? '复习完成' : (state.mode === 'study' ? '今日学习完成 · 还差四选一' : '这一轮走完了')) + '</p>'
                + '  <h2 class="en-done-num">' + state.sess.n + ' <small>词</small></h2>'
                + '  <p class="en-done-line">答对 ' + state.sess.ok + '，没记住 ' + state.sess.bad + '，正确率 ' + acc + '%</p>'
                + '  <p class="en-done-sub">进度已记入账号。错过的词进了错词本，隔天会再排给你。</p>'
                + '  <div class="en-done-btns">'
                + (state.mode === 'study'
                    ? '    <button type="button" class="en-btn en-btn-main" data-act="mode" data-mode="quiz">去做四选一（才算完成）</button>'
                    : '    <button type="button" class="en-btn en-btn-main" data-act="mode" data-mode="study">再来一轮</button>'
                        + '    <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="quiz">换四选一</button>')
                + '    <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="stats">看统计</button>'
                + '  </div>'
                + '</div>';
            return;
        }

        var item = q[state.idx];
        var k = item.key || item;
        var w = BYKEY[k];
        if (!w) { state.idx += 1; renderCards(main); return; }
        var c = state.data.cards[k];
        var dir = dirOf(k);
        var total = q.length;
        var pct = Math.round(state.idx / total * 100);
        var front, back;
        if (dir === 'en2cn') {
            front = '<p class="en-word">' + esc(w.w) + '</p>'
                + (w.ph ? '<p class="en-ph">/' + esc(w.ph) + '/</p>' : '');
            back = '<p class="en-tr">' + esc(w.tr) + '</p>';
        } else {
            front = '<p class="en-ask">' + esc(w.tr) + '</p>';
            back = '<p class="en-word en-word-sm">' + esc(w.w) + '</p>'
                + (w.ph ? '<p class="en-ph">/' + esc(w.ph) + '/</p>' : '');
        }
        var extra = (state.flipped && w.ex) ? '<p class="en-ex">' + esc(w.ex) + '</p>' : '';
        var badge = (!c || !c.n) ? '新词' : ('间隔 ' + (c.iv || 1) + ' 天');
        var lapse = (c && c.lapse) ? ' · 错过 ' + c.lapse + ' 次' : '';
        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="en-count">' + (state.idx + 1) + ' / ' + total
            + (item.again ? ' · 回头再看' : '') + '</p>'
            + '<div class="en-card' + (state.flipped ? ' is-back' : '') + '" data-act="flip" role="button" tabindex="0">'
            + '  <div class="en-card-top"><span class="en-badge">' + esc(w.tag) + '</span>'
            + '    ' + focusHtml(w)
            + '    <span class="en-box">' + badge + lapse + '</span></div>'
            + '  <div class="en-face">' + front + (state.flipped ? '<hr class="en-rule">' + back + extra : '') + '</div>'
            + '  <div class="en-hint">' + (state.flipped ? '记住了按 3，拿不准按 2，没见过按 1，太熟按 4，已掌握按 5' : '想一下，再翻面（空格）') + '</div>'
            + '</div>'
            + (state.flipped
                ? '<div class="en-actions en-actions-5">'
                + '<button type="button" class="en-btn en-grade en-grade-bad" data-act="grade" data-g="bad"><b>不认识</b><span>1</span></button>'
                + '<button type="button" class="en-btn en-grade en-grade-hard" data-act="grade" data-g="hard"><b>模糊</b><span>2</span></button>'
                + '<button type="button" class="en-btn en-grade en-grade-good" data-act="grade" data-g="good"><b>认识</b><span>3</span></button>'
                + '<button type="button" class="en-btn en-grade en-grade-easy" data-act="grade" data-g="easy"><b>太简单</b><span>4</span></button>'
                + '<button type="button" class="en-btn en-grade en-grade-owned" data-act="own" data-k="' + esc(k) + '"><b>已掌握</b><span>5 · 不再出现</span></button>'
                + '</div>'
                : '<div class="en-actions">'
                + '<button type="button" class="en-btn en-btn-main" data-act="flip">翻面看释义（空格）</button>'
                + (canSpeak() ? '<button type="button" class="en-btn en-btn-ghost" data-act="say" data-k="' + esc(k) + '">朗读</button>' : '')
                + '<button type="button" class="en-btn en-btn-ghost" data-act="own" data-k="' + esc(k) + '">已掌握（5）</button>'
                + '</div>');
    }

    function emptySession(title, sub) {
        return ''
            + '<div class="en-done">'
            + '  <p class="en-kicker">空空如也</p>'
            + '  <h2 class="en-done-num">0 <small>词</small></h2>'
            + '  <p class="en-done-line">' + esc(title) + '</p>'
            + '  <p class="en-done-sub">' + esc(sub || '') + '</p>'
            + '  <div class="en-done-btns">'
            + '    <button type="button" class="en-btn en-btn-main" data-act="mode" data-mode="study">今日学习</button>'
            + '    <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="list">翻词表</button>'
            + '  </div>'
            + '</div>';
    }

    function rememberStudyKey(k) {
        if (state.studyKeys.indexOf(k) < 0) { state.studyKeys.push(k); }
    }

    function grade(g) {
        if (!state.queue.length || state.idx >= state.queue.length) { return; }
        var item = state.queue[state.idx];
        var k = item.key || item;
        applyGrade(k, g);
        state.sess.n += 1;
        rememberStudyKey(k);
        if (g === 'bad') {
            state.sess.bad += 1;
            var at = Math.min(state.queue.length, state.idx + 4);
            state.queue.splice(at, 0, { key: k, again: true });
        } else {
            state.sess.ok += 1;
        }
        saveData();
        state.idx += 1;
        state.flipped = false;
        if (state.idx >= state.queue.length && state.mode === 'study') { finishStudy(); return; }
        renderStage();
        renderNums();
    }

    /* 「已掌握」：这个词永久退出所有学习 / 复习 / 练习，词表里还能撤销 */
    function ownWord(k) {
        if (!inPool(k)) { return; }
        var c = cardOf(k);
        c.mastered = 1;
        c.iv = Math.max(c.iv || 0, MASTER_IV);
        c.due = shift(MASTER_IV);
        c.n = Math.max(1, c.n || 0);
        state.queue = state.queue.filter(function (x) { return (x.key || x) !== k; });
        if (state.idx > state.queue.length) { state.idx = state.queue.length; }
        saveData(true);
        toast('「' + BYKEY[k].w + '」已掌握，以后不会再出现');
        if (state.mode === 'study' && state.queue.length && state.idx >= state.queue.length) { finishStudy(); return; }
        renderStage();
        renderNums();
    }

    function unownWord(k) {
        var c = state.data.cards[k];
        if (!c || !c.mastered) { return; }
        delete c.mastered;
        c.iv = 1;
        c.due = today();
        saveData(true);
        toast('「' + BYKEY[k].w + '」已恢复，会重新排进学习');
        renderSide();
        renderStage();
        renderNums();
    }

    /* ---------- 四选一 ---------- */

    function pickQuizKeys(n) {
        var due = shuffle(dueKeys());
        var fresh = newKeys(Math.max(2, Math.round(n / 3)));
        var rest = shuffle(bookWords(state.data.book)
            .filter(function (w) { return !isOwned(w.k) && state.data.cards[w.k] && state.data.cards[w.k].n; })
            .map(function (w) { return w.k; }));
        var out = [];
        function push(k) { if (k && out.indexOf(k) < 0) { out.push(k); } }
        due.forEach(push);
        fresh.forEach(push);
        rest.forEach(push);
        return out.slice(0, n);
    }

    function makeQuizItem(k) {
        var w = BYKEY[k];
        var dir = state.data.dir;
        if (dir === 'mix') { dir = Math.random() < 0.5 ? 'en2cn' : 'cn2en'; }
        var pool = bookWords(state.data.book).filter(function (x) { return !isOwned(x.k); });
        if (pool.length < 4) { pool = bookWords('all').filter(function (x) { return !isOwned(x.k); }); }
        var opts = [k];
        var guard = 0;
        while (opts.length < 4 && guard < 300) {
            guard += 1;
            var o = pool[Math.floor(Math.random() * pool.length)];
            if (!o || o.k === k || opts.indexOf(o.k) >= 0) { continue; }
            if (dir === 'en2cn') {
                if (String(o.tr) === String(w.tr)) { continue; }
            } else if (String(o.w).toLowerCase() === String(w.w).toLowerCase()) { continue; }
            opts.push(o.k);
        }
        opts = shuffle(opts);
        return { k: k, dir: dir, opts: opts, ans: opts.indexOf(k) };
    }

    function startQuiz(keys, followup) {
        var list = keys && keys.length
            ? keys.filter(inPool)
            : pickQuizKeys(QUIZ_ROUND);
        list = shuffle(list).slice(0, QUIZ_ROUND);
        var items = list.map(makeQuizItem);
        state.quiz = {
            items: items, i: 0, picked: -1, ok: 0, bad: 0, log: [],
            scored: false, followup: !!followup
        };
    }

    /* 今日学习学完一组：用这一组刚学过的词做四选一，做完才算完成 */
    function finishStudy() {
        sessionScore('card');
        if (!state.studyKeys.length) {
            renderStage();
            renderNums();
            return;
        }
        startQuiz(state.studyKeys, true);
        state.mode = 'quiz';
        renderSide();
        renderStage();
        renderNums();
        try { window.scrollTo(0, 0); } catch (err) { /* 忽略 */ }
    }

    /* 想多学：在今日目标之外再拿一组新词 */
    function moreGroup() {
        var used = {};
        state.studyKeys.forEach(function (k) { used[k] = 1; });
        var pool = bookWords(state.data.book).filter(function (w) {
            return !isOwned(w.k) && !used[w.k]
                && (!state.data.cards[w.k] || !state.data.cards[w.k].n);
        }).map(function (w) { return w.k; });
        var keys = seededShuffle(pool, (state.user || '') + today() + 'more' + Date.now())
            .slice(0, Math.max(1, state.data.goal || 20));
        state.mode = 'study';
        state.queue = keys;
        state.idx = 0;
        state.flipped = false;
        state.studyKeys = [];
        state.sess = { n: 0, ok: 0, bad: 0 };
        state.quiz = null;
        if (!keys.length) { toast('词库里暂时没有新词了'); }
        renderSide();
        renderStage();
        renderNums();
    }

    function renderQuiz(main) {
        if (!state.quiz) { startQuiz(); }
        var q = state.quiz;
        if (!q || !q.items.length) {
            main.innerHTML = emptySession('词库里还没有能出题的词', '先在「今日学习」过一遍，或换个词库。');
            return;
        }
        if (q.i >= q.items.length) {
            if (!q.scored) {
                q.scored = true;
                try {
                    var gp = window.ZBX_PROGRESS;
                    if (gp && gp.commit) {
                        var acc0 = q.items.length ? Math.round(q.ok / q.items.length * 100) : 0;
                        gp.commit('english', { ok: acc0 >= 60, ms: 0, diff: 1000 + Math.round(acc0 / 10) * 40, par: 0 });
                        gp.changed();
                    }
                } catch (err) { /* 忽略 */ }
            }
            if (q.followup && !day().quizDone) {
                day().quizDone = 1;
                saveData(true);
                renderSide();
                renderNums();
            }
            var acc = q.items.length ? Math.round(q.ok / q.items.length * 100) : 0;
            var wrong = q.log.filter(function (x) { return !x.ok; });
            main.innerHTML = ''
                + '<div class="en-done">'
                + '  <p class="en-kicker">' + (q.followup ? '今日学习完成' : '四选一完成') + '</p>'
                + '  <h2 class="en-done-num">' + q.ok + ' <small>/ ' + q.items.length + ' 题</small></h2>'
                + '  <p class="en-done-line">' + (q.followup ? '这一组学完，四选一也做完了，今天算完成 · ' : '')
                    + '正确率 ' + acc + '%，答错 ' + wrong.length + ' 个词</p>'
                + (wrong.length
                    ? '<p class="en-done-sub">错的这些已退回重学，明天先排给你：'
                        + wrong.slice(0, 12).map(function (x) {
                            var w = BYKEY[x.k];
                            return w ? '<span class="en-chip-tag">' + esc(w.w) + '</span>' : '';
                        }).join('') + '</p>'
                    : '<p class="en-done-sub">全对，这一轮可以往下加新词了。</p>')
                + '  <div class="en-done-btns">'
                + (q.followup
                    ? '<button type="button" class="en-btn en-btn-main" data-act="more-group">再学一组</button>'
                    : '<button type="button" class="en-btn en-btn-main" data-act="quiz-again">再来一轮</button>')
                + '    <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="study">回到卡片</button>'
                + '    <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="stats">看统计</button>'
                + '  </div>'
                + '</div>';
            return;
        }

        var it = q.items[q.i];
        var w = BYKEY[it.k];
        if (!w) { q.i += 1; q.picked = -1; renderQuiz(main); return; }
        var picked = q.picked;
        var pct = Math.round(q.i / q.items.length * 100);
        var head = it.dir === 'en2cn'
            ? '<p class="en-word">' + esc(w.w) + '</p>' + (w.ph ? '<p class="en-ph">/' + esc(w.ph) + '/</p>' : '')
            : '<p class="en-ask en-ask-lg">' + esc(w.tr) + '</p>';
        var opts = it.opts.map(function (okey, i) {
            var ow = BYKEY[okey] || { w: '?', tr: '?' };
            var label = it.dir === 'en2cn' ? ow.tr : ow.w;
            var cls = 'en-opt';
            if (picked >= 0) {
                if (i === it.ans) { cls += ' is-right'; }
                else if (i === picked) { cls += ' is-wrong'; }
            }
            return '<button type="button" class="' + cls + '" data-act="quiz-pick" data-i="' + i + '"'
                + (picked >= 0 ? ' disabled' : '') + '>'
                + '<span class="en-opt-k">' + 'ABCD'.charAt(i) + '</span>'
                + '<span class="en-opt-t">' + esc(label) + '</span></button>';
        }).join('');
        var fb = '';
        if (picked >= 0) {
            var ok = picked === it.ans;
            var c = state.data.cards[it.k];
            fb = '<div class="en-why' + (ok ? ' is-ok' : '') + '">'
                + '<b>' + (ok ? '答对了' : '正确答案是 ' + 'ABCD'.charAt(it.ans)) + '</b>'
                + '<span class="en-why-w">' + esc(w.w) + (w.ph ? ' /' + esc(w.ph) + '/' : '') + '</span>'
                + '<span class="en-why-tr">' + esc(w.tr) + '</span>'
                + (w.ex ? '<span class="en-why-ex">' + esc(w.ex) + '</span>' : '')
                + '<span class="en-why-next">' + esc(dueText(c)) + '</span>'
                + '</div>';
        }
        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="en-count">第 ' + (q.i + 1) + ' / ' + q.items.length + ' 题 · '
            + (it.dir === 'en2cn' ? '看词选义' : '看义选词') + '</p>'
            + '<div class="en-card en-card-quiz">'
            + '  <div class="en-card-top"><span class="en-badge">' + esc(w.tag) + '</span>'
            + '    <span class="en-box">' + esc(statusOf(it.k)[1]) + '</span></div>'
            + '  <div class="en-face en-face-q">' + head + '</div>'
            + '</div>'
            + '<div class="en-opts en-opts-quad">' + opts + '</div>'
            + fb
            + (picked >= 0
                ? '<div class="en-actions"><button type="button" class="en-btn en-btn-main" data-act="quiz-next">'
                    + (q.i + 1 >= q.items.length ? '看成绩（回车）' : '下一题（回车）') + '</button></div>'
                : '<p class="en-hint-line">按 1–4 或直接点选项</p>');
    }

    function quizPick(i) {
        var q = state.quiz;
        if (!q || q.picked >= 0 || q.i >= q.items.length) { return; }
        var it = q.items[q.i];
        var ok = i === it.ans;
        q.picked = i;
        q.log.push({ k: it.k, ok: ok, dir: it.dir });
        if (ok) { q.ok += 1; } else { q.bad += 1; }
        applyGrade(it.k, ok ? 'good' : 'bad');
        var w = BYKEY[it.k];
        if (w && it.dir === 'cn2en') { say(w.w); }
        saveData(true);
        renderStage();
        renderNums();
    }

    function quizNext() {
        var q = state.quiz;
        if (!q || q.picked < 0) { return; }
        q.i += 1;
        q.picked = -1;
        renderStage();
    }

    function quizAgain() {
        startQuiz();
        renderStage();
    }

    /* ---------- 拼写 ---------- */

    function learnedKeys() {
        return Object.keys(state.data.cards).filter(function (k) {
            var w = BYKEY[k];
            var c = state.data.cards[k];
            if (!inPool(k) || !c || !c.n) { return false; }
            if (state.data.book !== 'all' && w.bk !== state.data.book) { return false; }
            return true;
        });
    }

    function startSpell() {
        var keys = seededShuffle(learnedKeys(), (state.user || '') + today() + 'spell' + Date.now()).slice(0, SPELL_ROUND);
        state.spell = { keys: keys, i: 0, shown: false, ok: 0, bad: 0 };
        renderStage();
    }

    function normWord(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }

    function renderSpell(main) {
        if (!state.spell) { startSpell(); return; }
        var sp = state.spell;
        if (!sp.keys.length) {
            main.innerHTML = emptySession('还没有学过的词可以拼', '先在「今日学习」过一遍，学过的词才进拼写池。');
            return;
        }
        if (sp.i >= sp.keys.length) {
            main.innerHTML = ''
                + '<div class="en-done">'
                + '  <p class="en-kicker">拼写完成</p>'
                + '  <h2 class="en-done-num">' + sp.ok + '<small>/' + sp.keys.length + '</small></h2>'
                + '  <p class="en-done-line">拼对 ' + sp.ok + '，拼错 ' + sp.bad + '</p>'
                + '  <div class="en-done-btns"><button type="button" class="en-btn en-btn-main" data-act="spell-again">再来一组</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="listen">换听写</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="study">回到学习</button></div>'
                + '</div>';
            return;
        }
        var w = BYKEY[sp.keys[sp.i]];
        var pct = Math.round(sp.i / sp.keys.length * 100);
        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="en-count">' + (sp.i + 1) + ' / ' + sp.keys.length + ' · 看释义写单词</p>'
            + '<div class="en-card en-card-spell">'
            + '  <div class="en-card-top"><span class="en-badge">' + esc(w.tag) + '</span><span class="en-box">拼写</span></div>'
            + '  <div class="en-face"><p class="en-ask en-ask-lg">' + esc(w.tr) + '</p>'
            + '  <p class="en-spell-tip">首字母 ' + esc(w.w.charAt(0)) + '，共 '
            + esc(w.w.replace(/[^A-Za-z]/g, '').length) + ' 个字母</p>'
            + (sp.shown ? '<hr class="en-rule"><p class="en-word en-word-sm">' + esc(w.w) + '</p>'
                + (w.ph ? '<p class="en-ph">/' + esc(w.ph) + '/</p>' : '') : '')
            + '  </div>'
            + '  <div class="en-spell-in"><input id="en-spell" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"'
            + ' placeholder="写单词，回车提交"' + (sp.shown ? ' disabled' : '') + '></div>'
            + '  <p class="en-err" id="en-spell-msg" role="status">' + esc(state.note || '') + '</p>'
            + '</div>'
            + '<div class="en-actions">'
            + (sp.shown
                ? '<button type="button" class="en-btn en-btn-main" data-act="spell-next">下一个（回车）</button>'
                : '<button type="button" class="en-btn en-btn-main" data-act="spell-check">检查</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="spell-reveal">不会，看答案</button>')
            + '</div>';
        var inp = el('en-spell');
        if (inp && !sp.shown) {
            try { inp.focus(); } catch (err) { /* 忽略 */ }
        }
    }

    function spellCheck() {
        var sp = state.spell;
        if (!sp || sp.shown) { return; }
        var w = BYKEY[sp.keys[sp.i]];
        var inp = el('en-spell');
        var val = inp ? inp.value : '';
        var right = normWord(val) === normWord(w.w);
        sp.shown = true;
        if (right) { sp.ok += 1; } else { sp.bad += 1; }
        state.note = right ? '对了：' + w.w : '写的是「' + (val || '空') + '」，答案是 ' + w.w;
        applyGrade(w.k, right ? 'good' : 'bad');
        saveData();
        renderStage();
        renderNums();
    }

    function spellNext() {
        var sp = state.spell;
        if (!sp) { return; }
        sp.i += 1;
        sp.shown = false;
        state.note = '';
        renderStage();
    }

    function spellReveal() {
        var sp = state.spell;
        if (!sp || sp.shown) { return; }
        var w = BYKEY[sp.keys[sp.i]];
        sp.shown = true;
        sp.bad += 1;
        state.note = '答案是 ' + w.w;
        applyGrade(w.k, 'bad');
        saveData();
        renderStage();
        renderNums();
    }

    /* ---------- 听写 ---------- */

    function startListen() {
        var keys = seededShuffle(learnedKeys(), (state.user || '') + today() + 'listen' + Date.now()).slice(0, SPELL_ROUND);
        state.listen = { keys: keys, i: 0, shown: false, ok: 0, bad: 0, plays: 0, auto: -1 };
        renderStage();
    }

    function renderListen(main) {
        if (!state.listen) { startListen(); return; }
        var l = state.listen;
        if (!canSpeak()) {
            main.innerHTML = emptySession('这个浏览器不能朗读', '听写要用浏览器自带的语音合成，换 Chrome / Edge / Safari 再试，或先用「拼写」。');
            return;
        }
        if (!l.keys.length) {
            main.innerHTML = emptySession('还没有学过的词可以听写', '先在「今日学习」过一遍，学过的词才进听写池。');
            return;
        }
        if (l.i >= l.keys.length) {
            main.innerHTML = ''
                + '<div class="en-done">'
                + '  <p class="en-kicker">听写完成</p>'
                + '  <h2 class="en-done-num">' + l.ok + '<small>/' + l.keys.length + '</small></h2>'
                + '  <p class="en-done-line">听对 ' + l.ok + '，听错 ' + l.bad + '</p>'
                + '  <div class="en-done-btns"><button type="button" class="en-btn en-btn-main" data-act="listen-again">再来一组</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="spell">换拼写</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="study">回到学习</button></div>'
                + '</div>';
            return;
        }
        var w = BYKEY[l.keys[l.i]];
        var pct = Math.round(l.i / l.keys.length * 100);
        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="en-count">' + (l.i + 1) + ' / ' + l.keys.length + ' · 听发音写单词</p>'
            + '<div class="en-card en-card-spell">'
            + '  <div class="en-card-top"><span class="en-badge">' + esc(w.tag) + '</span><span class="en-box">听写</span></div>'
            + '  <div class="en-face">'
            + '    <button type="button" class="en-speaker" data-act="listen-play" aria-label="再听一遍">🔊</button>'
            + '    <p class="en-spell-tip">' + (l.shown ? '共 ' + w.w.replace(/[^A-Za-z]/g, '').length + ' 个字母'
                : '点喇叭重听；听完把词写下来') + '</p>'
            + (l.shown ? '<hr class="en-rule"><p class="en-word en-word-sm">' + esc(w.w) + '</p>'
                + (w.ph ? '<p class="en-ph">/' + esc(w.ph) + '/</p>' : '') + '<p class="en-tr">' + esc(w.tr) + '</p>' : '')
            + '  </div>'
            + '  <div class="en-spell-in"><input id="en-listen" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"'
            + ' placeholder="写下听到的单词，回车提交"' + (l.shown ? ' disabled' : '') + '></div>'
            + '  <p class="en-err" role="status">' + esc(state.note || '') + '</p>'
            + '</div>'
            + '<div class="en-actions">'
            + (l.shown
                ? '<button type="button" class="en-btn en-btn-main" data-act="listen-next">下一个（回车）</button>'
                : '<button type="button" class="en-btn en-btn-main" data-act="listen-check">检查</button>'
                + '<button type="button" class="en-btn en-btn-ghost" data-act="listen-reveal">不会，看答案</button>')
            + '</div>';
        var inp = el('en-listen');
        if (inp && !l.shown) {
            try { inp.focus(); } catch (err) { /* 忽略 */ }
        }
        if (!l.shown && l.auto !== l.i) {
            l.auto = l.i;
            window.setTimeout(function () { say(w.w, true); }, 80);
        }
    }

    function listenCheck() {
        var l = state.listen;
        if (!l || l.shown) { return; }
        var w = BYKEY[l.keys[l.i]];
        var inp = el('en-listen');
        var val = inp ? inp.value : '';
        var right = normWord(val) === normWord(w.w);
        l.shown = true;
        if (right) { l.ok += 1; } else { l.bad += 1; }
        state.note = right ? '对了：' + w.w : '写的是「' + (val || '空') + '」，答案是 ' + w.w;
        applyGrade(w.k, right ? 'good' : 'bad');
        saveData();
        renderStage();
        renderNums();
    }

    function listenNext() {
        var l = state.listen;
        if (!l) { return; }
        l.i += 1;
        l.shown = false;
        state.note = '';
        renderStage();
    }

    /* ---------- 统计 ---------- */

    function lastDays(n) {
        var out = [];
        for (var i = n - 1; i >= 0; i -= 1) { out.push(shift(-i)); }
        return out;
    }

    function renderStats(main) {
        var days = lastDays(CHART_DAYS);
        var peak = 1;
        var sumN = 0, sumR = 0, sumOk = 0, sumBad = 0;
        days.forEach(function (d) {
            var x = dayOf(d);
            peak = Math.max(peak, (x.n || 0) + (x.r || 0));
            sumN += x.n || 0;
            sumR += x.r || 0;
            sumOk += x.ok || 0;
            sumBad += x.bad || 0;
        });
        var bars = days.map(function (d) {
            var x = dayOf(d);
            var n = x.n || 0;
            var r = x.r || 0;
            var tot = n + r;
            var wd = '日一二三四五六'.charAt(new Date(dnum(d) * 86400000).getUTCDay());
            var tip = d + '　新词 ' + n + ' · 复习 ' + r
                + ((x.ok || 0) + (x.bad || 0) ? '　正确率 ' + Math.round((x.ok || 0) / ((x.ok || 0) + (x.bad || 0)) * 100) + '%' : '');
            return '<div class="en-col" title="' + esc(tip) + '">'
                + '<div class="en-col-bars">'
                + '<i class="en-col-new" style="height:' + Math.round(n / peak * 100) + '%"></i>'
                + '<i class="en-col-rev" style="height:' + Math.round(r / peak * 100) + '%"></i>'
                + '</div>'
                + '<span class="en-col-x">' + (tot || '') + '</span>'
                + '<span class="en-col-d">' + esc(d.slice(5)) + '<i>' + wd + '</i></span>'
                + '</div>';
        }).join('');

        var bk = [0, 0, 0, 0];
        var learned = 0;
        Object.keys(state.data.cards).forEach(function (k) {
            var c = state.data.cards[k];
            if (!BYKEY[k] || !c.n) { return; }
            learned += 1;
            var iv = c.iv || 1;
            if (iv >= MASTER_IV) { bk[3] += 1; }
            else if (iv >= 7) { bk[2] += 1; }
            else if (iv >= 2) { bk[1] += 1; }
            else { bk[0] += 1; }
        });
        var bkName = ['1 天内', '2–6 天', '7–20 天', '21 天以上（掌握）'];
        var bkMax = Math.max(1, bk[0], bk[1], bk[2], bk[3]);
        var bkHtml = bkName.map(function (t, i) {
            return '<div class="en-bucket">'
                + '<span class="en-bucket-t">' + esc(t) + '</span>'
                + '<span class="en-bucket-bar"><i style="width:' + Math.round(bk[i] / bkMax * 100) + '%"></i></span>'
                + '<b>' + bk[i] + '</b></div>';
        }).join('');

        var acc = accuracy();
        var total = bookWords(state.data.book).length;
        var persAcc = (sumOk + sumBad) ? Math.round(sumOk / (sumOk + sumBad) * 100) : 0;
        main.innerHTML = ''
            + '<div class="en-stats-head">'
            + '  <p class="en-kicker">PROGRESS</p>'
            + '  <h2 class="en-gate-title">这 ' + CHART_DAYS + ' 天背了 ' + (sumN + sumR) + ' 个词</h2>'
            + '  <p class="en-gate-sub">柱子是新词与复习的分布，越靠右越是最近；灰色是复习，金色是新词。'
            + '下面的间隔分布能看出词库熟到什么程度——落在「21 天以上」的才算真掌握。</p>'
            + '</div>'
            + '<div class="en-chart">' + bars + '</div>'
            + '<p class="en-chart-legend"><span class="lg-new">新词</span><span class="lg-rev">复习</span>'
            + '　' + CHART_DAYS + ' 天合计：新词 ' + sumN + '，复习 ' + sumR + '，正确率 ' + persAcc + '%</p>'
            + '<div class="en-kv">'
            + '  <div><b>' + total + '</b><span>词库总量</span></div>'
            + '  <div><b>' + learned + '</b><span>已学</span></div>'
            + '  <div><b>' + bk[3] + '</b><span>已掌握</span></div>'
            + '  <div><b>' + acc.pct + '%</b><span>累计正确率</span></div>'
            + '  <div><b>' + streak() + '</b><span>当前连续</span></div>'
            + '  <div><b>' + longestStreak() + '</b><span>最长连续</span></div>'
            + '  <div><b>' + activeDays().length + '</b><span>累计学习天数</span></div>'
            + '  <div><b>' + acc.ok + '/' + (acc.ok + acc.bad) + '</b><span>累计对错</span></div>'
            + '</div>'
            + '<p class="en-set-title">间隔分布<span class="en-faint">　共 ' + learned + ' 个学过的词</span></p>'
            + '<div class="en-buckets">' + bkHtml + '</div>'
            + '<div class="en-actions">'
            + '  <button type="button" class="en-btn en-btn-main" data-act="mode" data-mode="study">接着学</button>'
            + '  <button type="button" class="en-btn en-btn-ghost" data-act="mode" data-mode="mistakes">看错词本</button>'
            + '</div>';
    }

    /* ---------- 词表 ---------- */

    function matchedWords() {
        var list = bookWords(state.data.book);
        var q = state.listQuery.trim().toLowerCase();
        var f = state.listFilter;
        var mist = {};
        mistakesList().forEach(function (k) { mist[k] = 1; });
        return list.filter(function (w) {
            if (q && w.w.toLowerCase().indexOf(q) < 0 && String(w.tr).toLowerCase().indexOf(q) < 0) { return false; }
            var st = statusOf(w.k)[0];
            if (f === 'new') { return st === 'new'; }
            if (f === 'doing') { return st === 'doing'; }
            if (f === 'done') { return st === 'done'; }
            if (f === 'mist') { return !!mist[w.k]; }
            if (f === 'high') { return w.f === 'H'; }
            if (f === 'key') { return w.f === 'K'; }
            if (f === 'focus') { return !!w.f; }
            return true;
        });
    }

    function detailHtml(w, c) {
        var rows = [
            ['音标', w.ph ? '/' + w.ph + '/' : '—'],
            ['释义', w.tr],
            ['标记', focusLabel(w) ? (focusLabel(w) + (w.rank ? '（常用词频第 ' + w.rank + ' 位）' : '（考点词）')) : '普通词'],
            ['状态', statusOf(w.k)[1]],
            ['下次复习', c && c.mastered ? '已永久掌握，不再排课' : (c && c.n ? dueText(c) + '（间隔 ' + (c.iv || 1) + ' 天）' : '还没学')],
            ['答对 / 答错', c ? (c.ok || 0) + ' / ' + (c.bad || 0) : '0 / 0'],
            ['错过的次数', c ? String(c.lapse || 0) : '0']
        ];
        return '<div class="en-detail">'
            + (w.ex ? '<p class="en-detail-ex">' + esc(w.ex) + '</p>' : '')
            + '<dl class="en-detail-dl">' + rows.map(function (r) {
                return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
            }).join('') + '</dl>'
            + '<div class="en-detail-btns">'
            + (canSpeak() ? '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="card-do" data-do="say" data-k="' + esc(w.k) + '">朗读</button>' : '')
            + '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="card-do" data-do="today" data-k="' + esc(w.k) + '">加入今日</button>'
            + (c && c.mastered
                ? '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="card-do" data-do="unown" data-k="' + esc(w.k) + '">取消已掌握</button>'
                : '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="card-do" data-do="master" data-k="' + esc(w.k) + '">标记掌握（不再出现）</button>')
            + (c ? '<button type="button" class="en-btn en-btn-ghost en-btn-mini en-btn-warn" data-act="card-do" data-do="clear" data-k="' + esc(w.k) + '">清除记录</button>' : '')
            + '</div></div>';
    }

    function renderListBody() {
        var all = matchedWords();
        var rows = all.slice(0, state.listShown).map(function (w) {
            var st = statusOf(w.k);
            var open = state.listOpen === w.k;
            var c = state.data.cards[w.k];
            return '<li class="en-row-item' + (open ? ' is-open' : '') + '">'
                + '<button type="button" class="en-row-btn" data-act="list-open" data-k="' + esc(w.k) + '">'
                + '  <span class="en-row-w">' + focusHtml(w) + esc(w.w) + (w.ph ? '<i>/' + esc(w.ph) + '/</i>' : '') + '</span>'
                + '  <span class="en-row-t">' + esc(w.tr) + '</span>'
                + '  <span class="en-dot en-dot-' + st[0] + '" title="' + esc(st[1]) + '"></span>'
                + '</button>'
                + (open ? detailHtml(w, c) : '')
                + '</li>';
        }).join('');
        return '<p class="en-list-count">' + all.length + ' 个词'
            + (all.length > state.listShown ? '，先看前 ' + state.listShown + ' 个' : '') + '</p>'
            + (rows ? '<ul class="en-list">' + rows + '</ul>' : '<p class="en-empty">没有匹配的词。</p>')
            + (all.length > state.listShown
                ? '<div class="en-actions"><button type="button" class="en-btn en-btn-ghost" data-act="list-more">再看 ' + LIST_STEP + ' 个</button></div>'
                : '');
    }

    function renderList(main) {
        main.innerHTML = ''
            + '<div class="en-list-head">'
            + '  <input id="en-q" class="en-search" type="search" placeholder="搜单词或释义" value="' + esc(state.listQuery) + '" autocomplete="off">'
            + '  <div class="en-chips">'
            + [['all', '全部'], ['high', '高频'], ['key', '重点'], ['focus', '高频+重点'],
                ['new', '未学'], ['doing', '学习中'], ['done', '已掌握'], ['mist', '错词']].map(function (c) {
                return '<button type="button" class="en-chip' + (state.listFilter === c[0] ? ' is-on' : '') + '" data-act="filter" data-f="' + c[0] + '">' + c[1] + '</button>';
            }).join('')
            + '  </div>'
            + '</div>'
            + '<p class="en-hint-line">点一行展开详情：发音、加入今日、标记掌握</p>'
            + '<div id="en-list-body">' + renderListBody() + '</div>';
        var q = el('en-q');
        if (q && state.listQuery) {
            try { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } catch (err) { /* 忽略 */ }
        }
    }

    function refreshListBody() {
        var body = el('en-list-body');
        if (body) { body.innerHTML = renderListBody(); }
    }

    /* ---------- 术语对照表（由杂技独立页面并入） ---------- */

    function matchedTerms() {
        var q = state.termQuery.trim().toLowerCase();
        return bookWords('renju').filter(function (w) {
            if (state.termTag !== 'all' && w.tag !== state.termTag) { return false; }
            if (!q) { return true; }
            return (w.w + ' ' + w.tr + ' ' + (w.ph || '') + ' ' + (w.ex || '')).toLowerCase().indexOf(q) >= 0;
        });
    }

    function termsBodyHtml() {
        var list = matchedTerms();
        var rows = list.map(function (w) {
            return '<tr><td class="en-term-en"><b>' + esc(w.w) + '</b>'
                + (w.ph ? '<i>/' + esc(w.ph) + '/</i>' : '') + '</td>'
                + '<td>' + esc(w.tr) + '</td><td>' + esc(w.ex || '—') + '</td></tr>';
        }).join('');
        return '<p class="en-list-count">' + list.length + ' / ' + bookWords('renju').length + ' 条</p>'
            + (rows ? '<div class="table-scroll"><table class="crosstab en-terms"><thead><tr>'
                + '<th>英文</th><th>中文</th><th>例句</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
                : '<p class="en-empty">没有匹配的术语。</p>');
    }

    function renderTerms(main) {
        var tags = [];
        bookWords('renju').forEach(function (w) {
            if (tags.indexOf(w.tag) < 0) { tags.push(w.tag); }
        });
        main.innerHTML = ''
            + '<div class="en-list-head">'
            + '  <input id="en-term-q" class="en-search" type="search" placeholder="搜英文、中文或例句" value="' + esc(state.termQuery) + '" autocomplete="off">'
            + '  <div class="en-chips">'
            + [['all', '全部']].concat(tags.map(function (t) { return [t, t]; })).map(function (c) {
                return '<button type="button" class="en-chip' + (state.termTag === c[0] ? ' is-on' : '') + '" data-act="term-filter" data-tag="' + esc(c[0]) + '">' + esc(c[1]) + '</button>';
            }).join('')
            + '  </div>'
            + '</div>'
            + '<p class="en-hint-line">与背词卡共用同一份 212 条术语数据，不再单独展示。</p>'
            + '<div id="en-term-body">' + termsBodyHtml() + '</div>';
        var q = el('en-term-q');
        if (q && state.termQuery) {
            try { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } catch (err) { /* 忽略 */ }
        }
    }

    function refreshTermsBody() {
        var body = el('en-term-body');
        if (body) { body.innerHTML = termsBodyHtml(); }
    }

    function cardDo(what, k) {
        if (!k || !BYKEY[k]) { return; }
        if (what === 'say') { say(BYKEY[k].w, true); return; }
        if (what === 'today') {
            var c = cardOf(k);
            c.due = today();
            toast('「' + BYKEY[k].w + '」已排进今日复习');
        } else if (what === 'master') {
            ownWord(k);
            return;
        } else if (what === 'unown') {
            unownWord(k);
            return;
        } else if (what === 'clear') {
            delete state.data.cards[k];
            toast('已清除这个词的记录');
        }
        saveData(true);
        renderSide();
        renderStage();
    }

    /* ---------- 五子棋主题阅读 ---------- */

    var ARTICLES = null;

    function articles() {
        if (ARTICLES) { return ARTICLES; }
        var d = window.ZBX_READING;
        ARTICLES = (d && (d.words || d.passages)) || [];
        return ARTICLES;
    }

    function currentArticle() {
        var id = state.read.id;
        if (!id) { return null; }
        var list = articles();
        for (var i = 0; i < list.length; i += 1) { if (list[i].id === id) { return list[i]; } }
        return null;
    }

    function isMatch(p) { return !!(p && p.type === 'matching'); }

    function blankRead() {
        return { id: null, order: null, idx: 0, picked: -1, answers: [], match: {}, done: false, t0: 0, wrongOnly: false };
    }

    function wordCount(p) {
        var raw = isMatch(p)
            ? p.sections.map(function (x) { return x.text; }).join(' ')
            : String((p.text || []).join(' '));
        return raw.trim().split(/\s+/).length;
    }

    function itemCount(p) { return isMatch(p) ? p.statements.length : p.questions.length; }

    function orderOf(p) {
        if (isMatch(p)) { return p.statements.map(function (_, i) { return i; }); }
        if (state.read.order) { return state.read.order; }
        return p.questions.map(function (_, i) { return i; });
    }

    function scoreOf(p) {
        if (isMatch(p)) {
            return p.statements.filter(function (s, i) { return state.read.match[i] === s.a; }).length;
        }
        var order = orderOf(p);
        var ok = 0;
        order.forEach(function (qi) {
            if (state.read.answers[qi] === p.questions[qi].a) { ok += 1; }
        });
        return ok;
    }

    function typeLabel(p) { return isMatch(p) ? '长篇阅读 · 信息匹配' : '仔细阅读'; }

    /* 正文里凡是词库收了的词都包一层可点的金线，点开查义、顺手加入背词 */
    function wrapText(t) {
        var s = String(t || '');
        var re = /[A-Za-z][A-Za-z'’\-]*/g;
        var out = [];
        var last = 0;
        var m;
        while ((m = re.exec(s)) !== null) {
            if (m.index > last) { out.push(esc(s.slice(last, m.index))); }
            var tok = m[0];
            var k = lookupKey(tok);
            if (k) {
                out.push('<b class="en-w" role="button" tabindex="0" data-act="look" data-k="' + esc(k) + '">' + esc(tok) + '</b>');
            } else {
                out.push(esc(tok));
            }
            last = m.index + tok.length;
        }
        if (last < s.length) { out.push(esc(s.slice(last))); }
        return out.join('');
    }

    function glossHtml(p) {
        if (!p.gloss || !p.gloss.length) { return ''; }
        return ''
            + '<div class="en-gloss">'
            + '  <span class="en-gloss-title">生词</span>'
            + p.gloss.map(function (g) { return '<span class="en-gloss-item"><b>' + esc(g[0]) + '</b> ' + esc(g[1]) + '</span>'; }).join('')
            + '  <button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="read-words">全部加入背词</button>'
            + '</div>';
    }

    function readFoot() {
        return '<div class="en-read-foot"><button type="button" class="en-link" data-act="read-back">← 返回文章列表</button></div>';
    }

    function renderReading(main) {
        var list = articles();
        if (!state.read.id) {
            var done = list.filter(function (p) { return state.data.reading[p.id]; }).length;
            main.innerHTML = ''
                + '<div class="en-read-intro">'
                + '  <p class="en-kicker">READING PRACTICE</p>'
                + '  <h2 class="en-gate-title">仔细阅读，也有长篇匹配</h2>'
                + '  <p class="en-gate-sub">五子棋主题文章 ＋ 3 篇真实四级阅读题库文章，均按五道选择题的仔细阅读排布；'
                + '另有四级「长篇阅读·信息匹配」：八百词以上分成 A–J 段，十个句子各自找出处。'
                + '题库篇目标注来源，正文里带金色虚线的词点一下就能查义、加入背词。已完成 ' + done + ' / ' + list.length + ' 篇。</p>'
                + '</div>'
                + (list.length
                    ? '<div class="en-read-grid">' + list.map(function (p) {
                        var rec = state.data.reading[p.id] || {};
                        var best = rec.best == null ? '还没做' : ('最好 ' + rec.best + ' / ' + itemCount(p));
                        return '<button type="button" class="en-read-card" data-act="read-open" data-id="' + esc(p.id) + '">'
                            + '<span class="en-read-top"><span class="en-badge' + (isMatch(p) ? ' en-badge-alt' : '') + '">' + esc(p.topic) + '</span>'
                            + '<span class="en-box">' + esc(best) + '</span></span>'
                            + '<b>' + esc(p.title) + '</b>'
                            + '<span>' + esc(typeLabel(p)) + ' · ' + wordCount(p) + ' 词 · ' + itemCount(p) + ' 题'
                            + (rec.attempts ? ' · 做过 ' + rec.attempts + ' 次' : '') + '</span>'
                            + '</button>';
                    }).join('') + '</div>'
                    : '<p class="en-empty">阅读文章还没生成，先运行 tools/build_english_words.py。</p>');
            return;
        }

        var p = currentArticle();
        if (!p) { state.read = blankRead(); renderReading(main); return; }
        if (isMatch(p)) { renderMatching(main, p); return; }

        var order = orderOf(p);
        var qi = order[state.read.idx];
        var q = p.questions[qi];
        var picked = state.read.picked;
        var total = order.length;
        var pct = Math.round(state.read.idx / total * 100);

        if (q == null) { renderDone(main, p); return; }

        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + pct + '%"></i></div>'
            + '<p class="en-count">' + esc(p.title) + ' · 第 ' + (state.read.idx + 1) + ' / ' + total + ' 题'
            + (state.read.wrongOnly ? ' · 只做错题' : '') + '</p>'
            + '<article class="en-article">'
            + p.text.map(function (t) { return '<p>' + wrapText(t) + '</p>'; }).join('')
            + '</article>'
            + (p.source ? '<p class="en-src-line">来源：' + esc(p.source) + '</p>' : '')
            + '<p class="en-hint-line">带金线的词点一下可查义、加入背词</p>'
            + glossHtml(p)
            + '<div class="en-quiz">'
            + '  <p class="en-qtitle">' + esc(q.q) + '</p>'
            + '  <div class="en-opts">' + q.options.map(function (o, i) {
                var cls = 'en-opt';
                if (picked >= 0) {
                    if (i === q.a) { cls += ' is-right'; }
                    else if (i === picked) { cls += ' is-wrong'; }
                }
                return '<button type="button" class="' + cls + '" data-act="read-pick" data-i="' + i + '">'
                    + '<span class="en-opt-k">' + 'ABCD'.charAt(i) + '</span>'
                    + '<span class="en-opt-t">' + esc(o) + '</span></button>';
            }).join('') + '</div>'
            + (picked >= 0
                ? '<div class="en-why"><b>' + (picked === q.a ? '答对了。' : '正确答案：' + 'ABCD'.charAt(q.a)) + '</b>' + esc(q.why) + '</div>'
                    + '<div class="en-actions"><button type="button" class="en-btn en-btn-main" data-act="read-next">'
                    + (state.read.idx + 1 >= total ? '看成绩' : '下一题') + '</button></div>'
                : '')
            + '</div>'
            + readFoot();
    }

    function renderMatching(main, p) {
        var total = p.statements.length;
        var done = state.read.done;
        var pickedN = Object.keys(state.read.match).length;
        var got = done ? scoreOf(p) : 0;

        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:' + (done ? 100 : Math.round(pickedN / total * 100)) + '%"></i></div>'
            + '<p class="en-count">' + esc(p.title) + ' · 长篇阅读 · 已选 ' + pickedN + ' / ' + total + '</p>'
            + (done
                ? '<div class="en-score"><b>' + got + '</b> / ' + total + ' 题 · 正确率 ' + Math.round(got / total * 100) + '%</div>'
                : '')
            + '<article class="en-article en-sections">'
            + p.sections.map(function (x) {
                return '<section class="en-sec"><b class="en-sec-l">' + esc(x.l) + '</b>'
                    + (x.t ? '<span class="en-sec-t">' + esc(x.t) + '</span>' : '')
                    + '<p>' + wrapText(x.text) + '</p></section>';
            }).join('')
            + '</article>'
            + glossHtml(p)
            + '<div class="en-quiz en-match">'
            + '  <p class="en-qtitle">下面每句话出自哪一段？为每句选一个段落（可重复选同一段）。</p>'
            + '  <ol class="en-mlist">'
            + p.statements.map(function (s, i) {
                var mine = state.read.match[i] || '';
                var cls = 'en-mitem';
                if (done) { cls += mine === s.a ? ' is-right' : ' is-wrong'; }
                var opts = '<option value=""' + (mine ? '' : ' selected') + '>—</option>'
                    + p.sections.map(function (x) {
                        return '<option value="' + esc(x.l) + '"' + (mine === x.l ? ' selected' : '') + '>' + esc(x.l) + '</option>';
                    }).join('');
                return '<li class="' + cls + '">'
                    + '<div class="en-mrow"><span class="en-mnum">' + (36 + i) + '</span>'
                    + '<p class="en-mtext">' + esc(s.q) + '</p>'
                    + '<select class="en-mpick" data-act="match-pick" data-i="' + i + '"' + (done ? ' disabled' : '') + '>' + opts + '</select></div>'
                    + (done
                        ? '<p class="en-mres">' + (mine === s.a ? '✓ 对了' : '✗ 应为 ' + esc(s.a) + (mine ? '，你选了 ' + esc(mine) : '，没选')) + '</p>'
                            + '<p class="en-mwhy">' + esc(s.why) + '</p>'
                        : '')
                    + '</li>';
            }).join('')
            + '  </ol>'
            + (done
                ? '<div class="en-actions">'
                    + '<button type="button" class="en-btn en-btn-main" data-act="read-retry">再做一次</button>'
                    + '<button type="button" class="en-btn en-btn-ghost" data-act="read-back">返回文章列表</button>'
                    + '</div>'
                : '<div class="en-actions"><button type="button" class="en-btn en-btn-main" data-act="match-submit">交卷，看答案</button></div>')
            + '</div>'
            + readFoot();
    }

    function matchProgress(p) {
        var n = Object.keys(state.read.match).length;
        var cnt = $('.en-count');
        if (cnt) { cnt.textContent = p.title + ' · 长篇阅读 · 已选 ' + n + ' / ' + p.statements.length; }
        var bar = $('.en-bar i');
        if (bar) { bar.style.width = Math.round(n / p.statements.length * 100) + '%'; }
    }

    function renderDone(main, p) {
        var order = orderOf(p);
        var total = order.length;
        var ok = scoreOf(p);
        var spent = state.read.t0 ? secText(Date.now() - state.read.t0) : '';
        var wrongN = total - ok;
        main.innerHTML = ''
            + '<div class="en-bar"><i style="width:100%"></i></div>'
            + '<div class="en-done">'
            + '  <p class="en-kicker">阅读完成</p>'
            + '  <h2 class="en-done-num">' + ok + ' <small>/ ' + total + ' 题</small></h2>'
            + '  <p class="en-done-line">' + esc(p.title) + '</p>'
            + '  <p class="en-done-sub">' + esc(typeLabel(p)) + ' · 正确率 ' + Math.round(ok / total * 100) + '%'
            + (spent ? ' · 用时 ' + esc(spent) : '') + ' · 成绩已记进账号</p>'
            + '  <div class="en-done-btns">'
            + (wrongN > 0 ? '<button type="button" class="en-btn en-btn-main" data-act="read-wrong">只做错题（' + wrongN + '）</button>' : '')
            + '    <button type="button" class="en-btn ' + (wrongN > 0 ? 'en-btn-ghost' : 'en-btn-main') + '" data-act="read-retry">再做一次</button>'
            + '    <button type="button" class="en-btn en-btn-ghost" data-act="read-back">返回文章列表</button>'
            + '  </div>'
            + '</div>';
    }

    function openArticle(id) {
        state.read = blankRead();
        state.read.id = id;
        state.read.t0 = Date.now();
        hideLook();
        renderStage();
        try { window.scrollTo(0, 0); } catch (err) { /* 忽略 */ }
    }

    function finishReading() {
        var p = currentArticle();
        if (!p) { return; }
        var ok = scoreOf(p);
        var rec = state.data.reading[p.id] || { attempts: 0, best: -1, last: '' };
        rec.attempts = (rec.attempts || 0) + 1;
        /* 只做错题那一轮的分母跟整篇不一样，不拿它刷新最好成绩 */
        if (!state.read.wrongOnly) {
            rec.best = Math.max(rec.best == null ? -1 : rec.best, ok);
        }
        rec.last = today();
        rec.ms = state.read.t0 ? (Date.now() - state.read.t0) : (rec.ms || 0);
        state.data.reading[p.id] = rec;
        saveData(true);
        renderNums();
    }

    function retryWrong() {
        var p = currentArticle();
        if (!p || isMatch(p)) { return; }
        var order = orderOf(p);
        var wrong = order.filter(function (qi) {
            return state.read.answers[qi] !== p.questions[qi].a;
        });
        if (!wrong.length) { toast('这一篇没有错题'); return; }
        state.read.order = wrong;
        state.read.idx = 0;
        state.read.picked = -1;
        state.read.wrongOnly = true;
        state.read.done = false;
        state.read.t0 = Date.now();
        wrong.forEach(function (qi) { delete state.read.answers[qi]; });
        renderStage();
    }

    function addReadingWords() {
        var p = currentArticle();
        if (!p || !p.gloss) { return; }
        var n = 0;
        p.gloss.forEach(function (g) {
            var k = lookupKey(g[0]);
            if (k && (!state.data.cards[k] || !state.data.cards[k].n)) {
                var c = cardOf(k);
                c.due = today();
                n += 1;
            }
        });
        saveData(true);
        renderNums();
        toast(n ? '已把 ' + n + ' 个生词排进今日学习' : '这些词都在词表里了');
    }

    /* ---------- 查词浮层 ---------- */

    function ensurePop() {
        var pop = el('en-pop');
        if (!pop) {
            pop = document.createElement('div');
            pop.id = 'en-pop';
            pop.className = 'en-pop';
            pop.hidden = true;
            document.body.appendChild(pop);
            pop.addEventListener('click', function (e) {
                var t = e.target;
                var b = t && t.closest ? t.closest('[data-act]') : null;
                if (!b) { return; }
                var act = b.getAttribute('data-act');
                if (act === 'look-close') { hideLook(); return; }
                if (act === 'look-add') {
                    var k = b.getAttribute('data-k');
                    if (k && BYKEY[k]) {
                        var c = cardOf(k);
                        c.due = today();
                        saveData(true);
                        renderNums();
                        toast('「' + BYKEY[k].w + '」已排进今日学习');
                    }
                    hideLook();
                    return;
                }
                if (act === 'look-say') {
                    say(BYKEY[b.getAttribute('data-k')].w, true);
                }
            });
        }
        return pop;
    }

    function hideLook() {
        var pop = el('en-pop');
        if (pop) { pop.hidden = true; }
    }

    function showLook(k, x, y) {
        var w = BYKEY[k];
        if (!w) { return; }
        var pop = ensurePop();
        var c = state.data.cards[k];
        pop.innerHTML = ''
            + '<div class="en-pop-top"><b>' + esc(w.w) + '</b>'
            + (w.ph ? '<span class="en-pop-ph">/' + esc(w.ph) + '/</span>' : '')
            + '<button type="button" class="en-pop-x" data-act="look-close" aria-label="关闭">×</button></div>'
            + '<p class="en-pop-tr">' + esc(w.tr) + '</p>'
            + (w.ex ? '<p class="en-pop-ex">' + esc(w.ex) + '</p>' : '')
            + '<div class="en-pop-foot">'
            + '<span class="en-pop-st">' + esc(statusOf(k)[1]) + '</span>'
            + (canSpeak() ? '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="look-say" data-k="' + esc(k) + '">朗读</button>' : '')
            + '<button type="button" class="en-btn en-btn-ghost en-btn-mini" data-act="look-add" data-k="' + esc(k) + '">加入背词</button>'
            + '</div>';
        pop.hidden = false;
        var vw = window.innerWidth || 360;
        var vh = window.innerHeight || 640;
        var rect = pop.getBoundingClientRect();
        var pw = rect.width || 280;
        var ph = rect.height || 120;
        var left = Math.min(Math.max(10, x - pw / 2), Math.max(10, vw - pw - 10));
        var top = y + 14;
        if (top + ph > vh - 10) { top = Math.max(10, y - ph - 14); }
        pop.style.left = Math.round(left) + 'px';
        pop.style.top = Math.round(top) + 'px';
    }

    /* ---------- 帮助 ---------- */

    function toggleHelp(force) {
        var show = force == null ? !state.help : !!force;
        state.help = show;
        var box = el('en-help');
        if (!show) {
            if (box) { box.hidden = true; }
            return;
        }
        if (!box) {
            box = document.createElement('div');
            box.id = 'en-help';
            box.className = 'en-sheet';
            document.body.appendChild(box);
            box.addEventListener('click', function (e) {
                var t = e.target;
                var b = t && t.closest ? t.closest('[data-act]') : null;
                if (b && b.getAttribute('data-act') === 'help-close') { toggleHelp(false); }
                else if (t === box) { toggleHelp(false); }
            });
        }
        box.innerHTML = ''
            + '<div class="en-sheet-in">'
            + '  <p class="en-kicker">KEYBOARD</p>'
            + '  <h3 class="en-sheet-title">快捷键</h3>'
            + '  <dl class="en-keys">'
            + '    <dt>空格 / 回车</dt><dd>翻面；翻过来后按空格算「认识」</dd>'
            + '    <dt>1 / 2 / 3 / 4</dt><dd>不认识 / 模糊 / 认识 / 太简单；四选一是选 A–D</dd>'
            + '    <dt>5</dt><dd>当前词标记为「已掌握」，以后不再出现（词表里可撤销）</dd>'
            + '    <dt>s</dt><dd>朗读当前单词</dd>'
            + '    <dt>回车</dt><dd>拼写、听写里提交；四选一看完答案进下一题</dd>'
            + '    <dt>Esc</dt><dd>关浮层、退出当前文章</dd>'
            + '    <dt>?</dt><dd>打开 / 关闭这张说明</dd>'
            + '  </dl>'
            + '  <p class="en-sheet-note">记忆间隔按「难度因子 × 当前间隔」推进，答错退回 1 天；'
            + '间隔满 21 天算掌握。今日学习学完一组后，会用这组单词做四选一，做完才算今日完成，'
            + '还可以点「再学一组」继续加量。阅读正文里带金线的词点一下能查义。</p>'
            + '  <div class="en-actions"><button type="button" class="en-btn en-btn-main" data-act="help-close">知道了</button></div>'
            + '</div>';
        box.hidden = false;
    }

    /* ---------- 清空 ---------- */

    function resetData() {
        if (!state.user) { return; }
        if (!window.confirm('清空「' + state.user + '」的全部练习记录？\n这个操作不可撤销。')) { return; }
        state.data = blankData();
        state.data.created = today();
        saveData(true);
        state.queue = buildQueue('study');
        state.idx = 0;
        state.studyKeys = [];
        state.spell = null;
        state.listen = null;
        state.quiz = null;
        state.read = blankRead();
        render();
    }

    /* ---------- 事件（document 级委托，绑一次） ---------- */

    function switchMode(m) {
        state.mode = m;
        state.help = false;
        toggleHelp(false);
        hideLook();
        if (m === 'study' || m === 'review' || m === 'mistakes') {
            state.queue = m === 'mistakes' ? mistakesList() : buildQueue(m);
            state.idx = 0;
            state.flipped = false;
            state.studyKeys = [];
            state.sess = { n: 0, ok: 0, bad: 0 };
        } else if (m === 'spell') {
            state.spell = null;
            startSpell();
        } else if (m === 'listen') {
            state.listen = null;
            startListen();
        } else if (m === 'quiz') {
            startQuiz();
        } else if (m === 'reading') {
            state.read = blankRead();
        }
        renderSide();
        renderStage();
    }

    function bindOnce() {
        if (window.__zbxEnglishBound) { return; }
        window.__zbxEnglishBound = 1;

        /* 离开页面 / 切到后台前把防抖窗口里的最后一次作答立刻写盘 */
        window.addEventListener('pagehide', flushSave);
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') { flushSave(); }
        });

        document.addEventListener('click', function (e) {
            var t = e.target;
            if (!t || !t.closest) { return; }
            if (!el('en-app')) { return; }

            /* 正文里的词：查义浮层 */
            var wd = t.closest('.en-w');
            if (wd && wd.getAttribute('data-k')) {
                e.preventDefault();
                var r = wd.getBoundingClientRect();
                showLook(wd.getAttribute('data-k'), r.left + r.width / 2, r.bottom);
                return;
            }
            if (!t.closest('#en-pop') && !t.closest('.en-w')) { hideLook(); }

            var btn = t.closest('[data-act]');
            if (!btn) { return; }
            if (btn.tagName === 'SELECT' || btn.tagName === 'INPUT') { return; }
            var act = btn.getAttribute('data-act');

            if (act === 'logout') { logout(); return; }
            if (act === 'mode') { switchMode(btn.getAttribute('data-mode')); return; }
            if (act === 'flip') {
                if (!state.queue.length) { return; }
                state.flipped = !state.flipped;
                if (state.flipped) {
                    var it = state.queue[state.idx];
                    var w = it && BYKEY[it.key || it];
                    if (w && dirOf(w.k) === 'en2cn') { say(w.w); }
                }
                renderStage();
                return;
            }
            if (act === 'grade') { grade(btn.getAttribute('data-g')); return; }
            if (act === 'own') { ownWord(btn.getAttribute('data-k')); return; }
            if (act === 'say') { say(BYKEY[btn.getAttribute('data-k')].w, true); return; }
            if (act === 'quiz-pick') { quizPick(parseInt(btn.getAttribute('data-i'), 10)); return; }
            if (act === 'quiz-next') { quizNext(); return; }
            if (act === 'quiz-again') { quizAgain(); return; }
            if (act === 'more-group') { moreGroup(); return; }
            if (act === 'spell-check') { spellCheck(); return; }
            if (act === 'spell-next') { spellNext(); return; }
            if (act === 'spell-reveal') { spellReveal(); return; }
            if (act === 'spell-again') { startSpell(); return; }
            if (act === 'listen-play') {
                var lk = state.listen && state.listen.keys[state.listen.i];
                if (lk) { say(BYKEY[lk].w, true); }
                return;
            }
            if (act === 'listen-check') { listenCheck(); return; }
            if (act === 'listen-next') { listenNext(); return; }
            if (act === 'listen-reveal') {
                var l2 = state.listen;
                if (!l2 || l2.shown) { return; }
                var lw = BYKEY[l2.keys[l2.i]];
                l2.shown = true;
                l2.bad += 1;
                state.note = '答案是 ' + lw.w;
                applyGrade(lw.k, 'bad');
                saveData();
                renderStage();
                renderNums();
                return;
            }
            if (act === 'listen-again') { startListen(); return; }
            if (act === 'filter') {
                state.listFilter = btn.getAttribute('data-f') || 'all';
                state.listShown = LIST_STEP;
                state.listOpen = '';
                renderStage();
                return;
            }
            if (act === 'term-filter') {
                state.termTag = btn.getAttribute('data-tag') || 'all';
                renderStage();
                return;
            }
            if (act === 'list-more') {
                state.listShown += LIST_STEP;
                renderStage();
                return;
            }
            if (act === 'list-open') {
                var k2 = btn.getAttribute('data-k');
                state.listOpen = state.listOpen === k2 ? '' : k2;
                refreshListBody();
                return;
            }
            if (act === 'card-do') {
                cardDo(btn.getAttribute('data-do'), btn.getAttribute('data-k'));
                return;
            }
            if (act === 'read-open') { openArticle(btn.getAttribute('data-id')); return; }
            if (act === 'read-pick') {
                var art0 = currentArticle();
                if (!art0 || state.read.picked >= 0) { return; }
                var pick = parseInt(btn.getAttribute('data-i'), 10);
                var qi = orderOf(art0)[state.read.idx];
                state.read.picked = pick;
                state.read.answers[qi] = pick;
                renderStage();
                return;
            }
            if (act === 'read-next') {
                var art = currentArticle();
                if (!art) { return; }
                if (state.read.idx + 1 >= orderOf(art).length) { finishReading(); }
                state.read.idx += 1;
                state.read.picked = -1;
                renderStage();
                return;
            }
            if (act === 'match-submit') {
                var mp = currentArticle();
                if (!mp || !isMatch(mp) || state.read.done) { return; }
                var left = mp.statements.length - Object.keys(state.read.match).length;
                if (left > 0 && !window.confirm('还有 ' + left + ' 句没选段落，直接交卷吗？')) { return; }
                state.read.done = true;
                finishReading();
                renderStage();
                try { window.scrollTo(0, 0); } catch (err) { /* 忽略 */ }
                return;
            }
            if (act === 'read-wrong') { retryWrong(); return; }
            if (act === 'read-retry') { openArticle(state.read.id); return; }
            if (act === 'read-back') { state.read = blankRead(); renderStage(); return; }
            if (act === 'read-words') { addReadingWords(); return; }
            if (act === 'look-close') { hideLook(); return; }
            if (act === 'help' || act === 'help-close') { toggleHelp(act === 'help' ? true : false); return; }
            if (act === 'login' || act === 'signup') {
                var acc0 = window.ZBX_ACCOUNT;
                if (acc0 && acc0.openPanel) { acc0.openPanel(act); }
                return;
            }
            if (act === 'reset') { resetData(); return; }
        });

        document.addEventListener('change', function (e) {
            var t = e.target;
            if (!t || !el('en-app')) { return; }
            if (t.getAttribute && t.getAttribute('data-act') === 'match-pick') {
                var mi = parseInt(t.getAttribute('data-i'), 10);
                if (t.value) { state.read.match[mi] = t.value; } else { delete state.read.match[mi]; }
                var art0 = currentArticle();
                if (art0) { matchProgress(art0); }
                return;
            }
            var key = t.getAttribute && t.getAttribute('data-key');
            if (!key) { return; }
            if (key === 'speech') {
                state.data.speech = t.checked ? 1 : 0;
            } else if (key === 'focusOnly') {
                state.data.focusOnly = t.checked ? 1 : 0;
                state.queue = buildQueue(state.mode === 'review' ? 'review' : 'study');
                state.idx = 0;
                state.flipped = false;
            } else if (key === 'goal') {
                state.data.goal = parseInt(t.value, 10) || 20;
            } else if (key === 'rate') {
                state.data.rate = parseFloat(t.value) || 0.95;
            } else if (key === 'book' || key === 'dir') {
                state.data[key] = t.value;
                state.quiz = null;
                state.spell = null;
                state.listen = null;
                state.queue = buildQueue(state.mode === 'review' ? 'review' : 'study');
                state.idx = 0;
                state.flipped = false;
            }
            saveData(true);
            renderSide();
            renderStage();
        });

        document.addEventListener('input', function (e) {
            var t = e.target;
            if (!t || !el('en-app')) { return; }
            if (t.id === 'en-q') {
                if (t.value === state.listQuery) { return; }
                state.listQuery = t.value;
                state.listShown = LIST_STEP;
                state.listOpen = '';
                refreshListBody();
            } else if (t.id === 'en-term-q') {
                if (t.value === state.termQuery) { return; }
                state.termQuery = t.value;
                refreshTermsBody();
            }
        });

        document.addEventListener('keydown', function (e) {
            if (!el('en-app')) { return; }
            var tag = (e.target && e.target.tagName) || '';
            var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

            if (e.key === 'Escape') {
                if (state.help) { toggleHelp(false); return; }
                var pop0 = el('en-pop');
                if (pop0 && !pop0.hidden) { hideLook(); return; }
                if (state.mode === 'reading' && state.read.id) { state.read = blankRead(); renderStage(); }
                return;
            }
            if (!state.user) { return; }
            if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
                if (typing) { return; }
                e.preventDefault();
                toggleHelp();
                return;
            }

            if (state.mode === 'reading') {
                var cur = currentArticle();
                if (typing) { return; }
                if (isMatch(cur)) { return; }
                if (e.key === 'Enter' && state.read.picked >= 0) {
                    e.preventDefault();
                    if (cur) {
                        if (state.read.idx + 1 >= orderOf(cur).length) { finishReading(); }
                        state.read.idx += 1;
                        state.read.picked = -1;
                        renderStage();
                    }
                } else if (/^[1-4]$/.test(e.key) && state.read.picked < 0 && cur) {
                    e.preventDefault();
                    var qi = orderOf(cur)[state.read.idx];
                    state.read.picked = parseInt(e.key, 10) - 1;
                    state.read.answers[qi] = state.read.picked;
                    renderStage();
                }
                return;
            }

            if (state.mode === 'quiz') {
                var q = state.quiz;
                if (!q) { return; }
                if (typing) { return; }
                if (/^[1-4]$/.test(e.key)) {
                    e.preventDefault();
                    if (q.picked < 0) { quizPick(parseInt(e.key, 10) - 1); }
                    return;
                }
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (q.picked >= 0) { quizNext(); }
                    return;
                }
                return;
            }

            if (state.mode === 'spell' || state.mode === 'listen') {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (state.mode === 'spell') {
                        if (state.spell && state.spell.shown) { spellNext(); } else { spellCheck(); }
                    } else if (state.listen && state.listen.shown) { listenNext(); } else { listenCheck(); }
                }
                return;
            }

            if (typing) { return; }
            if (state.mode !== 'study' && state.mode !== 'review' && state.mode !== 'mistakes') { return; }
            if (e.key === '5') {
                var ownItem = state.queue[state.idx];
                if (ownItem) { ownWord(ownItem.key || ownItem); }
                return;
            }
            if (e.key === 's' || e.key === 'S') {
                var it = state.queue[state.idx];
                if (it) {
                    var w = BYKEY[it.key || it];
                    if (w) { say(w.w, true); }
                }
                return;
            }
            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!state.queue.length) { return; }
                if (!state.flipped) {
                    state.flipped = true;
                    renderStage();
                } else {
                    grade('good');
                }
                return;
            }
            if (!state.flipped) { return; }
            if (e.key === '1') { grade('bad'); }
            if (e.key === '2') { grade('hard'); }
            if (e.key === '3') { grade('good'); }
            if (e.key === '4') { grade('easy'); }
        });
    }
    /* ---------- 启动 ---------- */

    function enterAfterCloud(name) {
        var gp = progMod();
        if (gp && typeof gp.loadCloud === 'function') {
            gp.loadCloud().then(function () { enter(name); });
            return;
        }
        enter(name);
    }

    function showGate() {
        state.user = null;
        state.data = null;
        state.queue = [];
        state.studyKeys = [];
        state.spell = null;
        state.listen = null;
        state.quiz = null;
        state.note = '';
        hideLook();
        toggleHelp(false);
        render();
    }

    function boot() {
        if (!el('en-app')) { return; }
        buildWords();
        bindOnce();
        hideLook();
        var acc = window.ZBX_ACCOUNT;
        var name = acc && acc.user ? acc.user() : '';
        if (name && validName(name)) {
            if (name === state.user && state.data) { render(); return; }
            enterAfterCloud(name);
            return;
        }
        if (window.ZBX_ACCOUNT_READY) {
            window.ZBX_ACCOUNT_READY.then(function (info) {
                if (!el('en-app')) { return; }
                /* info.user 是字符串，不是函数 */
                var n = (info && info.user) ||
                    (window.ZBX_ACCOUNT && window.ZBX_ACCOUNT.user ? window.ZBX_ACCOUNT.user() : '');
                if (n && validName(n)) { enterAfterCloud(n); } else { showGate(); }
            });
            return;
        }
        /* account.js 由 layout.js 异步注入，可能还没到；先挂登录入口，同时盯一会儿账号状态 */
        showGate();
        watchAccount(0);
    }

    function watchAccount(tries) {
        if (!el('en-app')) { return; }
        var acc = window.ZBX_ACCOUNT;
        var n = acc && acc.user ? acc.user() : '';
        if (n && validName(n)) {
            if (n !== state.user) { enterAfterCloud(n); }
            return;
        }
        if (tries > 25) { return; }   /* 5 秒还没登录，就一直停在登录入口 */
        window.setTimeout(function () { watchAccount(tries + 1); }, 200);
    }

    window.ZBX_EN = { boot: boot };
    boot();
    document.addEventListener('zbx:navigate', function () {
        if (el('en-app')) { boot(); }
    });
    /* 账号在右上角或管理页切换时，这边跟着切换 */
    document.addEventListener('zbx:account', function (e) {
        if (!el('en-app')) { return; }
        var name = e && e.detail ? e.detail.user : '';
        if (name && validName(name)) {
            if (name !== state.user) { enterAfterCloud(name); }
        } else if (state.user) {
            saveData(true);
            showGate();
        }
    });
})();
