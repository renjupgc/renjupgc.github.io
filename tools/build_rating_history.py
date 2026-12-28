#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
先验重放：生成「每个时点的等级分」，供 zayu/shiguang.html 的时光机与棋手页走势使用。

    assets/rating-history.js    window.ZBX_RATING_HISTORY = {...}

口径
----
与公示表（data/renju.db 的 ratings，由 build_zayu.compute_ratings 算出）同一套规则：

* 只算真正下完的对局：轮空、弃权（f0 / 0f / ff）、无结果的一律不计，和局按 0.5。
* **非公开进行的赛事整批不计**（名单见 data/rating_excluded.txt）。这批赛事站上不出
  赛事页、不公示成绩，算进等级分就会把公开赛的成绩稀释掉——公示表也从不含它们。
* WHR：w2 = 19.3，每人首日附加两个虚拟和棋，输出「分数 + 基准分 2000」。
* 久未参赛按 0.9995 每周衰减，最多累计 730 天；只参加过一次比赛的从 180 天起算。
  成人（非高校）棋手不衰减。

先验
----
时点取「每个比赛日」，按日合并（同一届赛事常按组别拆成好几条记录，日期相同）。
每个时点单独拟一次 WHR，**只用该日及之前的对局**，衰减的参照日也是那天，
不掺后来的胜负、不做事后校准。所以末时点的数值与公示表逐人相等，
而中间时点给的是「那一刻按当时成绩算，他该是多少分」。

只收公示表（ratings）上、且在 data/public_players.txt 名单里的人：不在名单里的
棋手不出现在时光机里。

成人（非高校）棋手（data/adult_players.txt）也在数据里——个人页的走势图要用——
但时光机排名把他们跳过、名次只数高校棋手：榜只排高校，与公示表口径一致。
未入榜的人（成人、没够门槛的高校棋手）同样有曲线，但每个时点的排位都跳过他们——
与公示表「未入榜不给位次」一致，他们的位次只在个人主页以「预估名次」出现。

有 whr 库就用它（与站点同源）；没有就退回仓库自带的 whr_lite，模型一致、尺度略有差别。

用法：
    python tools/build_rating_history.py
"""

import contextlib
import datetime
import io
import json
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

# 种子先验的合成与公示表共用一份实现，免得两侧口径走岔
import build_zayu as bz  # noqa: E402

DB = os.path.join(ROOT, 'data', 'renju.db')
OUT = os.path.join(ROOT, 'assets', 'rating-history.js')
PUBLIC_FILE = os.path.join(ROOT, 'data', 'public_players.txt')
UNRATED_FILE = os.path.join(ROOT, 'data', 'rating_excluded.txt')
ADULT_FILE = os.path.join(ROOT, 'data', 'adult_players.txt')

RATING_BASE = 2000
RATING_W2 = 19.3
RATING_VIRTUAL = 2
RATING_DECAY_AFTER = 365
RATING_DECAY_AFTER_SINGLE = 180
RATING_DECAY_CAP = 730
RATING_DECAY_RATE = 0.9995

# 入榜门槛，与 build_zayu.compute_ratings 同一套：河南 4 局、外省 2 场；
# 上次参赛在 2023 年 12 月以前的，还要再打满两场
RATING_STALE_BEFORE = datetime.date(2023, 12, 1)
RATING_STALE_EVENTS = 2

BYE = {'', None, '轮空'}


def load_unrated():
    """不计等级分的赛事名；缺文件就当没有排除项。"""
    if not os.path.exists(UNRATED_FILE):
        print('！ 缺 %s，全部赛事都计入等级分' % os.path.relpath(UNRATED_FILE, ROOT))
        return set()
    with open(UNRATED_FILE, encoding='utf-8') as f:
        return {ln.strip() for ln in f if ln.strip() and not ln.startswith('#')}


def load_games(db, unrated):
    """返回 (played, tournaments, 公示表, 跳过的局数)。

    played 里每项是 (p1, p2, 结果, 日期, 赛事号)，已剔除弃权、轮空与非公开赛事。
    """
    d = sqlite3.connect(db)
    d.row_factory = sqlite3.Row
    tours = {r['id']: dict(r) for r in d.execute('SELECT * FROM tournaments')}

    played = []
    skipped = 0
    dropped = bz.rating_excluded_players()
    for m in d.execute('SELECT * FROM matches'):
        tid = m['tournament_id']
        if (tours.get(tid) or {}).get('name', '').strip() in unrated:
            skipped += 1
            continue
        p1, p2, w = m['player1'], m['player2'], m['winner']
        if p1 in BYE or p2 in BYE or not m['date']:
            continue
        if m['unplayed'] or p1 in dropped or p2 in dropped:
            continue
        res = {'1': 'B', '0': 'W', '0.5': 'D'}.get(w)
        if res:
            played.append((p1, p2, res, datetime.date.fromisoformat(m['date']), tid))

    table = {r['name']: r['rating'] for r in d.execute('SELECT name, rating FROM ratings')}
    regions = {r['name']: r['region'] or '' for r in d.execute('SELECT name, region FROM ratings')}
    d.close()
    return played, tours, table, skipped, regions


def load_public():
    """可公开的棋手名单；缺文件时退回「公示表上的人」，并提示一句。"""
    if not os.path.exists(PUBLIC_FILE):
        print('！ 缺 %s，时光机按公示表全员出榜' % os.path.relpath(PUBLIC_FILE, ROOT))
        return None
    with open(PUBLIC_FILE, encoding='utf-8') as f:
        return {ln.strip() for ln in f if ln.strip() and not ln.startswith('#')}


def load_adults():
    """成人（非高校）棋手：照算分、照画曲线，但时光机不给他们排位次。"""
    if not os.path.exists(ADULT_FILE):
        return set()
    with open(ADULT_FILE, encoding='utf-8') as f:
        return {ln.strip() for ln in f if ln.strip() and not ln.startswith('#')}


def fit(games, first):
    """只用这批对局拟一次 WHR，返回 {姓名: 分数}。"""
    gs = [(a, b, r, (d - first).days) for a, b, r, d, _t in games]
    # whr 每次迭代都会往 stdout 打印进度，这里吞掉，只留本脚本的统计
    with contextlib.redirect_stdout(io.StringIO()):
        try:
            import whr
            base = whr.Base(config={'w2': RATING_W2, 'virtual_games': RATING_VIRTUAL})
            base.create_games(gs)
            base.iterate_until_converge(verbose=False)
            engine = 'whr'
        except ImportError:
            import whr_lite
            base = whr_lite.Base(config={'w2': RATING_W2, 'virtual_games': RATING_VIRTUAL})
            base.create_games(gs)
            base.iterate_until_converge()
            engine = 'whr_lite'
        rows = base.get_ordered_ratings()

    # 历史项是 [天数, 分数, 标准差]；末项即这批对局结束时这个人所处的分数
    seeds = bz.seed_priors()
    # 场次退场要用场次数，和公示表同一口径（一场算一场，不看轮次）
    evs = {}
    for a, b, _r, _d, tid in games:
        evs.setdefault(a, set()).add(tid)
        evs.setdefault(b, set()).add(tid)
    out = {}
    raw = {}
    sds = {}
    for name, hist in rows:
        if hist:
            last = hist[-1]
            raw[name] = last[1] + RATING_BASE
            sds[name] = last[2] if len(last) > 2 else None
    # 种子先验与传导都在原解上做，与公示表同一套函数：名单上的人钉到人判的分，
    # 其余人按对局关系连带调整——否则一改种子，末帧就和等级分表对不上了
    out = bz.seed_propagation(raw, games, seeds, sds,
                              events={n: len(v) for n, v in evs.items()})
    return out, engine


def apply_decay(raw, day, events, last_played, adults=()):
    """复刻公示表的「久未参赛」衰减，参照日取这个时点本身（先验，不看以后）。

    成人（非高校）棋手不衰减：公示表那边也不衰减，两边必须同一套规则，
    否则末帧与等级分表对不上。
    """
    for name, v in raw.items():
        last = last_played.get(name)
        if last is None or name in adults:
            continue
        threshold = (RATING_DECAY_AFTER_SINGLE if len(events.get(name, ())) == 1
                     else RATING_DECAY_AFTER)
        days_since = (day - last).days
        if days_since > threshold:
            decay_days = min(days_since, RATING_DECAY_CAP)
            raw[name] = v * RATING_DECAY_RATE ** (decay_days / 7.0)


def listed_at(name, day, n_games, events, last_played, regions, adults):
    """这个时点上他够不够入榜门槛（口径同公示表）。成人一律不进榜。"""
    if name in adults:
        return False
    ev = len(events.get(name, ()))
    if '河南' in (regions.get(name) or ''):
        ok = n_games.get(name, 0) >= 4
    else:
        ok = ev >= 2
    last = last_played.get(name)
    if last is not None and last < RATING_STALE_BEFORE:
        ok = ok and ev >= RATING_STALE_EVENTS
    return ok


def snapshot_dates(played, tours):
    """每个「比赛日」一个时点。

    同一届赛事常按组别拆成好几条记录（2026 选拔赛就拆了 10 组），日期完全相同，
    逐条当时点会让滑块里连着十来格都一样。这里按日期合并成一格，标注该日几个组别。
    """
    by_day = {}
    for _a, _b, _r, d, tid in played:
        by_day.setdefault(d, {})
        by_day[d][tid] = by_day[d].get(tid, 0) + 1

    snaps = []
    for day in sorted(by_day):
        tids = sorted(by_day[day].items(), key=lambda kv: -kv[1])
        names = []
        for tid, _n in tids:
            nm = (tours.get(tid) or {}).get('name') or ('赛事 %s' % tid)
            if nm not in names:
                names.append(nm)
        label = names[0]
        if len(tids) > 1:
            label += '（%d 组）' % len(tids)
        elif len(names) > 1:
            label += ' 等'
        snaps.append({
            'd': day.isoformat(),
            't': label,
            'tid': tids[0][0],
            'ev': len(tids),
            'g': sum(by_day[day].values()),
        })
    return snaps


def build_series():
    """先验重放一遍，返回 (snaps, players, engine, worst, worst_name, 对局数)。

    players 每项是 [姓名, [时点1, 时点2, ...], [当时局数...]]，未出场处为 None。
    build_players.py 也调这个函数给棋手页画走势，免得两处各算一遍还可能不一致。
    """
    unrated = load_unrated()
    played, tours, table, skipped, regions = load_games(DB, unrated)
    if not played:
        print('！ 数据库里没有可用的对局')
        return 1

    public = load_public()
    adults = load_adults()
    # 表里没有分的人（整场弃权、一局未落子）不必进时光机：画不出曲线
    roster = [n for n in table
              if table[n] is not None and (public is None or n in public)]
    snaps = snapshot_dates(played, tours)
    order = sorted(played, key=lambda g: (g[3], g[4]))
    first = order[0][3]

    if skipped:
        print('非公开赛事：跳过 %d 局（%s）'
              % (skipped, '、'.join(sorted(unrated)) or '-'))

    # 逐日推进：每跨过一个比赛日，就把当天的对局并进模型，重新拟一次。
    # 每次拟合的输入都只到当天为止，所以某一时点的分数不会用到此后的任何结果。
    values = {n: [] for n in roster}
    counts = {n: [] for n in roster}
    flags = {n: [] for n in roster}
    engine = ''
    for s in snaps:
        day = datetime.date.fromisoformat(s['d'])
        upto = [g for g in order if g[3] <= day]
        cur, engine = fit(upto, first)

        n_games = {}
        events = {}
        last_played = {}
        for a, b, _r, d, tid in upto:
            for p in (a, b):
                n_games[p] = n_games.get(p, 0) + 1
                events.setdefault(p, set()).add(tid)
                if p not in last_played or d > last_played[p]:
                    last_played[p] = d
        apply_decay(cur, day, events, last_played, adults)

        for n in roster:
            v = cur.get(n)
            values[n].append(None if v is None else round(v, 2))
            counts[n].append(n_games.get(n, 0) if v is not None else None)
            flags[n].append(1 if (v is not None and listed_at(
                n, day, n_games, events, last_played, regions, adults)) else 0)

    # 每项 [姓名, 各时点分数, 各时点局数, 是否成人]：成人不进时光机榜单的排位，
    # 但曲线照样保留，个人页的走势图用的是同一份数据
    # 每项 [姓名, 各时点分数, 各时点局数, 是否成人, 各时点是否在榜]
    players = [[n, values[n], counts[n], 1 if n in adults else 0, flags[n]]
               for n in roster]

    # 稳定排序：最终分数高者在前，同分按姓名
    players.sort(key=lambda p: (-(p[1][-1] if p[1][-1] is not None else -1e9), p[0]))

    # 自检：末帧必须与公示表逐人相等（同一套对局、同一套规则）
    worst, worst_name = 0.0, ''
    for name, row, _c, *_rest in players:
        if row[-1] is not None and name in table:
            dv = abs(row[-1] - table[name])
            if dv > worst:
                worst, worst_name = dv, name

    return snaps, players, engine, worst, worst_name, len(played)


def main():
    snaps, players, engine, worst, worst_name, n_played = build_series()

    payload = {
        'asOf': snaps[-1]['d'],
        'engine': engine,
        'mode': 'prior',
        'snaps': snaps,
        'players': players,
        'note': '每个时点只用该日及之前的对局重算；非公开赛事不计，久未参赛者按公示表'
                '同一规则衰减（成人不衰减）。末时点与等级分表逐人相等。',
    }
    js = ('/* 由 tools/build_rating_history.py 生成，勿手改。\n'
          '   数据：每个时点（= 某日全部对局结束后）全体棋手的先验等级分。 */\n'
          'window.ZBX_RATING_HISTORY = '
          + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n')
    with open(OUT, 'w', encoding='utf-8', newline='') as f:
        f.write(js)

    ranked = sum(1 for p in players if p[1][-1] is not None)
    n_adult = sum(1 for p in players if len(p) > 3 and p[3])
    print('引擎 %s ｜ 对局 %d ｜ 时点 %d ｜ 入册棋手 %d（末帧有分 %d，其中成人 %d 不排位）'
          % (engine, n_played, len(snaps), len(players), ranked, n_adult))
    if worst <= 0.005:
        print('末帧与等级分表：逐人一致')
    else:
        print('！末帧与等级分表最大相差 %.2f（%s）——口径仍不一致，检查对局筛选'
              % (worst, worst_name or '-'))
    print('输出 %s  %.0f KB' % (os.path.relpath(OUT, ROOT), os.path.getsize(OUT) / 1024))
    return 0 if worst <= 0.005 else 1


if __name__ == '__main__':
    sys.exit(main())
