/* RIF 世界等级分榜：搜索、筛选与重排。
   数据在 assets/rif-ranking.js（tools/build_rif.py 生成），页面本身已经把
   「世界前 100」写进了 HTML，脚本只负责换一批人看。 */
(function () {
    'use strict';

    var bound = null;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function rowHtml(p) {
        var name = '<a href="https://www.renju.net/people/' + esc(p[1]) +
            '/" target="_blank" rel="noopener">' + esc(p[2]) + '</a>';
        if (p[3]) { name += '<span class="rr-native">' + esc(p[3]) + '</span>'; }
        if (p[10]) { name += '<a class="rr-site" href="' + esc(p[10]) + '">站内主页</a>'; }
        return '<tr><td class="rr-rank">' + p[0] + '</td>' +
            '<td class="rr-name">' + name + '</td>' +
            '<td class="rr-pt">' + Number(p[4]).toFixed(2) + '</td>' +
            '<td class="rr-num rr-hide-sm">' + (p[5] ? '±' + Math.round(p[5]) : '—') + '</td>' +
            '<td class="rr-num rr-hide-sm">' + (p[6] || 0) + '</td>' +
            '<td class="rr-num">' + esc(p[8] || p[7]) + '</td>' +
            '<td class="rr-num rr-hide-sm">' + (esc(p[9]) || '—') + '</td></tr>';
    }

    function boot() {
        var body = document.getElementById('rif-body');
        if (!body || !window.ZBX_RIF || bound === body) { return; }
        bound = body;

        var all = window.ZBX_RIF.players || [];
        var q = document.getElementById('rif-q');
        var tabs = document.getElementById('rif-tabs');
        var sel = document.getElementById('rif-country');
        var cnt = document.getElementById('rif-count');
        var view = 'top';
        var country = '';

        /* 地区下拉：按人数从多到少 */
        var seen = {};
        all.forEach(function (p) {
            var k = p[7];
            if (!seen[k]) { seen[k] = { n: 0, zh: p[8] || k }; }
            seen[k].n += 1;
        });
        Object.keys(seen).sort(function (a, b) { return seen[b].n - seen[a].n; })
            .forEach(function (k) {
                var o = document.createElement('option');
                o.value = k;
                o.textContent = seen[k].zh + '（' + seen[k].n + '）';
                sel.appendChild(o);
            });

        function render() {
            var kw = (q.value || '').trim().toLowerCase();
            var list = all.filter(function (p) {
                /* 输了关键词就按全榜找，别把人困在前 100 名里 */
                if (view === 'top' && !kw && p[0] > 100) { return false; }
                if (view === 'china' && p[7] !== 'China') { return false; }
                if (view === 'site' && !p[10]) { return false; }
                if (country && p[7] !== country) { return false; }
                if (!kw) { return true; }
                return p[2].toLowerCase().indexOf(kw) >= 0 ||
                    (p[3] && p[3].toLowerCase().indexOf(kw) >= 0) ||
                    p[1].indexOf(kw) >= 0;
            });
            if (view === 'china' || view === 'site') {
                list.sort(function (a, b) { return a[0] - b[0]; });
            }
            body.innerHTML = list.map(rowHtml).join('');
            cnt.textContent = list.length
                ? '显示 ' + list.length + ' 人'
                : '没有符合条件的棋手';
        }

        q.addEventListener('input', render);
        sel.addEventListener('change', function () {
            country = sel.value;
            render();
        });
        tabs.addEventListener('click', function (e) {
            var b = e.target.closest ? e.target.closest('button[data-view]') : null;
            if (!b) { return; }
            view = b.getAttribute('data-view');
            Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (x) {
                x.classList.toggle('is-on', x === b);
            });
            render();
        });

        /* 进来先按当前控件渲染一次，保证与预渲染的默认视图一致 */
        render();
    }

    window.ZBX_RIF_PAGE = { boot: boot };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());
