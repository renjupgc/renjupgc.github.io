/*
 * 连珠杂箱 · 杂豫云端数据
 * ------------------------------------------------------------
 * 静态页面由仓库生成、随站点一起发布，是日常浏览的唯一数据源。
 * 云端 zayu_docs 只作为后台预览/应急入口：只有地址带 ?cloud=1 时才启用，
 * 否则本脚本直接退出，绝不用云端快照覆盖静态页面。
 * （历史问题：云端长期没跟上仓库，页面打开几秒后被旧列表/旧简介/旧等级分覆盖。）
 *
 * 文档分类(kind)：competition / qipu / person / person_page / rating
 * 由 assets/layout.js 按需注入；也支持页面直接引用。
 */
(function () {
    'use strict';

    if (window.ZBX_ZAYU_CLOUD) { return; }

    /* 默认静态优先；?cloud=1 才让云端覆盖，供后台核对用 */
    if (!/(?:^|[?&])cloud=1(?:&|$)/.test(location.search)) {
        window.ZBX_ZAYU_CLOUD = { off: true };
        return;
    }

    var cache = {};
    /* 缓存只有 8 秒：管理员改完，访客刷新即可看到最新内容 */
    var TTL = 8 * 1000;

    function base() {
        return (document.body && document.body.getAttribute('data-base')) || '';
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /* 客户端：supabase-client.js 由 layout.js 先注入，这里等它即可 */
    function ensureCloud() {
        if (window.ZBX_SB_GET) { return window.ZBX_SB_GET(); }
        if (window.ZBX_SB_READY) { return window.ZBX_SB_READY; }
        if (!window.__zbxZayuCloudLoad) {
            window.__zbxZayuCloudLoad = 1;
            var s = document.createElement('script');
            s.src = base() + 'assets/supabase-client.js';
            s.async = true;
            document.head.appendChild(s);
        }
        return new Promise(function (resolve, reject) {
            var i = 0;
            (function poll() {
                if (window.ZBX_SB_READY) { resolve(window.ZBX_SB_READY); return; }
                if (i++ > 300) { reject(new Error('云服务加载超时')); return; }
                setTimeout(poll, 100);
            })();
        });
    }

    function wait(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }

    function sortDocs(rows) {
        return rows.slice().sort(function (a, b) {
            var oa = Number(a.ord || 0), ob = Number(b.ord || 0);
            return oa - ob || String(a.doc_id).localeCompare(String(b.doc_id));
        });
    }

    /* 网络抖动时重试一次；只有真的拿到数据才写缓存，
       拿不到就沿用上次的成功结果（没有就返回空，页面照旧用静态兜底）。 */
    function fetchDocs(kind, attempt) {
        return ensureCloud().then(function (sb) {
            /* 表是 zayu_docs，行形状与旧接口一致：{kind, doc_id, data, ord} */
            return sb.from('zayu_docs').select('kind,doc_id,data,ord').eq('kind', kind);
        }).then(function (res) {
            if (res && !res.error && Array.isArray(res.data)) { return sortDocs(res.data); }
            if (attempt < 1) { return wait(600).then(function () { return fetchDocs(kind, attempt + 1); }); }
            return null;
        }, function () {
            if (attempt < 1) { return wait(600).then(function () { return fetchDocs(kind, attempt + 1); }); }
            return null;
        });
    }

    function rpcDocs(kind) {
        if (cache[kind] && Date.now() - cache[kind].t < TTL) {
            return Promise.resolve(cache[kind].v);
        }
        return fetchDocs(kind, 0).then(function (docs) {
            if (!docs) { return cache[kind] ? cache[kind].v : []; }
            cache[kind] = { t: Date.now(), v: docs };
            return docs;
        });
    }

    function byId(docs, id) {
        for (var i = 0; i < docs.length; i++) {
            if (String(docs[i].doc_id) === String(id)) { return docs[i].data || {}; }
        }
        return null;
    }

    /* ---------- 赛事列表 ---------- */
    /* 日期字符串归一成 yyyymmdd 便于比较：
       "2026-11-14" / "2026.11.14" / "2026年11月14日" 都认，只到月份时按当月 0 日排 */
    function dateKey(v) {
        var m = String(v == null ? '' : v).match(/(\d{4})\D+(\d{1,2})(?:\D+(\d{1,2}))?/);
        if (!m) { return 0; }
        return (+m[1]) * 10000 + (+m[2]) * 100 + (+(m[3] || 0));
    }

    /* 赛事按日期倒序（最近一场在前），与静态列表一致；
       没有日期或认不出的放末尾，同日期仍按后台顺序 ord */
    function sortByDate(docs) {
        return docs.slice().sort(function (a, b) {
            var da = dateKey((a.data || {}).date);
            var db = dateKey((b.data || {}).date);
            if (da !== db) { return db - da; }
            var oa = Number(a.ord || 0), ob = Number(b.ord || 0);
            return oa - ob || String(a.doc_id).localeCompare(String(b.doc_id));
        });
    }

    function renderCompetitionList(docs) {
        var list = document.querySelector('.tournament-list');
        /* 云端有数据就以云端为准（增删都即时生效）；云端为空才保留静态列表。 */
        if (!list || !docs.length) { return; }
        list.innerHTML = sortByDate(docs).map(function (d) {
            var r = d.data || {};
            var id = d.doc_id;
            var url = r.url || ('zayu/' + id + '.html');
            var games = Array.isArray(r.rows) ? r.rows.length : r.games;
            var date = [r.date, (games != null ? games + ' 局' : '')].filter(Boolean).join(' · ');
            return '<li><a href="' + esc(url) + '">' + esc(r.title || id) + '</a>' +
                (date ? '<span class="date">' + esc(date) + '</span>' : '') + '</li>';
        }).join('');
    }

    /* ---------- 比赛详情（含台次成绩表） ---------- */
    function cellHtml(c) {
        c = c || {};
        var cls = ['rt'];
        if (c.first) { cls.push('first'); }
        if (c.qipu) { cls.push('has-qipu'); }
        if (c.bye) { cls.push('bye'); }
        var attrs = '';
        if (c.qipu) {
            attrs = ' data-qipu="' + esc(c.qipu) + '" tabindex="0" role="button" aria-expanded="false" title="点开看棋谱与复盘"';
        }
        var inner;
        if (c.bye) {
            inner = esc(c.opp || c.raw || '轮空');
        } else if (c.opp != null || c.res != null) {
            inner = '<span class="opp">' + esc(c.opp || '') + '</span><span class="res">' + esc(c.res || '') + '</span>';
        } else {
            inner = esc(c.raw || '');
        }
        return '<td class="' + cls.join(' ') + '"' + attrs + '>' + inner + '</td>';
    }

    function renderCompetitionDetail(docs) {
        var titleEl = document.querySelector('.article-title');
        var table = document.querySelector('table.crosstab');
        if (!titleEl || !table) { return; }
        var name = (location.pathname.split('/').pop() || '').replace(/\.html?$/i, '');
        var r = byId(docs, name);
        if (!r) { return; }

        if (r.title) { titleEl.textContent = r.title; document.title = r.title + ' - 杂豫 - 连珠杂箱'; }
        var metas = document.querySelectorAll('.article-meta span');
        if (r.date && metas.length) { metas[metas.length - 1].textContent = r.date; }

        if (r.band && Object.keys(r.band).length) {
            document.querySelectorAll('.band-hero .band-figure').forEach(function (f) {
                var k = (f.querySelector('.band-k') || {}).textContent || '';
                var v = r.band[k];
                if (v == null) { return; }
                var slot = f.querySelector('.band-v') || f.querySelector('.band-g');
                if (slot) { slot.textContent = v; }
            });
        }

        var info = document.querySelector('.event-info');
        if (info && Array.isArray(r.info) && r.info.length) {
            info.innerHTML = r.info.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('');
        }

        /* 赛事介绍：article-header 之后第一个普通 p（非 qp-hint） */
        if (r.intro) {
            var anchor = document.querySelector('.article-header');
            var p = anchor ? anchor.nextElementSibling : null;
            while (p && (p.classList && (p.classList.contains('band-hero') || p.classList.contains('event-info')))) {
                p = p.nextElementSibling;
            }
            if (p && p.tagName === 'P' && !(p.classList && p.classList.contains('qp-hint'))) {
                p.textContent = r.intro;
            }
        }
        if (r.qp_hint) {
            var qh = document.querySelector('.qp-hint');
            if (qh) { qh.textContent = r.qp_hint; }
        }

        var thead = table.querySelector('thead tr');
        if (thead && Array.isArray(r.rounds) && r.rounds.length) {
            thead.innerHTML = r.rounds.map(function (h, i) {
                var cls = i === 0 ? 'c-no' : i === 1 ? 'c-name' : i >= r.rounds.length - 5 && i < r.rounds.length - 1 ? 'c-tb' : (i === r.rounds.length - 1 ? 'c-rank' : 'c-round');
                if (h === '积分') { cls = 'c-pt'; }
                return '<th class="' + cls + '">' + esc(h) + '</th>';
            }).join('');
        }

        var tbody = table.querySelector('tbody');
        if (tbody && Array.isArray(r.rows) && r.rows.length) {
            tbody.innerHTML = r.rows.map(function (row) {
                var games = Array.isArray(row.games) ? row.games : [];
                var tb = Array.isArray(row.tb) ? row.tb : [];
                return '<tr>' +
                    '<td class="c-no">' + esc(row.no || '') + '</td>' +
                    '<td class="c-name"><a href="' + esc(row.href || '') + '">' + esc(row.name || '') + '</a></td>' +
                    games.map(cellHtml).join('') +
                    '<td class="c-pt">' + esc(row.pt || '') + '</td>' +
                    tb.map(function (v) { return '<td class="c-tb">' + esc(v) + '</td>'; }).join('') +
                    '<td class="c-rank">' + esc(row.rank || '') + '</td>' +
                    '</tr>';
            }).join('');
        }

        /* 棋谱 JSON 注入给 qipu.js（优先云端） */
        window.ZAYU_QIPU_OVERRIDE = window.ZAYU_QIPU_OVERRIDE || {};
        (r.qipu_ids || []).forEach(function (id) {
            window.ZAYU_QIPU_OVERRIDE[id] = true;
        });
    }

    /* ---------- 人物卡片 ---------- */
    function province(region) {
        var s = String(region || '');
        if (s.indexOf('山东') === 0) { return 'sd'; }
        if (s.indexOf('山西') === 0) { return 'sx'; }
        if (s.indexOf('河南') === 0) { return 'hn'; }
        if (s.indexOf('河北') === 0) { return 'hb'; }
        return '';
    }

    function honorsHtml(list) {
        if (!Array.isArray(list) || !list.length) { return ''; }
        return '<ul class="rh-honors">' + list.map(function (h) {
            var item = typeof h === 'string' ? { year: '', text: h } : (h || {});
            return '<li><span class="rh-year">' + esc(item.year || item.y || '') + '</span>' +
                '<span class="rh-txt">' + esc(item.text || item.t || '') + '</span></li>';
        }).join('') + '</ul>';
    }

    function cardHtml(p) {
        var facts = Array.isArray(p.facts) ? p.facts : (Array.isArray(p.stats) ? p.stats : []);
        var links = Array.isArray(p.links) ? p.links : [];
        return '<div class="rh-head">' +
            '<h3 class="rh-name">' + esc(p.name || '') + '</h3>' +
            (p.dan ? '<span class="rh-dan">' + esc(p.dan) + '</span>' : '') +
            (p.tag || p.region ? '<span class="rh-tag">' + esc(p.tag || p.region) + '</span>' : '') +
            '</div>' +
            '<dl class="rh-facts">' + facts.map(function (it) {
                return '<div><dt>' + esc(it.k || '') + '</dt><dd>' + esc(it.v || '') + '</dd></div>';
            }).join('') + '</dl>' +
            '<p class="rh-bio">' + esc(p.bio || '') + '</p>' + honorsHtml(p.honors) +
            (links.length ? '<p class="rh-links">' + links.map(function (a) {
                return '<a href="' + esc(a.href || '') + '">' + esc(a.text || '') + '</a>';
            }).join(' · ') + '</p>' : '');
    }

    function renderPeople(docs) {
        if (!docs.length || !document.querySelector('.rh-card')) { return; }
        docs.forEach(function (d) {
            var p = d.data || {};
            var card = document.getElementById(p.id || d.doc_id);
            if (card) { card.innerHTML = cardHtml(p); }
        });
    }

    /* ---------- 人物详情页介绍 ---------- */
    function renderPersonPage(docs) {
        var main = document.querySelector('main');
        if (!main || !docs.length) { return; }
        var name = decodeURIComponent((location.pathname.split('/').pop() || '').replace(/\.html?$/i, ''));
        var r = byId(docs, name);
        if (!r) { return; }

        /* 标题 */
        var h1 = main.querySelector('.article-title');
        if (h1 && r.title) { h1.textContent = r.title; }

        /* 地区、单位（article-meta 第 2、3 个 span，第 1 个是「栏目」）
         * 只有地区没有单位的页面，管理员补了单位就追加一个 span。 */
        var metas = main.querySelectorAll('.article-meta');
        if (metas.length) {
            var box = metas[0];
            var spans = box.querySelectorAll('span');
            if (r.region && spans[1]) { spans[1].textContent = r.region; }
            if (r.unit) {
                if (spans[2]) { spans[2].textContent = r.unit; }
                else if (spans[1]) {
                    var add = document.createElement('span');
                    add.textContent = r.unit;
                    box.appendChild(add);
                }
            }
        }

        /* 统计项：按名称匹配，改哪项就更新哪项 */
        if (Array.isArray(r.stats) && r.stats.length) {
            var box = main.querySelector('.player-stats');
            if (box) {
                var psList = box.querySelectorAll('.ps');
                r.stats.forEach(function (it) {
                    for (var i = 0; i < psList.length; i++) {
                        var kEl = psList[i].querySelector('.ps-k');
                        if (kEl && kEl.textContent.replace(/\s+/g, '') === String(it.k || '').replace(/\s+/g, '')) {
                            var vEl = psList[i].querySelector('.ps-v');
                            if (vEl) { vEl.textContent = it.v; }
                            break;
                        }
                    }
                });
            }
        }

        /* 段位 */
        if (r.dan) {
            var danEl = main.querySelector('.rh-dan');
            if (danEl) { danEl.textContent = r.dan; }
        }

        /* 介绍：管理员用富文本写的是 bioHtml，原样渲染；老数据 bio 是纯文本 */
        var bio = main.querySelector('.pr-bio');
        if (r.bioHtml) {
            if (bio) { bio.innerHTML = r.bioHtml; }
            else {
                var host = main.querySelector('.player-note') ||
                    main.querySelector('.player-stats') || main.querySelector('.article-header');
                if (host && host.parentNode) {
                    var p = document.createElement('p');
                    p.className = 'pr-bio';
                    p.innerHTML = r.bioHtml;
                    host.parentNode.insertBefore(p, host.nextSibling);
                }
            }
        } else if (r.bio && bio) {
            bio.textContent = r.bio;
        }
    }

    /* ---------- 等级分 ---------- */
    function renderRatings(docs) {
        var tbody = document.querySelector('table.ratings tbody');
        if (!tbody || !docs.length) { return; }
        tbody.innerHTML = docs.map(function (d) {
            var r = d.data || {};
            var name = r.name || d.doc_id;
            var href = r.href || ('p/' + encodeURIComponent(name) + '.html');
            var rank = r.rank == null ? '—' : r.rank;
            var rating = Number(r.rating || 0).toFixed(2);
            return '<tr><td class="r-rank">' + esc(rank) + '</td>' +
                '<td class="r-name"><a href="' + esc(href) + '">' + esc(name) + '</a></td>' +
                '<td class="r-region">' + esc(r.region || '—') + '</td>' +
                '<td class="r-uni">' + esc(r.uni || '—') + '</td>' +
                '<td class="r-pt">' + rating + '</td></tr>';
        }).join('');
    }

    /* ---------- 棋谱：整篇注入，供 qipu.js 优先读取 ---------- */
    function loadQipu() {
        return rpcDocs('qipu').then(function (docs) {
            window.ZAYU_QIPU = window.ZAYU_QIPU || {};
            docs.forEach(function (d) { window.ZAYU_QIPU[d.doc_id] = d.data || {}; });
            return docs;
        });
    }

    function run() {
        var jobs = [];

        if (document.querySelector('.tournament-list')) {
            jobs.push(rpcDocs('competition').then(renderCompetitionList));
        }
        if (document.querySelector('table.crosstab')) {
            jobs.push(rpcDocs('competition').then(renderCompetitionDetail));
        }
        if (document.querySelector('.rh-card')) {
            jobs.push(rpcDocs('person').then(renderPeople));
        }
        /* 人物页用 .player-stats 识别（595 个页面都有），不能只看 .pr-bio：
         * 大多数页面原本没有介绍段落，管理员新写的介绍也要能显示出来。 */
        if (document.querySelector('.player-stats')) {
            jobs.push(rpcDocs('person_page').then(renderPersonPage));
        }
        if (document.querySelector('table.ratings tbody')) {
            jobs.push(rpcDocs('rating').then(renderRatings));
        }
        if (document.querySelector('[data-qipu]')) {
            jobs.push(loadQipu());
        }
        return Promise.all(jobs);
    }

    function start() {
        run();
        document.addEventListener('zbx:navigate', run);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }

    window.ZBX_ZAYU_CLOUD = {
        refresh: function () { cache = {}; return run(); },
        docs: rpcDocs,
        competitions: function () { return rpcDocs('competition'); },
        qipu: function () { return rpcDocs('qipu'); },
        people: function () { return rpcDocs('person'); },
        personPages: function () { return rpcDocs('person_page'); },
        ratings: function () { return rpcDocs('rating'); }
    };
})();
