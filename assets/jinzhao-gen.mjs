/*
 * 禁手找茬 - 出题器
 * ------------------------------------------------------------
 * 造一盘黑棋局面，里面恰好有 1–3 个「黑棋落子即违例」的点：
 * 三三 / 四四 / 长连，照《中国五子棋竞赛规则》（2025 年版）第 8 条。
 * 规则判定全部复用 vcf-gen.mjs 的 blackForbidden，与 VCF 做题那边同源，
 * 不另写一套；四三三按三三禁手、四四三按四四禁手，成五优先（19.1.2 C）。
 *
 * 流程：按类型搭出骨架（两根线各自成三 / 成四，或一线拉出长连），一处一处地摆，
 *      每摆一处就全盘扫一遍禁手点，确认只多出骨架这一个
 *      → 撒白子当干扰（白子会把活三压成眠三，正是最容易看错的地方）
 *      → 撒黑子把局面填得像真对局，每撒一颗都复扫一次，多出或少了禁手点就撤回。
 *
 * 难度靠「要找出几处」拉开：入门 / 常用 一处，密集 两处到三处。
 */

import { BLACK, WHITE, px, py } from './quintet-core.mjs';
import { blackForbidden, classify, makesFive, fivePoints, liveThreeCountAt, OPEN_FOUR, FOUR, OPEN_THREE } from './vcf-gen.mjs';

const DX = [1, 0, 1, 1], DY = [0, 1, 1, -1];
const now = () => Date.now();

export const KIND_NAME = { 33: '三三', 44: '四四', over: '长连' };

const inB = (x, y) => x >= 0 && x < 15 && y >= 0 && y < 15;
const at = (x, y) => x * 15 + y;

function mulberry32(a) {
    return function () {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

/* ---------- 规则侧：这个点落黑会做出什么 ---------- */
export function moveShapes(bd, k) {
    if (bd[k]) { return null; }
    bd[k] = BLACK;
    let fours = 0, open4 = 0, over = 0, five = 0;
    const dirs = [];
    for (let d = 0; d < 4; d++) {
        let run = 1;
        for (let s = 1; s <= 5; s++) {
            const nx = px(k) + s * DX[d], ny = py(k) + s * DY[d];
            if (!inB(nx, ny) || bd[at(nx, ny)] !== BLACK) { break; }
            run++;
        }
        for (let s = 1; s <= 5; s++) {
            const nx = px(k) - s * DX[d], ny = py(k) - s * DY[d];
            if (!inB(nx, ny) || bd[at(nx, ny)] !== BLACK) { break; }
            run++;
        }
        if (run >= 6) { over++; dirs.push(d); continue; }
        /* 成五：按 19.1.2 C 优先判五连，这一手不再论禁手 */
        if (run === 5) { five++; dirs.push(d); continue; }
        const x = px(k), y = py(k);
        let m = 0, e = 0;
        for (let t = -4; t <= 4; t++) {
            const bit = 1 << (t + 4);
            const nx = x + t * DX[d], ny = y + t * DY[d];
            if (!inB(nx, ny)) { continue; }
            const v = bd[at(nx, ny)];
            if (v === BLACK) { m |= bit; } else if (!v) { e |= bit; }
        }
        const c = classify(m, e, BLACK);
        if (c === OPEN_FOUR) { fours++; open4++; dirs.push(d); }
        else if (c === FOUR) { fours++; dirs.push(d); }
    }
    bd[k] = 0;
    /* 活三必须真活：补一子成活四，且补点本身不是黑棋禁手。 */
    const threes = liveThreeCountAt(bd, k);
    return { fours, open4, threes, over, five, dirs };
}

/*
 * 一句话说清这个点：禁手 / 不是禁手。
 * 判违例照第 8 条：两个活三、两个四、一个长连；四不抵消三三，
 * 所以「一四两三」按三三禁手（俗称四三三）、「两四一三」按四四禁手（四四三）。
 * 成五的手按 19.1.2 C 优先判五连，不列禁手。
 */
export function describePoint(bd, k) {
    const s = moveShapes(bd, k);
    if (!s) { return null; }
    const bad = blackForbidden(bd, k);
    let name;
    if (s.five) { name = '五连'; }
    else if (s.over > 0) { name = '长连'; }
    else if (s.fours >= 2) { name = s.threes ? '四四三' : '四四'; }
    else if (s.threes >= 2) { name = s.fours ? '四三三' : '三三'; }
    else if (s.fours && s.threes) { name = '四三'; }
    else if (s.fours === 1 && s.open4) { name = '活四'; }
    else if (s.fours === 1) { name = '冲四'; }
    else if (s.threes === 1) { name = '单活三'; }
    else { name = '没成型'; }
    return {
        bad, name, fours: s.fours, open4: s.open4, threes: s.threes, over: s.over,
        five: s.five,
        dirs: s.dirs
    };
}

/* 全盘扫禁手点（找茬的答案必须整盘唯一） */
export function forbiddenPoints(bd) {
    const out = [];
    for (let k = 0; k < 225; k++) {
        if (!bd[k] && blackForbidden(bd, k)) { out.push(k); }
    }
    return out;
}

/* ---------- 骨架 ---------- */
/*
 * 每个方向给出「落子前后都合法的两三颗黑子」，填进去之后 p 就在这一线上
 * 成三或成四。p 附近三格以内必须干净，所以先探一遍再填。
 */
const THREES = [
    [-1, -2],
    [-1, 1],
    [1, 2]
];
const FOURS = [
    [-1, -2, -3],
    [-1, -2, 1],
    [-1, 1, 2]
];
const OVER = [-1, -2, 1, 2, 3];

function skeleton(bd, x, y, kind, rng) {
    const p = at(x, y);
    const dirs = [0, 1, 2, 3];
    for (let i = dirs.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t;
    }

    /* 沿方向 d 距 p 为 t 的点；pattern 里是一串 t */
    const put = function (d, ts, ends) {
        for (const t of ts) {
            const nx = x + t * DX[d], ny = y + t * DY[d];
            if (!inB(nx, ny) || bd[at(nx, ny)]) { return false; }
            bd[at(nx, ny)] = BLACK;
        }
        /* 线两端留空，否则成不了活三 / 活四，判出来只是眠三 */
        if (ends) {
            for (const t of [-4, -3, 3, 4]) {
                if (ts.indexOf(t) >= 0) { continue; }
                const nx = x + t * DX[d], ny = y + t * DY[d];
                if (inB(nx, ny) && bd[at(nx, ny)]) { return false; }
            }
        }
        return true;
    };

    if (kind === 'over') {
        /* 长连：p 两侧各有一串，落子后连成六子，落子前手里还没有五 */
        return put(dirs[0], OVER, false);
    }
    const set = kind === '33' ? THREES : FOURS;
    for (const d of [dirs[0], dirs[1]]) {
        if (!put(d, set[Math.floor(rng() * set.length)], true)) { return false; }
    }
    return true;
}

/* ---------- 干扰子 ---------- */
function scatter(bd, wants, color, count, rng) {
    let placed = 0;
    for (let tries = 0; tries < count * 12 && placed < count; tries++) {
        const base = wants[Math.floor(rng() * wants.length)];
        const r = 1 + Math.floor(rng() * 4);
        const nx = px(base) + Math.floor(rng() * (2 * r + 1)) - r;
        const ny = py(base) + Math.floor(rng() * (2 * r + 1)) - r;
        if (!inB(nx, ny)) { continue; }
        const k = at(nx, ny);
        if (bd[k] || wants.indexOf(k) >= 0) { continue; }
        bd[k] = color;

        let ok = !makesFive(bd, k, color);
        if (ok) {
            /* 禁手点必须仍然是刚摆的那几处：多一处少一处，题目就废了 */
            const pts = forbiddenPoints(bd);
            ok = pts.length === wants.length && wants.every(q => pts.indexOf(q) >= 0);
        }
        if (ok && color === BLACK) {
            /* 手里不能已经有连五点，不然这盘棋早该结束了 */
            ok = fivePoints(bd, BLACK).length === 0;
        }
        if (ok) { placed++; } else { bd[k] = 0; }
    }
    return placed;
}

/* 摆一处禁手骨架：找一块空地，摆完立刻全盘复扫，确认只多出这一个禁手点。
   两处禁手要拉开距离，挨着摆会互相借子，看着也不像两处。 */
function placeSkeleton(bd, wants, kind, rng) {
    for (let t = 0; t < 36; t++) {
        const x = 3 + Math.floor(rng() * 9);
        const y = 3 + Math.floor(rng() * 9);
        const k = at(x, y);
        if (bd[k]) { continue; }
        let near = false;
        for (const q of wants) {
            if (Math.abs(px(q) - x) < 3 && Math.abs(py(q) - y) < 3) { near = true; break; }
        }
        if (near) { continue; }

        const snap = bd.slice();
        const kk = kind === 'mix' ? ['33', '44', 'over'][Math.floor(rng() * 3)] : kind;
        if (!skeleton(bd, x, y, kk, rng)) { bd.set(snap); continue; }
        if (!blackForbidden(bd, k)) { bd.set(snap); continue; }
        const pts = forbiddenPoints(bd);
        if (pts.length !== wants.length + 1 || pts.indexOf(k) < 0) { bd.set(snap); continue; }
        wants.push(k);
        return true;
    }
    return false;
}

/* 一颗棋子的尝试；失败返回 null */
function attempt(o, rng) {
    const bd = new Int8Array(225);
    const wants = [];
    const d = o.density;
    const need = d.needLo + Math.floor(rng() * (d.needHi - d.needLo + 1));

    for (let i = 0; i < need; i++) {
        if (!placeSkeleton(bd, wants, o.kind, rng)) { return null; }
    }
    if (forbiddenPoints(bd).length !== need) { return null; }
    if (fivePoints(bd, BLACK).length || fivePoints(bd, WHITE).length) { return null; }

    scatter(bd, wants, WHITE, d.white, rng);
    scatter(bd, wants, BLACK, d.black, rng);

    /* 终审：撒完子之后答案还得一处不少、一处不多 */
    const pts = forbiddenPoints(bd);
    if (pts.length !== need || wants.some(k => pts.indexOf(k) < 0)) { return null; }
    if (wants.some(k => bd[k])) { return null; }
    if (fivePoints(bd, BLACK).length || fivePoints(bd, WHITE).length) { return null; }

    const infos = wants.map(k => describePoint(bd, k));
    if (infos.some(x => !x || !x.bad)) { return null; }

    let stones = 0, whites = 0;
    for (let k = 0; k < 225; k++) {
        if (bd[k] === BLACK) { stones++; } else if (bd[k] === WHITE) { whites++; }
    }
    return {
        board: bd,
        answers: wants,
        answer: wants[0],
        need: need,
        kinds: infos.map(x => x.name),
        label: need === 1 ? infos[0].name : '禁手×' + need,
        dirs: infos[0].dirs,
        black: stones,
        white: whites
    };
}

/* ---------- 对外 ---------- */
/* needLo..needHi 是这一档要找出几处禁手：入门 / 常用 一处，密集 两三处 */
export const DENSITY = {
    easy: { white: 2, black: 2, needLo: 1, needHi: 1 },
    normal: { white: 4, black: 4, needLo: 1, needHi: 1 },
    hard: { white: 7, black: 7, needLo: 2, needHi: 3 }
};

export function* generatePuzzle(opts) {
    const o = {
        kind: 'mix',
        density: DENSITY.normal,
        seed: (Math.random() * 4294967296) >>> 0,
        timeoutMs: 2500
    };
    Object.assign(o, opts);

    const t0 = now();
    let n = 0;
    while (now() - t0 < o.timeoutMs) {
        n++;
        const rng = mulberry32((o.seed + n * 2654435761) >>> 0);
        const p = attempt(o, rng);
        if (p) {
            p.attempts = n;
            p.ms = now() - t0;
            return p;
        }
        yield n;
    }
    return null;
}
