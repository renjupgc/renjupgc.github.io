/*
 * 讲课模式 - 课堂交互
 * ------------------------------------------------------------
 * 面向青少年培训课堂，三个可交互模块：
 *   ① 五手两打：真实开局四手摆好，点一下揭示两个打点与打分口径；
 *   ② 禁手：预设棋形，点一下揭示该点是不是禁手、属于三三/四四/长连哪一种；
 *   ③ 开局：26 个开局点选，棋盘摆前三手，直指/斜指筛选。
 * 判禁手不另写规则：用 vcf-gen.mjs（与禁手找茬、VCF 同源），动态 import 一次。
 * 站内无刷新换页只换 <main>、脚本不重跑，所以监听 zbx:navigate 重新 boot。
 */
(function (root) {
    'use strict';

    if (root.ZBX_LECTURE_APP && root.ZBX_LECTURE_APP.boot) { return; }

    var $ = function (s, c) { return (c || document).querySelector(s); };
    var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
    var COLS = 'ABCDEFGHIJKLMNO';
    var coord = function (i, j) { return COLS.charAt(i) + (15 - j); };

    /* 禁手判定走独立脚本 lecture-rules.js（挂 window.ZBX_LECTURE_RULES），
       与禁手找茬同源、无 wasm / ES module 依赖，课堂现场零加载风险。 */
    function rules() { return root.ZBX_LECTURE_RULES || null; }

    /* ---------- ① 五手两打 ---------- */
    /* 取自 shida-data.js（漱星阁开局指南）。只讲疏星、瑞星两个平衡局；
       白 4 取公开棋理中的最强防点：疏星 I9、瑞星 I10。 */
    var WS_PICKS = [
        { f: '疏星', n: '疏巧', w4: 'I9' },
        { f: '瑞星', n: '瑞险', w4: 'I10' }
    ];
    var wsBoard = null;
    var wsOp = null;
    var wsPick = null;
    var wsShown = false;

    function wsFind(pick) {
        var all = root.SHIDA_OPENINGS || [];
        return all.filter(function (o) { return o.f === pick.f && o.n === pick.n; })[0] || null;
    }

    function wsLoad(i) {
        var pick = WS_PICKS[i];
        var op = wsFind(pick);
        if (!op) { return; }
        wsOp = op;
        wsPick = pick;
        if (!wsBoard) { wsBoard = root.GomokuBoard.mount($('#lec-ws-board')); }
        var moves = (op.m || []).map(function (m) {
            return { i: m[0], j: m[1], color: m[2] };
        });
        wsBoard.setMoves(moves);
        wsBoard.setMarks([]);
        wsBoard.setNotes([]);
        wsShown = false;
        $('#lec-ws-answer').hidden = true;
        $('#lec-ws-name').textContent = op.f + '（' + op.n + '） · 最强白 4 = ' + pick.w4 +
            '（原书第 ' + op.p + ' 页）';
        renderWsTeach(op, pick);
        $$('#lec-ws-picker .lec-btn').forEach(function (b, k) {
            b.classList.toggle('is-on', k === i);
        });
    }

    function renderWsTeach(op, pick) {
        var r = op.r || [];
        var t = op.t || '';
        var lines = [
            '黑 1 天元、白 2 直指、黑 3 定形，白 4 走的是最强防点 ' + pick.w4 +
                '——棋盘上这四手就是本局开讲的样子。',
            '黑第 5 手必须一次摆出两个点（A、B），白棋挑掉一个，黑棋再落剩下的那个。',
            '两个点不能对称：镜像或旋转后重合的点，只算同一个点。'
        ];
        if (r.length) {
            lines.push('打数表：' + r.map(function (x) {
                return x[0] + (x[1] > x[0] ? '–' + x[1] : '') + '打「' + x[2] + '」';
            }).join('，') + '。');
        }
        if (t) { lines.push('书上的结论：' + t + '。'); }
        $('#lec-ws-teach').innerHTML = lines.map(function (x) {
            return '<li>' + x + '</li>';
        }).join('');
    }

    function wsReveal() {
        if (!wsOp) { return; }
        /* 打点按打数从小到大取两个：打数越小对黑棋越强 */
        var cs = (wsOp.c || []).slice().sort(function (a, b) { return a[2] - b[2]; }).slice(0, 2);
        if (!cs.length) { return; }
        var marks = cs.map(function (c) { return { i: c[0], j: c[1], kind: 'idea' }; });
        var notes = cs.map(function (c, k) {
            return { i: c[0], j: c[1], text: String.fromCharCode(65 + k), dx: 0, dy: 0, anchor: 'middle', size: 1.05, tone: 'good' };
        });
        wsBoard.setMarks(marks);
        wsBoard.setNotes(notes);
        var parts = cs.map(function (c, k) {
            var cat = ['黑胜', '黑败', '中间档'][c[3]] || '中间档';
            var doubt = c[4] ? '（原书带问号，存疑）' : '';
            return String.fromCharCode(65 + k) + ' 点 ' + coord(c[0], c[1]) + '：' +
                c[2] + ' 打 · ' + cat + doubt;
        });
        var box = $('#lec-ws-answer');
        box.className = 'lec-answer';
        box.innerHTML = '<strong>黑棋的两个打点：</strong><br>' + parts.join('<br>') +
            '<br><span style="color:var(--muted)">白棋二选一，剩下的那个才是黑棋第 5 手。</span>';
        box.hidden = false;
        wsShown = true;
    }

    function wsHide() {
        if (!wsBoard) { return; }
        wsBoard.setMarks([]);
        wsBoard.setNotes([]);
        $('#lec-ws-answer').hidden = true;
        wsShown = false;
    }

    /* ---------- ② 禁手 ---------- */
    /* 棋形经过 vcf-gen.mjs 判定校验：三三、四四、长连各一题，加一题「合法成五」对照。
       坐标为 0 起下标（列, 行），行自上而下，与棋盘组件一致。 */
    var FB_PUZZLES = [
        {
            key: '33', label: '三三',
            stones: [[6, 7], [8, 7], [7, 6], [7, 8]],
            point: [7, 7], bad: true, name: '三三禁手',
            why: '这一点落下后，横向和纵向各成一个活三——两个活三就是三三禁手。注意必须是真活三：补一子成活四，且那个补点本身对黑棋不是禁手，才算数。被白子堵死的假活三不算。'
        },
        {
            key: '44', label: '四四',
            stones: [[5, 7], [6, 7], [8, 7], [7, 5], [7, 6], [7, 8]],
            point: [7, 7], bad: true, name: '四四禁手',
            why: '落下后横向成四、纵向也成四——两个四就是四四禁手。这里的「四」包括冲四和活四；一四加一活三叫四三，是黑棋的好手，不算禁手。'
        },
        {
            key: 'over', label: '长连',
            stones: [[3, 7], [4, 7], [6, 7], [7, 7], [8, 7]],
            point: [5, 7], bad: true, name: '长连禁手',
            why: '落下后横向连成六子。黑棋连成六子或以上叫长连，是禁手；黑棋恰好五子才算赢。白棋没有这条限制，白棋长连也算赢。'
        },
        {
            key: 'five', label: '成五对照',
            stones: [[6, 7], [8, 7], [9, 7], [10, 7], [7, 6], [7, 8]],
            point: [7, 7], bad: false, name: '五连（合法）',
            why: '这一点落下后横向恰好连成五子。规则里「成五优先」：一步同时成五，就按赢棋算，不再追究它是不是同时做出了两个四或两个三。所以这是合法胜手。'
        }
    ];
    var fbBoard = null;
    var fbPuzzle = FB_PUZZLES[0];
    var fbShown = false;

    function fbLoad(i) {
        var p = FB_PUZZLES[i];
        if (!p) { return; }
        fbPuzzle = p;
        if (!fbBoard) { fbBoard = root.GomokuBoard.mount($('#lec-fb-board')); }
        // 只摆已有子；待判定的点留空
        var moves = p.stones.map(function (s) {
            return { i: s[0], j: s[1], color: 'b' };
        });
        fbBoard.setMoves(moves);
        fbBoard.setMarks([]);
        fbBoard.setNotes([]);
        fbShown = false;
        $('#lec-fb-answer').hidden = true;
        var tryBox = $('#lec-fb-try'); if (tryBox) { tryBox.hidden = true; }
        $('#lec-fb-cap').textContent = '红圈的点 ' + coord(p.point[0], p.point[1]) +
            '，轮到黑棋——能不能下？';
        $('#lec-fb-why').hidden = true;
        $$('#lec-fb-picker .lec-btn').forEach(function (b, k) {
            b.classList.toggle('is-on', k === i);
        });
    }

    function fbReveal() {
        var p = fbPuzzle;
        if (!p || !fbBoard) { return; }
        fbBoard.setMarks([{ i: p.point[0], j: p.point[1], kind: p.bad ? 'bad' : 'good' }]);
        fbBoard.setNotes([{
            i: p.point[0], j: p.point[1], text: p.bad ? '禁手' : '可下',
            dx: 0, dy: -1.5, anchor: 'middle', size: 0.9, tone: p.bad ? 'bad' : 'good'
        }]);
        var box = $('#lec-fb-answer');
        box.className = 'lec-answer ' + (p.bad ? 'is-bad' : 'is-good');
        box.innerHTML = '<strong>' + coord(p.point[0], p.point[1]) + '：' + p.name + '</strong><br>' +
            (p.bad ? '黑棋下这里违规，这手不能走。' : '黑棋下这里直接成五，合法取胜。');
        box.hidden = false;
        var whyEl = $('#lec-fb-why');
        whyEl.textContent = p.why;
        whyEl.hidden = false;
        fbShown = true;
    }

    function fbHide() {
        if (!fbBoard) { return; }
        fbBoard.setMarks([]);
        fbBoard.setNotes([]);
        $('#lec-fb-answer').hidden = true;
        var tryBox = $('#lec-fb-try'); if (tryBox) { tryBox.hidden = true; }
        $('#lec-fb-why').hidden = true;
        fbShown = false;
    }

    /* 学生点棋盘任意空点：立刻按规则判定能不能落黑子 */
    function fbTry(e) {
        if (!fbBoard || !fbPuzzle) { return; }
        var p = fbBoard.hit(e);
        if (!p || p.i < 0 || p.i > 14 || p.j < 0 || p.j > 14) { return; }
        var k = p.i * 15 + p.j;
        if (fbBoard.indexOf(p.i, p.j) >= 0) { return; }   // 已有子
        var R = rules();
        if (!R) { return; }
        var bd = new Int8Array(225);
        fbPuzzle.stones.forEach(function (s) { bd[s[0] * 15 + s[1]] = 1; });
        var j = R.judge(bd, k);
        if (!j) { return; }
        var box = $('#lec-fb-try');
        if (!box) { return; }
        box.className = 'lec-answer ' + (j.bad ? 'is-bad' : 'is-good');
        box.innerHTML = '<strong>' + coord(p.i, p.j) + '：' +
            (j.bad ? j.name + ' · 禁手，不能下' :
             j.five ? '五连 · 合法，可以直接赢' :
             '可以下（' + j.name + '，不是禁手）') + '</strong>';
        box.hidden = false;
        fbBoard.setMarks([{ i: p.i, j: p.j, kind: j.bad ? 'bad' : 'good' }]);
    }

    /* ---------- ③ 开局图谱 ---------- */
    var opBoard = null;
    var opFamily = 'all';
    var opCode = null;      /* 当前展示的开局，重摆时要用 */

    /* 强弱分色（课堂口径）：
       绿=平衡（疏星、瑞星）；青绿=黑稍优（丘月、斜月）；黄=白稍优（长星、流星）；
       橙=黑优（名月、岚月、山月、新月、松月）；白=白胜（游星、彗星）；其余=黑胜（红）。 */
    var OP_TONE = {
        '疏星': ['green', '平衡'], '瑞星': ['green', '平衡'],
        '丘月': ['teal', '黑稍优'], '斜月': ['teal', '黑稍优'],
        '长星': ['yellow', '白稍优'], '流星': ['yellow', '白稍优'],
        '名月': ['orange', '黑优'], '岚月': ['orange', '黑优'],
        '山月': ['orange', '黑优'], '新月': ['orange', '黑优'], '松月': ['orange', '黑优'],
        '游星': ['white', '白胜'], '彗星': ['white', '白胜']
    };

    function opTone(o) { return OP_TONE[o.name] || ['red', '黑胜']; }

    /* 课堂重点局：列表与信息行加 ⭐ 标识 */
    var OP_STARS = { '疏星': 1, '瑞星': 1, '丘月': 1, '斜月': 1 };

    function opBook() {
        var api = root.ZBX_OPENINGS;
        if (!api || !api.book) { return []; }
        return api.book() || [];
    }

    function opLoadList() {
        var list = opBook().filter(function (o) {
            return opFamily === 'all' || o.family === opFamily;
        });
        var box = $('#lec-op-list');
        box.innerHTML = list.map(function (o) {
            var tone = opTone(o);
            var star = OP_STARS[o.name] ? ' ⭐' : '';
            return '<button type="button" class="lec-op-item" data-tone="' + tone[0] +
                '" data-code="' + o.code + '"><i class="lec-op-dot" data-tone="' + tone[0] +
                '"></i>' + o.code + ' ' + o.name + star + '</button>';
        }).join('');
        if (list.length) { opShow(list[0].code); }
    }

    var OP_NOTES = {
        D1: '黑 1 天元、白 2 正上方、黑 3 再往上——三子一条直线，是最直白的开局。',
        D2: '黑 3 斜跳一格走成小目，形状像一弯月牙，是最常见的开局之一。',
        D4: '黑 1、白 2、黑 3 挤成一个小三角，是著名的花月，变化多。',
        D6: '黑 3 走在白 2 的斜下方，走法凶，常能抢到先手。',
        I1: '白 2 走斜角，黑 3 顺势在外围落子，落点离天元稍远。',
        I7: '斜指月局的代表，黑棋把子铺开，看重后的攻势。'
    };

    function opShow(code) {
        var o = opBook().filter(function (x) { return x.code === code; })[0];
        if (!o) { return; }
        opCode = code;
        if (!opBoard) {
            /* 可点棋盘：点空点黑白交替接着摆，双击某子退回到那一手 */
            opBoard = root.GomokuBoard.mount($('#lec-op-board'), { editable: true, analysis: false });
        }
        opBoard.setMoves((o.stones || []).slice(0, 3));
        opBoard.setMarks([]);
        opBoard.setNotes([]);
        $('#lec-op-cap').textContent = '前三手已摆好 · 直接点棋盘接着推演（黑白交替），双击某子退到那一手';
        var tone = opTone(o);
        var star = OP_STARS[o.name] ? ' ⭐' : '';
        $('#lec-op-info').textContent = o.code + ' · ' + o.name + star + ' · ' + o.en +
            '（' + o.familyName + ' · ' + tone[1] + '）';
        $('#lec-op-note').textContent = OP_NOTES[o.code] ||
            (o.familyName + '开局「' + o.name + '」：黑 3 的落点决定局名，记住它落在天元的哪一侧、隔几格。');
        $$('#lec-op-list .lec-op-item').forEach(function (b) {
            b.classList.toggle('is-on', b.getAttribute('data-code') === code);
        });
    }

    /* ---------- 模块切换 / 全屏 / 字号 ---------- */
    function switchTab(name) {
        $$('.lec-tab').forEach(function (b) {
            b.classList.toggle('is-on', b.getAttribute('data-tab') === name);
        });
        $$('.lec-panel').forEach(function (p) {
            var on = p.getAttribute('data-panel') === name;
            p.classList.toggle('is-on', on);
            p.hidden = !on;
        });
        var idx = ['ws', 'forbid', 'opening', 'tools'].indexOf(name) + 1;
        $('#lec-progress').textContent = '第 ' + idx + ' / 4 页 · ' +
            ({ ws: '五手两打', forbid: '禁手', opening: '常见开局', tools: '课堂工具' })[name];
    }

    function bindOnce() {
        if (!root.__zbxLectureBound) { root.__zbxLectureBound = {}; }
        var b = root.__zbxLectureBound;
        if (b.bound) { return; }
        b.bound = true;

        document.addEventListener('click', function (e) {
            var tab = e.target.closest ? e.target.closest('.lec-tab') : null;
            if (tab) { switchTab(tab.getAttribute('data-tab')); return; }

            var wsBtn = e.target.closest ? e.target.closest('#lec-ws-picker .lec-btn') : null;
            if (wsBtn) {
                wsLoad($$('#lec-ws-picker .lec-btn').indexOf(wsBtn));
                return;
            }
            var opItem = e.target.closest ? e.target.closest('#lec-op-list .lec-op-item') : null;
            if (opItem) { opShow(opItem.getAttribute('data-code')); return; }
            var fam = e.target.closest ? e.target.closest('#lec-op-family .lec-btn') : null;
            if (fam) {
                opFamily = fam.getAttribute('data-family');
                $$('#lec-op-family .lec-btn').forEach(function (x) { x.classList.toggle('is-on', x === fam); });
                opLoadList();
                return;
            }
            var fbBtn = e.target.closest ? e.target.closest('#lec-fb-picker .lec-btn') : null;
            if (fbBtn) {
                fbLoad($$('#lec-fb-picker .lec-btn').indexOf(fbBtn));
                return;
            }
            if (e.target.closest && e.target.closest('#lec-op-undo')) {
                if (opBoard) { opBoard.undo(); }
                return;
            }
            if (e.target.closest && e.target.closest('#lec-op-reset')) {
                if (opCode) { opShow(opCode); }
                return;
            }
            if (e.target.closest && e.target.closest('#lec-exit')) {
                if (root.ZBX_LECTURE_FLAG_OFF) { root.ZBX_LECTURE_FLAG_OFF(); }
                else { try { sessionStorage.removeItem('zbx_lecture_mode'); } catch (err) { /* 隐私模式 */ } }
                location.href = 'index.html';
                return;
            }
        });

        var wsRevealBtn = $('#lec-ws-reveal'), wsHideBtn = $('#lec-ws-hide');
        if (wsRevealBtn) { wsRevealBtn.addEventListener('click', wsReveal); }
        if (wsHideBtn) { wsHideBtn.addEventListener('click', wsHide); }

        var fbRevealBtn = $('#lec-fb-reveal'), fbHideBtn = $('#lec-fb-hide');
        if (fbRevealBtn) { fbRevealBtn.addEventListener('click', fbReveal); }
        if (fbHideBtn) { fbHideBtn.addEventListener('click', fbHide); }
        var fsBtn = $('#lec-fullscreen');
        if (fsBtn) {
            fsBtn.addEventListener('click', function () {
                var el = document.documentElement;
                if (!document.fullscreenElement) {
                    if (el.requestFullscreen) { el.requestFullscreen(); }
                } else if (document.exitFullscreen) {
                    document.exitFullscreen();
                }
            });
            document.addEventListener('fullscreenchange', function () {
                fsBtn.textContent = document.fullscreenElement ? '退出全屏' : '进入全屏';
            });
        }

        var fontBtn = $('#lec-font');
        if (fontBtn) {
            fontBtn.addEventListener('click', function () {
                var main = document.querySelector('main');
                var on = main.classList.toggle('lec-large');
                fontBtn.textContent = on ? '还原字' : '放大字';
                try { localStorage.setItem('zbx_lecture_large', on ? '1' : '0'); } catch (err) { /* 隐私模式 */ }
            });
        }
    }

    function init() {
        if (!$('#lec-ws-board')) { return; }   // 当前不是讲课页
        bindOnce();

        // 字号偏好
        try {
            if (localStorage.getItem('zbx_lecture_large') === '1') {
                document.querySelector('main').classList.add('lec-large');
                var fb = $('#lec-font'); if (fb) { fb.textContent = '还原字'; }
            }
        } catch (err) { /* 隐私模式 */ }

        // 生成按钮
        var wsPicker = $('#lec-ws-picker');
        if (wsPicker && !wsPicker.childNodes.length) {
            wsPicker.innerHTML = WS_PICKS.map(function (p, k) {
                return '<button type="button" class="lec-btn' + (k === 0 ? ' is-on' : '') +
                    '">' + p.f + '</button>';
            }).join('');
        }
        var fbPicker = $('#lec-fb-picker');
        if (fbPicker && !fbPicker.childNodes.length) {
            fbPicker.innerHTML = FB_PUZZLES.map(function (p, k) {
                return '<button type="button" class="lec-btn' + (k === 0 ? ' is-on' : '') +
                    '">' + p.label + '</button>';
            }).join('');
        }

        // 重置棋盘引用：换页后旧节点被换掉，必须重新 mount
        wsBoard = null; fbBoard = null; opBoard = null;

        wsLoad(0);
        fbLoad(0);
        opLoadList();
        switchTab('ws');

        /* 试落子：用捕获阶段挂在容器上（svg 是异步生成的），每次 init 只挂一次 */
        var fbWrap = $('#lec-fb-board');
        if (fbWrap && !fbWrap.__zbxTryBound) {
            fbWrap.__zbxTryBound = true;
            fbWrap.addEventListener('click', fbTry, true);
        }
    }

    root.ZBX_LECTURE_APP = { boot: init, switchTab: switchTab };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    document.addEventListener('zbx:navigate', function () {
        if ($('#lec-ws-board')) { setTimeout(init, 0); }
    });
})(typeof window !== 'undefined' ? window : this);
