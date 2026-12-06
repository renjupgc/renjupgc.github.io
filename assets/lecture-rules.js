/*
 * 讲课模式 - 禁手判定（独立、无依赖）
 * ------------------------------------------------------------
 * 算法移植自 assets/vcf-gen.mjs 的黑棋禁手部分，与禁手找茬、VCF 同源，
 * 按《中国五子棋竞赛规则》第 8 条：五连优先 → 长连 → 四四 → 双活三。
 * 不依赖 wasm / ES module，课堂现场离线也能判。
 * 棋盘用长度 225 的数组，索引 k = x*15 + y（x 列、y 行，均 0 起）。
 */
(function (root) {
    'use strict';

    var BLACK = 1;
    var RF8 = [[1,0],[0,1],[1,1],[1,-1],[-1,0],[0,-1],[-1,-1],[-1,1]];
    var visiting = new Set();
    var inB = function (x, y) { return x >= 0 && x <= 14 && y >= 0 && y <= 14; };
    var ix = function (x, y) { return x * 15 + y; };
    var px = function (k) { return (k / 15) | 0; };
    var py = function (k) { return k % 15; };

    function run(bd, k, d, color) {
        var x = px(k), y = py(k), n = 1, s, nx, ny;
        for (s = 1; s <= 5; s++) {
            nx = x + s * d[0]; ny = y + s * d[1];
            if (!inB(nx, ny) || bd[ix(nx, ny)] !== color) { break; }
            n++;
        }
        for (s = 1; s <= 5; s++) {
            nx = x - s * d[0]; ny = y - s * d[1];
            if (!inB(nx, ny) || bd[ix(nx, ny)] !== color) { break; }
            n++;
        }
        return n;
    }

    function firstEmpty(bd, k, d, color) {
        var x = px(k), y = py(k), v;
        while (bd[ix(x, y)] === color) {
            x += d[0]; y += d[1];
            if (!inB(x, y)) { return -1; }
            v = bd[ix(x, y)];
            if (v !== 0 && v !== color) { return -1; }
        }
        return bd[ix(x, y)] === 0 ? ix(x, y) : -1;
    }

    function liveFour(bd, k, j, color) {
        var d = RF8[j], o = RF8[(j + 4) % 8];
        if (run(bd, k, d, color) !== 4) { return false; }
        var a = firstEmpty(bd, k, d, color);
        var b = firstEmpty(bd, k, o, color);
        if (a < 0 || b < 0) { return false; }
        var ax = px(a) + d[0], ay = py(a) + d[1];
        if (inB(ax, ay) && bd[ix(ax, ay)] === color) { return false; }
        var bx = px(b) + o[0], by = py(b) + o[1];
        if (inB(bx, by) && bd[ix(bx, by)] === color) { return false; }
        return true;
    }

    function deadFour(bd, k, j, color) {
        if (liveFour(bd, k, j, color)) { return false; }
        var q = firstEmpty(bd, k, RF8[j], color);
        if (q < 0) { return false; }
        bd[q] = color;
        var ok = run(bd, k, RF8[j], color) === 5;
        bd[q] = 0;
        return ok;
    }

    function fourCount(bd, k, color) {
        var n = 0, j;
        for (j = 0; j < 4; j++) {
            if (liveFour(bd, k, j, color)) { n++; continue; }
            if (deadFour(bd, k, j, color)) { n++; }
            if (deadFour(bd, k, j + 4, color)) { n++; }
        }
        return n;
    }

    function hasFive(bd, k, color) {
        for (var j = 0; j < 4; j++) { if (run(bd, k, RF8[j], color) === 5) { return true; } }
        return false;
    }

    function hasLong(bd, k, color) {
        for (var j = 0; j < 4; j++) { if (run(bd, k, RF8[j], color) > 5) { return true; } }
        return false;
    }

    function forbiddenAt(bd, k, color) {
        if (visiting.has(k)) { return false; }
        visiting.add(k);
        try {
            if (hasFive(bd, k, color)) { return false; }
            if (color === BLACK && hasLong(bd, k, color)) { return true; }
            if (color === BLACK && fourCount(bd, k, color) >= 2) { return true; }
            if (color === BLACK && liveThreeCount(bd, k, color) >= 2) { return true; }
            return false;
        } finally {
            visiting.delete(k);
        }
    }

    function liveThree(bd, k, j, color) {
        var q = firstEmpty(bd, k, RF8[j], color);
        if (q < 0) { return false; }
        bd[q] = color;
        var ok = false;
        try {
            ok = liveFour(bd, q, j, color) && !hasFive(bd, q, color) && !forbiddenAt(bd, q, color);
        } finally {
            bd[q] = 0;
        }
        return ok;
    }

    function liveThreeCount(bd, k, color) {
        var n = 0, j;
        for (j = 0; j < 4; j++) {
            if (liveThree(bd, k, j, color)) { n++; continue; }
            if (liveThree(bd, k, j + 4, color)) { n++; }
        }
        return n;
    }

    /* 判定某点落黑后的形状：禁手与否 + 属于哪一类 */
    function judge(bd, k) {
        if (bd[k]) { return null; }
        bd[k] = BLACK;
        var res;
        try {
            res = {
                five: hasFive(bd, k, BLACK),
                over: hasLong(bd, k, BLACK),
                fours: fourCount(bd, k, BLACK),
                threes: liveThreeCount(bd, k, BLACK),
                bad: forbiddenAt(bd, k, BLACK)
            };
        } finally {
            bd[k] = 0;
        }
        var name;
        if (res.five) { name = '五连'; }
        else if (res.over) { name = '长连'; }
        else if (res.fours >= 2) { name = res.threes ? '四四三' : '四四'; }
        else if (res.threes >= 2) { name = res.fours ? '四三三' : '三三'; }
        else if (res.fours && res.threes) { name = '四三'; }
        else if (res.fours === 1) { name = '四'; }
        else if (res.threes === 1) { name = '活三'; }
        else { name = '没成型'; }
        res.name = name;
        return res;
    }

    root.ZBX_LECTURE_RULES = { judge: judge, blackForbidden: function (bd, k) {
        if (bd[k]) { return true; }
        bd[k] = BLACK;
        try { return forbiddenAt(bd, k, BLACK); } finally { bd[k] = 0; }
    } };
})(typeof window !== 'undefined' ? window : this);
