/* 棋手对比：两位棋手的基本信息、等级分走势叠加与历次交手。
   数据在 assets/compare-data.js（tools/build_compare.py 生成），
   走势读 assets/rating-history.js。地址栏记下当前这一对，方便直接分享。 */
(function () {
    'use strict';

    var bound = null;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function seriesOf(name) {
        var H = window.ZBX_RATING_HISTORY;
        if (!H || !H.players) { return null; }
        for (var i = 0; i < H.players.length; i++) {
            if (H.players[i][0] === name) { return H.players[i][1]; }
        }
        return null;
    }

    function boot() {
        var cardA = document.getElementById('cmp-card-a');
        if (!cardA || !window.ZBX_COMPARE || bound === cardA) { return; }
        bound = cardA;

        var D = window.ZBX_COMPARE;
        var P = D.players || {};
        var names = Object.keys(P).sort(function (x, y) {
            var rx = P[x].r, ry = P[y].r;
            if (rx == null && ry == null) { return x < y ? -1 : 1; }
            if (rx == null) { return 1; }
            if (ry == null) { return -1; }
            return ry - rx;
        });

        var inA = document.getElementById('cmp-a');
        var inB = document.getElementById('cmp-b');
        var list = document.getElementById('cmp-names');
        var swap = document.getElementById('cmp-swap');
        var svg = document.getElementById('cmp-svg');
        var tally = document.getElementById('cmp-tally');
        var tbody = document.querySelector('#cmp-games tbody');
        var empty = document.getElementById('cmp-empty');
        var table = document.getElementById('cmp-games');
        var asOf = document.getElementById('cmp-asof');

        var H = window.ZBX_RATING_HISTORY;
        if (H && H.asOf) { asOf.textContent = H.asOf; }

        names.forEach(function (n) {
            var o = document.createElement('option');
            o.value = n;
            list.appendChild(o);
        });

        function resolve(v) {
            var q = (v || '').trim();
            if (!q) { return ''; }
            if (P[q]) { return q; }
            var ql = q.toLowerCase().replace(/\s+/g, '');
            if (!/^[a-z0-9]+$/.test(ql)) { return ''; }
            for (var i = 0; i < names.length; i++) {
                var p = P[names[i]];
                if (p.y && (p.y === ql || p.j === ql)) { return names[i]; }
            }
            for (i = 0; i < names.length; i++) {
                var p2 = P[names[i]];
                if (p2.y && p2.y.indexOf(ql) === 0) { return names[i]; }
            }
            return '';
        }

        function stat(k, v) {
            return '<span class="ps"><span class="ps-k">' + esc(k) +
                '</span><span class="ps-v">' + esc(v) + '</span></span>';
        }

        function card(el, name, cls) {
            var p = P[name];
            if (!p) {
                el.innerHTML = '<p class="cmp-empty">还没选人：在上面输入姓名或拼音。</p>';
                return;
            }
            var sub = [p.g, p.u].filter(Boolean).join(' · ') || '—';
            var cells = [
                stat('等级分', p.r == null ? '—' : Number(p.r).toFixed(2)),
                stat('榜上名次', p.k ? '第 ' + p.k + ' 位' : '未入榜')
            ];
            if (p.rif) {
                cells.push(stat('RIF 等级分', Number(p.rif[0]).toFixed(2)));
                cells.push(stat('RIF 世界排名', p.rif[1] ? '第 ' + p.rif[1] + ' 位' : '—'));
            }
            el.innerHTML = '<h2><a href="p/' + encodeURIComponent(name) + '.html">' +
                esc(name) + '</a></h2><p class="cmp-sub">' + esc(sub) +
                '</p><div class="player-stats">' + cells.join('') + '</div>';
        }

        function chart(a, b) {
            var snaps = (H && H.snaps) || [];
            var sa = seriesOf(a), sb = seriesOf(b);
            if (!snaps.length || (!sa && !sb)) {
                svg.innerHTML = '<text x="320" y="100" text-anchor="middle" ' +
                    'class="pc-axis">没有可画的走势</text>';
                return;
            }
            var W = 640, Hh = 200, padL = 46, padR = 14, padT = 14, padB = 28;
            var pw = W - padL - padR, ph = Hh - padT - padB;
            var vals = [];
            [sa, sb].forEach(function (s) {
                if (!s) { return; }
                s.forEach(function (v) { if (v != null) { vals.push(v); } });
            });
            if (!vals.length) {
                svg.innerHTML = '<text x="320" y="100" text-anchor="middle" ' +
                    'class="pc-axis">没有可画的走势</text>';
                return;
            }
            var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
            if (hi - lo < 40) { hi += 20; lo -= 20; }
            var span = Math.max(1, snaps.length - 1);
            function X(i) { return padL + (i / span) * pw; }
            function Y(v) { return padT + ph - ((v - lo) / (hi - lo)) * ph; }

            var out = '';
            [hi, (hi + lo) / 2, lo].forEach(function (val) {
                var y = Y(val);
                out += '<line class="pc-grid" x1="' + padL + '" y1="' + y.toFixed(1) +
                    '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '"></line>' +
                    '<text class="pc-axis" x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) +
                    '" text-anchor="end">' + Math.round(val) + '</text>';
            });
            out += '<text class="pc-axis" x="' + padL + '" y="' + (Hh - 8) + '">' +
                esc(snaps[0].d.slice(0, 7)) + '</text>' +
                '<text class="pc-axis" x="' + (W - padR) + '" y="' + (Hh - 8) +
                '" text-anchor="end">' + esc(snaps[snaps.length - 1].d.slice(0, 7)) +
                '</text>';

            function line(s, cls) {
                if (!s) { return ''; }
                var d = '', last = null;
                s.forEach(function (v, i) {
                    if (v == null) { return; }
                    d += (d ? ' L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
                    last = [X(i), Y(v)];
                });
                if (!d) { return ''; }
                return '<path class="' + cls + '" d="' + d + '"></path>' +
                    (last ? '<circle class="' + cls.replace('line', 'dot') +
                        '" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) +
                        '" r="3.4"></circle>' : '');
            }
            out += line(sb, 'cmp-line-b') + line(sa, 'cmp-line-a');
            svg.innerHTML = out;
        }

        function games(a, b) {
            var rows = (D.games || []).filter(function (g) {
                return (g[0] === a && g[1] === b) || (g[0] === b && g[1] === a);
            });
            if (!rows.length) {
                table.hidden = true;
                empty.hidden = false;
                tally.innerHTML = '';
                return;
            }
            table.hidden = false;
            empty.hidden = true;
            var wa = 0, wb = 0, dr = 0, html = '';
            rows.forEach(function (g) {
                var first = g[0], second = g[1], w = g[2];
                var mine = (first === a) ? w : (w === '1' ? '0' : (w === '0' ? '1' : '0.5'));
                var res, cls;
                if (mine === '1') { res = '胜'; cls = 'res-win'; wa++; }
                else if (mine === '0') { res = '负'; cls = 'res-loss'; wb++; }
                else { res = '和'; cls = 'res-draw'; dr++; }
                html += '<tr><td>' + esc(g[3]) + '</td>' +
                    '<td class="c-name"><a href="t' + g[4] + '.html">' +
                    esc((D.events || {})[g[4]] || '') + '</a></td>' +
                    '<td class="c-tb">R' + esc(g[5] == null ? '—' : g[5]) + '</td>' +
                    '<td class="c-opp">' + esc(first) + '</td>' +
                    '<td class="c-opp">' + esc(second) + '</td>' +
                    '<td class="c-rank ' + cls + '">' + res + '</td></tr>';
            });
            tbody.innerHTML = html;
            tally.innerHTML = '<span>共 <b>' + rows.length + '</b> 局</span>' +
                '<span>' + esc(a) + ' <b>' + wa + '</b> 胜</span>' +
                '<span>' + esc(b) + ' <b>' + wb + '</b> 胜</span>' +
                '<span>和 <b>' + dr + '</b> 局</span>';
        }

        function render() {
            var a = resolve(inA.value), b = resolve(inB.value);
            card(cardA, a, 'a');
            card(document.getElementById('cmp-card-b'), b, 'b');
            chart(a, b);
            games(a, b);
            if (a && b) {
                var h = '#a=' + encodeURIComponent(a) + '&b=' + encodeURIComponent(b);
                if (location.hash !== h) {
                    history.replaceState(null, '', h);
                }
            }
        }

        function fromHash() {
            var m = /a=([^&]+)/.exec(location.hash || '');
            var n = /b=([^&]+)/.exec(location.hash || '');
            if (m) { inA.value = decodeURIComponent(m[1]); }
            if (n) { inB.value = decodeURIComponent(n[1]); }
            if (!inA.value && names.length) { inA.value = names[0]; }
            if (!inB.value && names.length > 1) { inB.value = names[1]; }
        }

        inA.addEventListener('input', render);
        inB.addEventListener('input', render);
        swap.addEventListener('click', function () {
            var t = inA.value;
            inA.value = inB.value;
            inB.value = t;
            render();
        });

        fromHash();
        render();
    }

    window.ZBX_COMPARE_PAGE = { boot: boot };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());
