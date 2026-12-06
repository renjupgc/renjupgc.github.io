/* 杂技 · 拍钟挑战：随机后盘、双棋钟、三档难度。 */
(function (root) {
    'use strict';

    var SIZE = 15;
    var CELLS = SIZE * SIZE;
    var DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
    var LEVELS = {
        easy: { name: '简单', stones: 151, userMs: 90000, botMs: 600000, random: 0.55 },
        medium: { name: '中等', stones: 161, userMs: 75000, botMs: 600000, random: 0.22 },
        hard: { name: '困难', stones: 171, userMs: 60000, botMs: 600000, random: 0 }
    };

    function idxOf(i, j) { return j * SIZE + i; }
    function inBoard(i, j) { return i >= 0 && i < SIZE && j >= 0 && j < SIZE; }
    function emptyBoard() { return new Array(CELLS).fill(0); }
    function shuffle(list) {
        var a = list.slice();
        for (var i = a.length - 1; i > 0; i -= 1) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function lineAt(board, i, j, dir) {
        var line = [];
        for (var k = -4; k <= 4; k += 1) {
            var x = i + dir[0] * k;
            var y = j + dir[1] * k;
            line.push(inBoard(x, y) ? board[idxOf(x, y)] : 3);
        }
        return line;
    }

    function runLength(line, color) {
        var best = 0;
        var n = 0;
        for (var p = 0; p < line.length; p += 1) {
            if (line[p] === color) { n += 1; best = Math.max(best, n); }
            else { n = 0; }
        }
        return best;
    }

    function winningPoints(line, color) {
        var out = [];
        for (var p = 0; p < line.length; p += 1) {
            if (line[p] !== 0) { continue; }
            var old = line[p];
            line[p] = color;
            if (runLength(line, color) >= 5) { out.push(p); }
            line[p] = old;
        }
        return out;
    }

    function makesOpenFour(line, color) {
        var old = line[4];
        line[4] = color;
        var s = line.map(function (v) { return v === color ? 1 : (v === 0 ? 0 : 2); }).join('');
        line[4] = old;
        return s.indexOf('011110') >= 0;
    }

    function makesOpenThree(line, color) {
        for (var p = 0; p < line.length; p += 1) {
            if (line[p] !== 0) { continue; }
            var old = line[p];
            line[p] = color;
            if (makesOpenFour(line, color)) { line[p] = old; return true; }
            line[p] = old;
        }
        return false;
    }

    /* 禁手判定：按 shinoi2/renju.py 的精简口径（五连优先 → 长连 → 四四 → 双活三）。
       活三必须补一子成活四，且补点本身不是禁手，假活三不计入三三。 */
    var RF8 = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
    var rfVisiting = {};
    function rfIn2(i, j) { return i >= 0 && i < SIZE && j >= 0 && j < SIZE; }
    function rfRun(board, i, j, d, color) {
        var run = 1;
        var s, x, y;
        for (s = 1; s <= 5; s += 1) {
            x = i + s * d[0]; y = j + s * d[1];
            if (!rfIn2(x, y) || board[idxOf(x, y)] !== color) { break; }
            run += 1;
        }
        for (s = 1; s <= 5; s += 1) {
            x = i - s * d[0]; y = j - s * d[1];
            if (!rfIn2(x, y) || board[idxOf(x, y)] !== color) { break; }
            run += 1;
        }
        return run;
    }
    function rfFirstEmpty(board, i, j, d, color) {
        var x = i, y = j, v;
        while (board[idxOf(x, y)] === color) {
            x += d[0]; y += d[1];
            if (!rfIn2(x, y)) { return -1; }
            v = board[idxOf(x, y)];
            if (v !== 0 && v !== color) { return -1; }
        }
        return board[idxOf(x, y)] === 0 ? idxOf(x, y) : -1;
    }
    function rfLiveFour(board, i, j, k, color) {
        var d = RF8[k];
        var o = RF8[(k + 4) % 8];
        var a = rfFirstEmpty(board, i, j, d, color);
        var b = rfFirstEmpty(board, i, j, o, color);
        var x, y;
        if (rfRun(board, i, j, d, color) !== 4 || a < 0 || b < 0) { return false; }
        x = a % SIZE + d[0]; y = Math.floor(a / SIZE) + d[1];
        if (rfIn2(x, y) && board[idxOf(x, y)] === color) { return false; }
        x = b % SIZE + o[0]; y = Math.floor(b / SIZE) + o[1];
        if (rfIn2(x, y) && board[idxOf(x, y)] === color) { return false; }
        return true;
    }
    function rfDeadFour(board, i, j, k, color) {
        if (rfLiveFour(board, i, j, k, color)) { return false; }
        var q = rfFirstEmpty(board, i, j, RF8[k], color);
        if (q < 0) { return false; }
        board[q] = color;
        var ok = rfRun(board, i, j, RF8[k], color) === 5;
        board[q] = 0;
        return ok;
    }
    function rfFourCount(board, i, j, color) {
        var n = 0;
        for (var k = 0; k < 4; k += 1) {
            if (rfLiveFour(board, i, j, k, color)) { n += 1; continue; }
            if (rfDeadFour(board, i, j, k, color)) { n += 1; }
            if (rfDeadFour(board, i, j, k + 4, color)) { n += 1; }
        }
        return n;
    }
    function rfHasFive(board, i, j, color) {
        for (var k = 0; k < 4; k += 1) {
            var r = rfRun(board, i, j, RF8[k], color);
            if (color === 1 ? r === 5 : r >= 5) { return true; }
        }
        return false;
    }
    function rfHasLong(board, i, j, color) {
        for (var k = 0; k < 4; k += 1) {
            if (rfRun(board, i, j, RF8[k], color) > 5) { return true; }
        }
        return false;
    }
    /* 进入时该点必须已落 color；不负责恢复。 */
    function rfForbiddenAt(board, i, j, color) {
        var p = idxOf(i, j);
        if (rfVisiting[p]) { return false; }
        rfVisiting[p] = true;
        try {
            if (rfHasFive(board, i, j, color)) { return false; }
            if (color === 1 && rfHasLong(board, i, j, color)) { return true; }
            if (color === 1 && rfFourCount(board, i, j, color) >= 2) { return true; }
            if (color === 1 && rfLiveThreeCount(board, i, j, color) >= 2) { return true; }
            return false;
        } finally {
            delete rfVisiting[p];
        }
    }
    function rfLiveThree(board, i, j, k, color) {
        var q = rfFirstEmpty(board, i, j, RF8[k], color);
        if (q < 0) { return false; }
        board[q] = color;
        var ok = false;
        try {
            ok = rfLiveFour(board, q % SIZE, Math.floor(q / SIZE), k, color)
                && !rfHasFive(board, q % SIZE, Math.floor(q / SIZE), color)
                && !rfForbiddenAt(board, q % SIZE, Math.floor(q / SIZE), color);
        } finally {
            board[q] = 0;
        }
        return ok;
    }
    function rfLiveThreeCount(board, i, j, color) {
        var n = 0;
        for (var k = 0; k < 4; k += 1) {
            if (rfLiveThree(board, i, j, k, color)) { n += 1; continue; }
            if (rfLiveThree(board, i, j, k + 4, color)) { n += 1; }
        }
        return n;
    }

    function analyze(board, i, j, color) {
        var p = idxOf(i, j);
        var old = board[p];
        if (old) { return { five: false, overline: false, fours: 0, threes: 0, legal: false }; }
        board[p] = color;
        var five = rfHasFive(board, i, j, color);
        var overline = color === 1 && rfHasLong(board, i, j, color);
        var legal = color !== 1 || !rfForbiddenAt(board, i, j, color);
        var fours = rfFourCount(board, i, j, color);
        var threes = rfLiveThreeCount(board, i, j, color);
        board[p] = old;
        return {
            five: five,
            overline: overline,
            fours: fours,
            threes: threes,
            legal: legal
        };
    }

    function legalMoves(board, color) {
        var out = [];
        for (var j = 0; j < SIZE; j += 1) {
            for (var i = 0; i < SIZE; i += 1) {
                var p = idxOf(i, j);
                if (board[p] || !analyze(board, i, j, color).legal) { continue; }
                out.push({ i: i, j: j });
            }
        }
        return out;
    }

    var FIVES = (function () {
        var lines = [];
        for (var j = 0; j < SIZE; j += 1) {
            for (var i = 0; i < SIZE; i += 1) {
                DIRS.forEach(function (d) {
                    var x = i + 4 * d[0];
                    var y = j + 4 * d[1];
                    if (!inBoard(x, y)) { return; }
                    var ids = [];
                    for (var k = 0; k < 5; k += 1) { ids.push(idxOf(i + k * d[0], j + k * d[1])); }
                    lines.push(ids);
                });
            }
        }
        return lines;
    })();
    var LINE_AT = {};
    FIVES.forEach(function (line, n) {
        line.forEach(function (p) {
            if (!LINE_AT[p]) { LINE_AT[p] = []; }
            LINE_AT[p].push(n);
        });
    });

    function badLine(board, line) {
        var v = board[line[0]];
        return !!v && line.every(function (p) { return board[p] === v; });
    }

    /* 局面优先取自 RenjuNet 上 150 手以上的真实对局（见 paizhong-games.js），
       随机做棋盘对称变换并截取 151/161/171 手前后（保持白方先走），因此盘形、
       攻防节奏和收官形态都与人类对局一致。语料不可用时退回本地模拟生成。 */

    /* RenjuNet 记谱：a-o 为横向，1-15 自下而上；站内 j=0 是顶行。 */
    function parseGameString(s) {
        var out = [];
        var re = /([a-o])(1[0-5]|[1-9])/g;
        var m;
        while ((m = re.exec(s))) {
            out.push({ i: m[1].charCodeAt(0) - 97, j: SIZE - parseInt(m[2], 10) });
        }
        return out;
    }

    /* 八种棋盘对称：旋转 0/90/180/270 度 × 是否镜像，均不破坏棋形合法性。 */
    function txMove(m, r, flip) {
        var x = flip ? m.j : m.i;
        var y = flip ? m.i : m.j;
        if (r === 1) { return { i: SIZE - 1 - y, j: x }; }
        if (r === 2) { return { i: SIZE - 1 - x, j: SIZE - 1 - y }; }
        if (r === 3) { return { i: y, j: SIZE - 1 - x }; }
        return { i: x, j: y };
    }

    function genHasFiveOnBoard(board) {
        for (var p = 0; p < CELLS; p += 1) {
            var c = board[p];
            if (!c) { continue; }
            var i = p % SIZE;
            var j = Math.floor(p / SIZE);
            for (var k = 0; k < 4; k += 1) {
                if (genLineRun(board, i, j, c, DIRS[k][0], DIRS[k][1]) >= 5) { return true; }
            }
        }
        return false;
    }

    function genImmediateFiveCount(board, color) {
        var n = 0;
        for (var p = 0; p < CELLS; p += 1) {
            if (board[p]) { continue; }
            var i = p % SIZE;
            var j = Math.floor(p / SIZE);
            board[p] = color;
            var hit = genFiveAt(board, i, j, color);
            board[p] = 0;
            if (hit) { n += 1; }
        }
        return n;
    }

    function generateFromCorpus(target) {
        var corpus = root.ZBX_PAIZHONG_GAMES && root.ZBX_PAIZHONG_GAMES.games;
        if (!corpus || !corpus.length) { return null; }
        var order = shuffle(corpus);
        var deltas = shuffle([0, -2, 2]);
        var tried = Math.min(order.length, 28);
        for (var g = 0; g < tried; g += 1) {
            var entry = order[g];
            var all = parseGameString(entry[1]);
            for (var d = 0; d < deltas.length; d += 1) {
                var cut = target + deltas[d];
                if (cut < 1 || cut > all.length) { continue; }
                var r = Math.floor(Math.random() * 4);
                var flip = Math.random() < 0.5;
                var board = emptyBoard();
                var moves = [];
                var ok = true;
                for (var k = 0; k < cut; k += 1) {
                    var t = txMove(all[k], r, flip);
                    var p = idxOf(t.i, t.j);
                    if (board[p]) { ok = false; break; }
                    var color = k % 2 === 0 ? 1 : 2;
                    board[p] = color;
                    moves.push({ i: t.i, j: t.j, color: color });
                }
                if (!ok || genHasFiveOnBoard(board)) { continue; }
                /* 白方不能一击取胜；黑方至多留一个必应点，保证局面可下且有张力。 */
                if (genImmediateFiveCount(board, 2) !== 0) { continue; }
                if (genImmediateFiveCount(board, 1) > 1) { continue; }
                if (!legalMoves(board, 2).length) { continue; }
                return {
                    board: board,
                    moves: moves,
                    meta: { id: entry[0], cut: cut }
                };
            }
        }
        return null;
    }

    /* 本地模拟生成：语料缺失时的兜底。模拟一盘从空盘交替落子的中后盘，
       棋形集中在中路、向边缘递减。硬约束：双方均无连五；黑方无长连；
       任意一手后「能连五的点 ∪ 能成活四的点」总数 ≤ 1。
       活四按站内口径：白 022220；黑 x011110y 且 x、y 不为 1（含边界）。 */
    function genLineRun(board, i, j, c, dx, dy) {
        var run = 1;
        var k, x, y;
        for (k = 1; k <= 5; k += 1) {
            x = i - dx * k; y = j - dy * k;
            if (!inBoard(x, y) || board[idxOf(x, y)] !== c) { break; }
            run += 1;
        }
        for (k = 1; k <= 5; k += 1) {
            x = i + dx * k; y = j + dy * k;
            if (!inBoard(x, y) || board[idxOf(x, y)] !== c) { break; }
            run += 1;
        }
        return run;
    }
    function genFiveAt(board, i, j, c) {
        var r;
        for (var k = 0; k < 4; k += 1) {
            r = genLineRun(board, i, j, c, DIRS[k][0], DIRS[k][1]);
            if (c === 1 ? r === 5 : r >= 5) { return true; }
        }
        return false;
    }
    function genOpenFourAt(board, i, j, c, dx, dy) {
        var len = c === 1 ? 8 : 6;
        var s, t, x, y, cells, ok, pos;
        for (s = -(len - 1); s <= 0; s += 1) {
            cells = []; ok = true;
            for (t = 0; t < len; t += 1) {
                x = i + dx * (s + t); y = j + dy * (s + t);
                if (!inBoard(x, y)) { ok = false; break; }
                cells.push(board[idxOf(x, y)]);
            }
            if (!ok) { continue; }
            pos = -s;
            if (c === 2) {
                if (pos >= 1 && pos <= 4 && cells[0] === 0 && cells[1] === 2 && cells[2] === 2
                    && cells[3] === 2 && cells[4] === 2 && cells[5] === 0) { return true; }
            } else if (pos >= 2 && pos <= 5 && cells[0] !== 1 && cells[1] === 0 && cells[2] === 1
                && cells[3] === 1 && cells[4] === 1 && cells[5] === 1 && cells[6] === 0
                && cells[7] !== 1) { return true; }
        }
        return false;
    }
    function genFourAt(board, i, j, c) {
        for (var k = 0; k < 4; k += 1) {
            if (genOpenFourAt(board, i, j, c, DIRS[k][0], DIRS[k][1])) { return true; }
        }
        return false;
    }
    function genIsThreat(board, p) {
        var i = p % SIZE;
        var j = Math.floor(p / SIZE);
        var c, hit;
        for (var n = 0; n < 2; n += 1) {
            c = n === 0 ? 1 : 2;
            board[p] = c;
            hit = genFiveAt(board, i, j, c) || genFourAt(board, i, j, c);
            board[p] = 0;
            if (hit) { return true; }
        }
        return false;
    }
    function genThreatPoints(board) {
        var out = [];
        for (var p = 0; p < CELLS; p += 1) {
            if (!board[p] && genIsThreat(board, p)) { out.push(p); }
        }
        return out;
    }
    function genAffectedBy(board, p) {
        var i = p % SIZE;
        var j = Math.floor(p / SIZE);
        var seen = {};
        var out = [];
        var k, x, y, q;
        for (var d = 0; d < 4; d += 1) {
            for (k = -7; k <= 7; k += 1) {
                x = i + DIRS[d][0] * k; y = j + DIRS[d][1] * k;
                if (!inBoard(x, y)) { continue; }
                q = idxOf(x, y);
                if (q === p || seen[q] || board[q]) { continue; }
                seen[q] = true; out.push(q);
            }
        }
        return out;
    }
    function genResultingThreats(board, p, c, current) {
        var affected = genAffectedBy(board, p);
        var affSet = {};
        var n;
        for (n = 0; n < affected.length; n += 1) { affSet[affected[n]] = true; }
        board[p] = c;
        var out = [];
        for (n = 0; n < current.length; n += 1) {
            if (current[n] !== p && !affSet[current[n]]) { out.push(current[n]); }
        }
        for (n = 0; n < affected.length; n += 1) {
            if (genIsThreat(board, affected[n])) { out.push(affected[n]); }
        }
        board[p] = 0;
        return out;
    }
    function genShapeScore(board, i, j, c) {
        var score = 0;
        var old = board[idxOf(i, j)];
        board[idxOf(i, j)] = c;
        var five = genFiveAt(board, i, j, c);
        var r;
        for (var k = 0; k < 4; k += 1) {
            r = genLineRun(board, i, j, c, DIRS[k][0], DIRS[k][1]);
            if (five) { score -= 500000; }
            else if (r === 4) { score += 5000; }
            else if (r === 3) { score += 900; }
            else if (r === 2) { score += 90; }
        }
        board[idxOf(i, j)] = old;
        return score;
    }

    function generateSyntheticPosition(target) {
        for (var restart = 0; restart < 30; restart += 1) {
            var board = emptyBoard();
            var moves = [];
            var c = 1;
            var threatSet = [];
            var failed = false;
            for (var n = 0; n < target; n += 1) {
                var opp = c === 1 ? 2 : 1;
                var pool = threatSet.length ? threatSet.slice() : [];
                var p, i, j, di, dj, x, y, near, center;
                if (!pool.length) {
                    for (p = 0; p < CELLS; p += 1) { if (!board[p]) { pool.push(p); } }
                }
                var scored = [];
                for (var q = 0; q < pool.length; q += 1) {
                    p = pool[q]; i = p % SIZE; j = Math.floor(p / SIZE);
                    board[p] = c;
                    var bad = genFiveAt(board, i, j, c)
                        || (c === 1 && genFourAt(board, i, j, c))
                        || (c === 1 && DIRS.some(function (d) {
                            return genLineRun(board, i, j, 1, d[0], d[1]) > 5;
                        }));
                    board[p] = 0;
                    if (bad) { continue; }
                    near = 0;
                    for (dj = -1; dj <= 1; dj += 1) {
                        for (di = -1; di <= 1; di += 1) {
                            if (!di && !dj) { continue; }
                            x = i + di; y = j + dj;
                            if (inBoard(x, y) && board[idxOf(x, y)]) { near += 1; }
                        }
                    }
                    center = 14 - Math.abs(7 - i) - Math.abs(7 - j);
                    var sc = genShapeScore(board, i, j, c) * 1.05
                        + genShapeScore(board, i, j, opp) * 0.95
                        + near * 30 + center * 4 + Math.random() * 400;
                    scored.push({ p: p, sc: sc });
                }
                if (!scored.length) { failed = true; break; }
                scored.sort(function (a, b) { return b.sc - a.sc; });
                var pick = null;
                var limit = Math.min(12, scored.length);
                for (var m = 0; m < limit; m += 1) {
                    var next = genResultingThreats(board, scored[m].p, c, threatSet);
                    if (next.length <= 1) { pick = { p: scored[m].p, next: next }; break; }
                }
                if (!pick) { failed = true; break; }
                board[pick.p] = c;
                threatSet = pick.next;
                moves.push({ i: pick.p % SIZE, j: Math.floor(pick.p / SIZE), color: c });
                c = opp;
            }
            if (failed || threatSet.length > 1) { continue; }
            return { board: board, moves: moves };
        }
        throw new Error('无法生成合法后盘局面');
    }

    function generatePosition(target) {
        var pos = generateFromCorpus(target);
        return pos || generateSyntheticPosition(target);
    }

    function pointScore(board, i, j, color) {
        var old = board[idxOf(i, j)];
        board[idxOf(i, j)] = color;
        var score = 0;
        DIRS.forEach(function (dir) {
            var line = lineAt(board, i, j, dir);
            var own = line.filter(function (v) { return v === color; }).length;
            var wins = winningPoints(line, color).length;
            var s = line.map(function (v) { return v === color ? 1 : (v === 0 ? 0 : 2); }).join('');
            score += own * own * 24 + wins * 50000;
            if (s.indexOf('011110') >= 0) { score += 20000; }
            if (makesOpenThree(line, color)) { score += 2500; }
        });
        board[idxOf(i, j)] = old;
        return score;
    }

    function chooseBotMove(board, level) {
        var moves = legalMoves(board, 1);
        if (!moves.length) { return null; }
        var wins = moves.filter(function (p) { return analyze(board, p.i, p.j, 1).five; });
        if (wins.length) { return wins[Math.floor(Math.random() * wins.length)]; }
        var threats = [];
        for (var j = 0; j < SIZE; j += 1) {
            for (var i = 0; i < SIZE; i += 1) {
                if (!board[idxOf(i, j)] && analyze(board, i, j, 2).five) { threats.push({ i: i, j: j }); }
            }
        }
        if (threats.length && Math.random() >= level.random * 0.45) {
            moves = moves.filter(function (p) {
                return threats.some(function (t) { return t.i === p.i && t.j === p.j; });
            });
            if (!moves.length) { moves = legalMoves(board, 1); }
        }
        if (Math.random() < level.random) { return moves[Math.floor(Math.random() * moves.length)]; }
        var best = moves[0];
        var bestScore = -Infinity;
        moves.forEach(function (p) {
            var center = 14 - Math.abs(7 - p.i) - Math.abs(7 - p.j);
            var score = pointScore(board, p.i, p.j, 1) * 1.15
                + pointScore(board, p.i, p.j, 2) + center * 3 + Math.random() * 20;
            if (score > bestScore) { bestScore = score; best = p; }
        });
        return best;
    }

    function moveResult(board, move) {
        /* 调用方已落子；先临时清空该点再分析，否则 analyze 会因点被占据而误判禁手。 */
        var p = idxOf(move.i, move.j);
        var old = board[p];
        board[p] = 0;
        var a = analyze(board, move.i, move.j, move.color);
        board[p] = old;
        if (a.legal === false) { return { winner: move.color === 1 ? 2 : 1, reason: 'forbidden' }; }
        if (a.five) { return { winner: move.color, reason: 'five' }; }
        if (board.every(function (v) { return v !== 0; })) { return { winner: 0, reason: 'full' }; }
        return null;
    }

    var core = {
        SIZE: SIZE,
        LEVELS: LEVELS,
        analyze: analyze,
        legalMoves: legalMoves,
        generatePosition: generatePosition,
        generateFromCorpus: generateFromCorpus,
        generateSyntheticPosition: generateSyntheticPosition,
        chooseBotMove: chooseBotMove,
        moveResult: moveResult,
        idxOf: idxOf
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = core; }
    root.ZBX_PAIZHONG = core;

    if (typeof document === 'undefined') { return; }

    var state = {
        level: 'easy', board: emptyBoard(), moves: [], turn: 2,
        started: false, over: false, userMs: 0, botMs: 0,
        lastTick: 0, timer: 0, botTimer: 0, round: 0, boardView: null
    };

    function $(id) { return document.getElementById(id); }
    function level() { return LEVELS[state.level]; }
    function clockText(ms) {
        var s = Math.max(0, Math.ceil(ms / 1000));
        return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    function stones() { return state.moves.length; }
    function isUserTurn() { return state.started && !state.over && state.turn === 2; }

    function paintBoard() {
        if (!state.boardView) { return; }
        state.boardView.setMoves(state.moves);
        state.boardView.editable = false;
    }

    function paint() {
        $('pz-user-time').textContent = clockText(state.userMs);
        $('pz-bot-time').textContent = clockText(state.botMs);
        $('pz-user-clock').classList.toggle('is-on', isUserTurn());
        $('pz-bot-clock').classList.toggle('is-on', state.started && !state.over && state.turn === 1);
        $('pz-user-clock').classList.toggle('is-low', state.userMs <= 15000);
        $('pz-stones').textContent = stones() + ' / 225 子';
        $('pz-pass').disabled = !isUserTurn();
        $('pz-start').textContent = state.started ? '重新开始' : '开始挑战';
        document.querySelectorAll('.pz-diff').forEach(function (b) {
            b.classList.toggle('is-on', b.getAttribute('data-diff') === state.level);
        });
        if (!state.over) {
            $('pz-status').textContent = !state.started ? '准备开始 · ' + level().name
                : (state.turn === 2 ? '轮到你 · 白方' : '机器人思考中 · 黑方');
        }
    }

    function resetRound(start) {
        clearInterval(state.timer);
        clearTimeout(state.botTimer);
        state.round += 1;
        var pos = generatePosition(level().stones);
        state.board = pos.board;
        state.moves = pos.moves;
        $('pz-source').textContent = pos.meta
            ? '局面取自 RenjuNet 实战 · 对局 #' + pos.meta.id + ' 第 ' + pos.meta.cut + ' 手'
            : '局面取自本地模拟 · 第 ' + pos.moves.length + ' 手';
        state.turn = 2;
        state.over = false;
        state.started = !!start;
        state.userMs = level().userMs;
        state.botMs = level().botMs;
        state.lastTick = performance.now();
        $('pz-result').hidden = true;
        paintBoard();
        paint();
        if (start) { state.timer = setInterval(tick, 100); }
    }

    function finish(winner, reason) {
        if (state.over) { return; }
        state.over = true;
        state.started = false;
        clearInterval(state.timer);
        clearTimeout(state.botTimer);
        var win = winner === 2;
        var draw = winner === 0;
        var title = draw ? '挑战成功 · 满盘和棋' : (win ? '挑战成功 · 你赢了' : '挑战失败');
        var text = reason === 'timeout' ? '你的棋钟归零了。'
            : reason === 'bot-timeout' ? '机器人棋钟归零，你获胜。'
            : reason === 'forbidden' ? '黑方走出禁手，白方获胜。'
            : reason === 'full' ? '225 子全部下完，和棋。'
            : (winner === 2 ? '你率先连成五子。' : '机器人率先连成五子。');
        $('pz-result-title').textContent = title;
        $('pz-result-text').textContent = text + ' 本局落下 ' + stones() + ' 子。';
        $('pz-result').hidden = false;
        $('pz-status').textContent = title;
        paint();
    }

    function afterMove(move) {
        state.board[core.idxOf(move.i, move.j)] = move.color;
        state.moves.push(move);
        var result = core.moveResult(state.board, move);
        paintBoard();
        if (result) { finish(result.winner, result.reason); return true; }
        return false;
    }

    function userMove(i, j) {
        if (!isUserTurn() || state.board[core.idxOf(i, j)]) { return; }
        if (!core.analyze(state.board, i, j, 2).legal) { return; }
        tick();
        if (!isUserTurn()) { return; }
        if (afterMove({ i: i, j: j, color: 2 })) { return; }
        state.turn = 1;
        paint();
        var round = state.round;
        state.botTimer = setTimeout(function () {
            if (round !== state.round || state.over || state.turn !== 1) { return; }
            tick();
            if (state.over) { return; }
            var move = core.chooseBotMove(state.board, level());
            if (!move) { finish(2, 'forbidden'); return; }
            if (afterMove({ i: move.i, j: move.j, color: 1 })) { return; }
            state.turn = 2;
            state.lastTick = performance.now();
            paint();
        }, 420);
    }

    function userPass() {
        if (!isUserTurn()) { return; }
        tick();
        if (!isUserTurn()) { return; }
        state.turn = 1;
        paint();
        var round = state.round;
        state.botTimer = setTimeout(function () {
            if (round !== state.round || state.over || state.turn !== 1) { return; }
            var move = core.chooseBotMove(state.board, level());
            if (!move) { finish(2, 'forbidden'); return; }
            if (afterMove({ i: move.i, j: move.j, color: 1 })) { return; }
            state.turn = 2;
            state.lastTick = performance.now();
            paint();
        }, 300);
    }

    function tick() {
        if (!state.started || state.over) { return; }
        var now = performance.now();
        var dt = now - state.lastTick;
        state.lastTick = now;
        if (state.turn === 2) {
            state.userMs -= dt;
            if (state.userMs <= 0) { state.userMs = 0; finish(1, 'timeout'); return; }
        } else {
            state.botMs -= dt;
            if (state.botMs <= 0) { state.botMs = 0; finish(2, 'bot-timeout'); return; }
        }
        paint();
    }

    function mount() {
        var host = $('pz-board');
        if (!host || !root.GomokuBoard) { return; }
        if (state.boardView && state.boardView.host === host) { return; }
        state.boardView = root.GomokuBoard.mount(host, {
            editable: true, analysis: false, numbers: true, coords: true, hash: false
        });
        state.boardView.editable = false;
        state.boardView.svg.addEventListener('click', function (e) {
            var p = state.boardView.hit(e);
            if (p) { userMove(p.i, p.j); }
        });
    }

    function boot() {
        clearInterval(state.timer);
        clearTimeout(state.botTimer);
        mount();
        if (!state.moves.length) { resetRound(false); }
        document.querySelectorAll('.pz-diff').forEach(function (b) {
            b.onclick = function () {
                if (state.level === b.getAttribute('data-diff')) { return; }
                state.level = b.getAttribute('data-diff');
                resetRound(false);
            };
        });
        $('pz-new').onclick = function () { resetRound(false); };
        $('pz-start').onclick = function () { resetRound(true); };
        $('pz-pass').onclick = userPass;
        paint();
    }

    if (root.ZBX_PAIZHONG_APP) {
        root.ZBX_PAIZHONG_APP.boot();
    } else {
        root.ZBX_PAIZHONG_APP = { boot: boot };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', boot);
        } else {
            boot();
        }
        document.addEventListener('zbx:navigate', function () {
            if ($('pz-app')) { boot(); return; }
            clearInterval(state.timer);
            clearTimeout(state.botTimer);
            state.started = false;
        });
    }
})(typeof window !== 'undefined' ? window : globalThis);
