#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成首页「今日一局」用的对局数据 assets/daily-games.js。

数据源是 data/renju.db 里带 board_record 的对局。站上不公开的赛事
（data/rating_excluded.txt 与 data/manual.db 的 hidden_tournaments）会跳过，
首页「今日一局」不会抽到隐藏赛事的对局。
board_record 是引擎坐标 "x,y;x,y;…"，x 为列下标（0 起，自左向右），
y 为行下标（0 起，自下而上）。board.js 用的是「字母列 + 自下而上的行号」，
所以这里换算成 H8 I9 这样的写法，页面直接丢给 data-moves 即可。

用法：
    python tools/build_daily_games.py

输出很小（几十 KB），首页按需加载，不进首屏。
"""

import json
import os
import re
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, 'data', 'renju.db')
OUT = os.path.join(ROOT, 'assets', 'daily-games.js')
EXCLUDED = os.path.join(ROOT, 'data', 'rating_excluded.txt')
MANUAL_DB = os.path.join(ROOT, 'data', 'manual.db')

COLS = 'ABCDEFGHIJKLMNO'
SIZE = 15


def read_hidden():
    """站上不公开、今日一局也不该抽到的赛事名单。

    两处口径和 build_zayu.py / build_players.py 保持一致：
      data/rating_excluded.txt        非公开进行的赛事
      data/manual.db.hidden_tournaments  手工标注不收录的赛事
    同时读 tournament_renames，改名前后命中任一名字都排除。
    """
    names = set()
    if os.path.exists(EXCLUDED):
        with open(EXCLUDED, encoding='utf-8') as f:
            for line in f:
                s = line.strip()
                if s and not s.startswith('#'):
                    names.add(s)
    renames = {}
    if os.path.exists(MANUAL_DB):
        con = sqlite3.connect(MANUAL_DB)
        try:
            names.update(r[0] for r in con.execute('SELECT name FROM hidden_tournaments'))
            renames = {r[0]: r[1] for r in con.execute(
                'SELECT old_name, new_name FROM tournament_renames')}
        except sqlite3.OperationalError:
            pass
        con.close()
    return names, renames


def is_hidden(name, hidden, renames):
    """原名或改名后的名字任一命中排除名单即视为隐藏赛事。"""
    name = (name or '').strip()
    return name in hidden or renames.get(name, '') in hidden


def to_board(x, y):
    """引擎坐标 -> board.js 的 H8 写法。"""
    if not (0 <= x < SIZE and 0 <= y < SIZE):
        return None
    return COLS[x] + str(SIZE - y)


def parse_record(rec):
    """两种写法都认：引擎坐标 "7,7;8,6" 与盘面坐标 "h8 i9"。"""
    text = str(rec or '')
    if re.search(r'[A-Oa-o]\s*\d', text):
        out = []
        for tok in re.split(r'[\s,;]+', text):
            m = re.match(r'^([A-Oa-o])(\d{1,2})$', tok or '')
            if not m:
                continue
            i = COLS.index(m.group(1).upper())
            n = int(m.group(2))
            if 0 <= i < SIZE and 1 <= n <= SIZE:
                out.append(COLS[i] + str(n))
        return out

    out = []
    for tok in text.split(';'):
        tok = tok.strip()
        if not tok:
            continue
        parts = tok.split(',')
        if len(parts) != 2:
            continue
        try:
            x = int(parts[0])
            y = int(parts[1])
        except ValueError:
            continue
        c = to_board(x, y)
        if c:
            out.append(c)
    return out


def main():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    rows = con.execute(
        """
        SELECT m.id, m.round, m.player1, m.player2, m.winner, m.result,
               m.date, m.board_record,
               t.name AS tname, t.rules AS rules, t.date AS tdate
          FROM matches m
          JOIN tournaments t ON t.id = m.tournament_id
         WHERE m.board_record IS NOT NULL
           AND TRIM(m.board_record) <> ''
         ORDER BY COALESCE(m.date, t.date, ''), m.id
        """
    ).fetchall()
    con.close()

    hidden, renames = read_hidden()
    games = []
    for r in rows:
        tname = (r['tname'] or '').strip()
        if is_hidden(tname, hidden, renames):
            continue
        moves = parse_record(r['board_record'])
        if len(moves) < 10:
            continue
        games.append({
            'id': r['id'],
            't': renames.get(tname, tname),
            'd': (r['date'] or r['tdate'] or '').strip(),
            'r': r['round'],
            'p1': (r['player1'] or '').strip(),
            'p2': (r['player2'] or '').strip(),
            'w': (r['winner'] or '').strip(),
            'res': (r['result'] or '').strip(),
            'm': ' '.join(moves),
            'n': len(moves),
        })

    body = json.dumps(games, ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* 由 tools/build_daily_games.py 生成：带棋谱的对局，供首页「今日一局」使用。 */\n')
        f.write('window.ZBX_DAILY_GAMES=' + body + ';\n')
    print('wrote %s (%d games, %d bytes)' % (OUT, len(games), len(body)))


if __name__ == '__main__':
    main()
