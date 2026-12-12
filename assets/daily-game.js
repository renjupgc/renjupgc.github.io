/*
 * 连珠杂箱 - 首页「今日一局」
 * ------------------------------------------------------------
 * 每天按日期固定挑一局有棋谱的对局摆出来：棋盘 + 逐手复盘 + 自动播放。
 * 数据是 assets/daily-games.js（tools/build_daily_games.py 从 renju.db 导出），
 * 棋盘复用 assets/board.js，两个脚本都等这一块滚进视口才加载，
 * 首页首屏不多背任何字节。
 *
 * 无刷新换页会重跑本页脚本，所以这里按节点记账：挂过的节点不再重挂。
 */
(function () {
    'use strict';

    var host = document.getElementById('daily-game');
    if (!host || host.getAttribute('data-ready') === '1') {
        return;
    }

    var base = (document.body && document.body.getAttribute('data-base')) || '';

    function asset(p) {
        var url = base + p;
        return window.ZBX_ASSET ? window.ZBX_ASSET(url) : url;
    }

    function loadScript(src) {
        return new Promise(function (resolve, reject) {
            var key = '__zbxDaily_' + src;
            if (window[key]) { resolve(); return; }
            window[key] = 1;
            var s = document.createElement('script');
            s.src = asset(src);
            s.onload = function () { resolve(); };
            s.onerror = function () { reject(new Error('load ' + src)); };
            document.head.appendChild(s);
        });
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* 当天是这一年的第几天，用它取模，跨年也不会撞回同一局 */
    function dayIndex() {
        var now = new Date();
        var start = new Date(now.getFullYear(), 0, 1);
        return Math.floor((now - start) / 86400000) + now.getFullYear() * 400;
    }

    var timer = 0;

    function stopAuto(board) {
        if (timer) {
            window.clearInterval(timer);
            timer = 0;
        }
        if (board) { board.host.classList.remove('is-auto'); }
        var btn = host.querySelector('.dg-auto');
        if (btn) {
            btn.textContent = '自动播放';
            btn.setAttribute('aria-pressed', 'false');
        }
    }

    function render(games, offset) {
        var n = games.length;
        var idx = ((dayIndex() + offset) % n + n) % n;
        var g = games[idx];
        var boardEl = host.querySelector('.dg-board');
        var meta = host.querySelector('.dg-info') || host.querySelector('.dg-meta');

        if (meta) {
            var who = g.p1 + '（黑）  对  ' + g.p2 + '（白）';
            meta.innerHTML =
                '<p class="dg-title">' + esc(g.t) + '</p>' +
                '<p class="dg-line">' + esc(g.d) +
                (g.r ? ' · 第 ' + esc(g.r) + ' 轮' : '') + '</p>' +
                '<p class="dg-players">' + esc(who) + '</p>' +
                '<p class="dg-res">结果 <b>' + esc(g.res || '—') + '</b>' +
                ' · 共 ' + esc(g.n) + ' 手</p>';
        }

        if (boardEl && window.GomokuBoard) {
            var board = window.GomokuBoard.get(boardEl) ||
                window.GomokuBoard.mount(boardEl, {
                    moves: window.GomokuBoard.parse(g.m),
                    editable: false,
                    numbers: true,
                    coords: true
                });
            board.setMoves(window.GomokuBoard.parse(g.m));
            /* 先摆终局：一眼能看到整盘棋，想复盘再往回翻或点「自动播放」 */
            board.last();
            stopAuto(board);
        }
        host.setAttribute('data-idx', String(idx));
    }

    function boot() {
        var games = window.ZBX_DAILY_GAMES;
        if (!games || !games.length || !window.GomokuBoard) { return; }
        host.setAttribute('data-ready', '1');

        var offset = 0;
        render(games, offset);

        var auto = host.querySelector('.dg-auto');
        if (auto) {
            auto.addEventListener('click', function () {
                var boardEl = host.querySelector('.dg-board');
                var board = window.GomokuBoard && window.GomokuBoard.get(boardEl);
                if (!board) { return; }
                if (timer) { stopAuto(board); return; }
                if (board.cursor >= board.moves.length) { board.first(); }
                board.host.classList.add('is-auto');
                auto.textContent = '暂停播放';
                auto.setAttribute('aria-pressed', 'true');
                timer = window.setInterval(function () {
                    if (!document.documentElement.contains(board.host)) {
                        stopAuto(board);
                        return;
                    }
                    if (board.cursor >= board.moves.length) {
                        stopAuto(board);
                        return;
                    }
                    board.next();
                }, 1100);
            });
        }

        var again = host.querySelector('.dg-again');
        if (again) {
            again.addEventListener('click', function () {
                offset += 1;
                render(games, offset);
            });
        }
    }

    function start() {
        loadScript('assets/daily-games.js')
            .then(function () { return loadScript('assets/board.js'); })
            .then(boot)['catch'](function () {
                /* 加载不出来就不显示这一块，不留空壳 */
                host.hidden = true;
            });
    }

    /* 滚到附近再加载；不支持观察器就直接加载 */
    if (window.IntersectionObserver) {
        var io = new IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i++) {
                if (entries[i].isIntersecting) {
                    io.disconnect();
                    start();
                    return;
                }
            }
        }, { rootMargin: '320px 0px' });
        io.observe(host);
    } else {
        start();
    }
})();
