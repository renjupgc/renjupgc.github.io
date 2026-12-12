#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成棋手对比页要的数据 assets/compare-data.js（zayu/compare.html 读它）。

    python tools/build_compare.py

内容：
  players  公开名单里的棋手：等级分、榜上名次、地区、学校、RIF 分与世界排名
  games    两人都是公开名单里的对局：[假先, 假后, 胜方(1/0/0.5), 日期, 赛事 id, 轮次]
  events   赛事 id → 赛事名

只收真正下完的棋（弃权、轮空不算），与个人主页「对局记录」同一口径。
等级分走势不在这里：页面直接读 assets/rating-history.js。
"""

import json
import os
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, 'data', 'renju.db')
PUBLIC = os.path.join(ROOT, 'data', 'public_players.txt')
LINKS = os.path.join(ROOT, 'data', 'rif_links.json')
RATINGS = os.path.join(ROOT, 'data', 'rif_ratings.json')
OUT = os.path.join(ROOT, 'assets', 'compare-data.js')


def load(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def main():
    with open(PUBLIC, encoding='utf-8') as f:
        public = [ln.strip() for ln in f if ln.strip() and not ln.startswith('#')]
    pset = set(public)

    links = load(LINKS, {}).get('links') or {}
    rif = load(RATINGS, {}).get('players') or {}

    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row

    players = {}
    for r in con.execute('select * from ratings'):
        if r['name'] not in pset:
            continue
        players[r['name']] = {
            'r': r['rating'],
            'k': r['rank'],
            'g': r['region'] or '',
            'u': r['university'] or '',
            'c': r['college'],
        }
    # 没算得出等级分、但出过场的也列出来，否则选不到人
    for r in con.execute('select distinct player1 as n from matches '
                         'union select distinct player2 as n from matches'):
        n = r['n']
        if n in pset and n not in players:
            players[n] = {'r': None, 'k': None, 'g': '', 'u': '', 'c': 1}

    py = load(os.path.join(ROOT, 'data', 'player_pinyin.json'), {})
    for name, p in players.items():
        if name in py:
            p['y'], p['j'] = py[name]
        lk = links.get(name)
        if lk and lk.get('id') in rif:
            rr = rif[lk['id']]
            p['rif'] = [rr.get('rating'), rr.get('rank'), lk['id']]

    games = []
    events = {}
    for r in con.execute('select m.*, t.name tname from matches m '
                         'join tournaments t on t.id = m.tournament_id '
                         'order by m.date, m.id'):
        a, b = r['player1'], r['player2']
        if a not in pset or b not in pset:
            continue
        if r['winner'] not in ('1', '0', '0.5'):
            continue
        if r['unplayed'] or r['walkover']:
            continue
        # 只收站上有赛事页的比赛，免得链到不存在的页面
        if not os.path.exists(os.path.join(ROOT, 'zayu', 't%d.html'
                                           % r['tournament_id'])):
            continue
        events[str(r['tournament_id'])] = r['tname']
        games.append([a, b, r['winner'], r['date'] or '',
                      r['tournament_id'], r['round']])

    data = {'players': players, 'games': games, 'events': events}
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* 由 tools/build_compare.py 生成：棋手对比页的数据。 */\n')
        f.write('window.ZBX_COMPARE = ' +
                json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('写入 %s：%d 位棋手、%d 局对局、%d 场赛事'
          % (OUT, len(players), len(games), len(events)))


if __name__ == '__main__':
    main()
