#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 rating.renju.net 抓 RIF 官方等级分（Whole-History Rating）。

站上「RIF 国际档案」那一节原本只读 renju.net 的选手页（编号、段位、开局偏好），
这套分是另一条线：rating.renju.net 按 WHR 算法给所有下过等级赛的人算分，
每场赛事都留着逐轮对手与当时的分。抓下来之后：

  data/rif_ranking.json   全部在榜棋手（1400 余人）的名次、分、标准差、近几年局数
  data/rif_ratings.json   data/rif_links.json 里挂上号那些人的详情：
                          等级分曲线、每场赛事的逐轮战绩与对手分

    python tools/fetch_rif_rating.py --list      # 只刷新榜单（1 次请求）
    python tools/fetch_rif_rating.py --players   # 刷新已挂档案的棋手详情
    python tools/fetch_rif_rating.py --names     # 给榜上还没有中文名的棋手补名字
    python tools/fetch_rif_rating.py --suggest   # 列出站内名单里可能对上 RIF 的候选

`--names` 只补「榜上还没有中文名」的人，第一次跑要抓几百页，之后只抓新增的。
`--suggest` 不写盘：它把站内名单与榜上的中文名对一遍，把候选连同地点、分一起打出来，
由站主确认后手工写进 data/rif_links.json —— 同名不同人的情况不少，不能自动挂。
"""

import argparse
import html as htmllib
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RANKING = os.path.join(ROOT, 'data', 'rif_ranking.json')
RATINGS = os.path.join(ROOT, 'data', 'rif_ratings.json')
LINKS = os.path.join(ROOT, 'data', 'rif_links.json')
PUBLIC = os.path.join(ROOT, 'data', 'public_players.txt')

BASE = 'https://rating.renju.net/'
UA = 'Mozilla/5.0 (compatible; renjupgc-bot/1.0; +https://renjupgc.github.io/)'


def get(url, tries=3):
    """取一页 HTML。失败重试两次，仍不行返回空串，不中断整批。"""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode('utf-8', errors='ignore')
        except Exception as e:                       # noqa: BLE001
            if i == tries - 1:
                sys.stderr.write('！抓不到 %s（%s）\n' % (url, e))
                return ''
            time.sleep(0.6 * (i + 1))
    return ''


def clean(s):
    s = re.sub(r'<[^>]+>', ' ', s or '')
    return re.sub(r'\s+', ' ', htmllib.unescape(s)).strip()


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def parse_list(html):
    """榜单页：名次 / 英文名 / 分 / 标准差 / 近 1、2、5 年局数 / 国家或地区 / 出生年。"""
    rows = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S):
        cells = [clean(c) for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)]
        if len(cells) < 9 or not cells[0].isdigit():
            continue
        m = re.search(r'href="player_(\d+)\.html"', tr)
        rows.append({
            'id': m.group(1) if m else '',
            'rank': int(cells[0]),
            'en': cells[1],
            'rating': num(cells[2]),
            'std': num(cells[3]),
            'gy1': int(num(cells[4]) or 0),
            'gy2': int(num(cells[5]) or 0),
            'gy5': int(num(cells[6]) or 0),
            'country': cells[7],
            'by': cells[8],
        })
    return rows


def parse_player(pid, html):
    """棋手页：档案字段 + 等级分曲线 + 每场赛事的逐轮战绩。"""
    if not html:
        return None
    m = re.search(r'<h1>(.*?)</h1>', html, re.S)
    if not m:
        return None
    flag = re.search(r'alt="([A-Z]{2,4})"', m.group(1))
    title = clean(m.group(1))
    mm = re.match(r'(.*?)\s*\((.*)\)\s*$', title)
    en, native = (mm.group(1).strip(), mm.group(2).strip()) if mm else (title, '')

    def field(label):
        r = re.search(r'<b>%s:</b>\s*(.*?)</p>' % re.escape(label), html, re.S)
        return clean(r.group(1)) if r else ''

    def pair(label):
        r = re.search(r'<b>%s:</b>\s*([^,<]*)' % re.escape(label), html)
        return clean(r.group(1)) if r else ''

    rec = {
        'id': pid,
        'en': en,
        'native': native,
        'flag': flag.group(1) if flag else '',
        'place': field('Place'),
        'birth': field('Birth'),
        'rating': num(pair('Rating')),
        'std': num(pair('Std')),
        'rank': int(num(pair('Rank')) or 0) or None,
        'first': pair('First game'),
        'last': pair('Last game'),
        'games': int(num(pair('Games')) or 0),
        'wins': int(num(pair('Wins')) or 0),
        'draws': int(num(pair('Draws')) or 0),
        'losses': int(num(pair('Losses')) or 0),
        'gy1': int(num(pair('Gy1')) or 0),
        'gy2': int(num(pair('Gy2')) or 0),
        'gy5': int(num(pair('Gy5')) or 0),
    }
    tm = re.search(r'<b>Top rating:</b>\s*([\d.]+)\s*\(([\d-]+)\)', html)
    if tm:
        rec['top'] = [float(tm.group(1)), tm.group(2)]

    cm = re.search(r'var rating = \[(.*?)\];', html, re.S)
    if cm:
        rec['curve'] = [[int(x), round(float(y), 2)]
                        for x, y in re.findall(r'\{x:\s*(\d+),\s*y:\s*([\d.]+)\}',
                                               cm.group(1))]

    # 所有赛事挤在同一张表里，靠表头那一行切开，一段一场
    heads = list(re.finditer(
        r'<tr><th colspan="5"><a href="tournament_(\d+)\.html">(.*?)</a></th></tr>',
        html, re.S))
    tourneys = []
    for n, h in enumerate(heads):
        end = heads[n + 1].start() if n + 1 < len(heads) else len(html)
        tbl = html[h.end():end]
        date = re.search(r'<th class="second">Date</th><td[^>]*>([\d-]+)</td>', tbl)
        rt = re.search(r'<th class="second">Rating</th><td[^>]*>([\d.]+)</td>', tbl)
        t = {'tid': h.group(1), 'name': clean(h.group(2)),
             'date': date.group(1) if date else '',
             'rating': num(rt.group(1)) if rt else None,
             'games': []}
        for rnd, body in re.findall(r'<tr><td class="num">(\d+)</td>(.*?)</tr>',
                                    tbl, re.S):
            col = re.search(r'<td>(Black|White)</td>', body)
            res = re.search(r'<td class="(\w+)"><a href="([^"]+)">(.*?)</a></td>', body)
            opp = re.search(r'<a href="player_(\d+)\.html" title="([^"]*)">(.*?)</a>',
                            body)
            orr = re.search(r'<td class="num">([\d.]+)</td>\s*$', body)
            g = {'r': int(rnd),
                 'color': (col.group(1)[0] if col else ''),
                 'res': clean(res.group(3)) if res else '',
                 'kind': res.group(1) if res else '',
                 'gid': res.group(2).rstrip('/').split('/')[-1] if res else ''}
            if opp:
                g['opp'] = clean(opp.group(3))
                g['opp_id'] = opp.group(1)
                if opp.group(2):
                    g['opp_native'] = htmllib.unescape(opp.group(2))
            if orr:
                g['opp_rating'] = num(orr.group(1))
            t['games'].append(g)
        tourneys.append(t)
    rec['tourneys'] = tourneys
    return rec


def load(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def save(path, db):
    db['source'] = BASE.rstrip('/')
    db['fetched'] = time.strftime('%Y-%m-%d')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(db, f, ensure_ascii=False, indent=1)
        f.write('\n')


def do_list():
    html = get(BASE)
    if not html:
        raise SystemExit('榜单页抓不到')
    rows = parse_list(html)
    old = load(RANKING, {}).get('players') or []
    native = {r['id']: r.get('native') for r in old if r.get('native')}
    for r in rows:
        r['native'] = native.get(r['id'], '')
    save(RANKING, {'players': rows})
    print('榜单 %d 人，其中 %d 人有中文名' % (len(rows), sum(1 for r in rows if r['native'])))


def do_names(limit=0):
    db = load(RANKING, {'players': []})
    todo = [r for r in db['players'] if not r.get('native')]
    if limit:
        todo = todo[:limit]
    print('待补中文名 %d 人' % len(todo))
    hit = 0
    for i, r in enumerate(todo):
        rec = parse_player(r['id'], get(BASE + 'player_%s.html' % r['id']))
        if rec and rec.get('native'):
            r['native'] = rec['native']
            hit += 1
        time.sleep(0.15)
        if (i + 1) % 50 == 0:
            print('  %d/%d（已补 %d）' % (i + 1, len(todo), hit), flush=True)
            save(RANKING, db)
    save(RANKING, db)
    print('补了 %d 个中文名' % hit)


def do_players():
    links = load(LINKS, {}).get('links') or {}
    ids = sorted({v['id'] for v in links.values()})
    db = load(RATINGS, {})
    players = db.get('players') or {}
    print('待抓 %d 人' % len(ids))
    for pid in ids:
        rec = parse_player(pid, get(BASE + 'player_%s.html' % pid))
        if rec:
            players[pid] = rec
            print('  %s %s（%s）%s 分，世界第 %s 位'
                  % (pid, rec['en'], rec['native'], rec['rating'], rec['rank']))
        time.sleep(0.2)
    db['players'] = players
    save(RATINGS, db)
    print('已写入 %s（%d 人）' % (RATINGS, len(players)))


def do_suggest():
    db = load(RANKING, {'players': []})
    links = load(LINKS, {}).get('links') or {}
    site = [l.strip() for l in open(PUBLIC, encoding='utf-8')
            if l.strip() and not l.startswith('#')]
    by_native = {}
    for r in db['players']:
        if r.get('native'):
            by_native.setdefault(r['native'], []).append(r)
    print('站内名单 %d 人，榜上带中文名 %d 人' % (len(site), len(by_native)))
    for n in site:
        if n in links:
            continue
        for r in by_native.get(n, []):
            print('  %-6s RIF #%-7s %-20s 第 %-5s 位 %-8s 分  %s'
                  % (n, r['id'], r['en'], r['rank'], r['rating'], r['country']))


def main():
    ap = argparse.ArgumentParser(description='抓 rating.renju.net 的 RIF 等级分')
    ap.add_argument('--list', action='store_true', help='刷新榜单 data/rif_ranking.json')
    ap.add_argument('--names', action='store_true', help='给榜上的人补中文名')
    ap.add_argument('--players', action='store_true', help='刷新已挂档案棋手的详情')
    ap.add_argument('--suggest', action='store_true', help='列出可能对上的候选（不写盘）')
    ap.add_argument('--limit', type=int, default=0, help='--names 一次最多补几个')
    a = ap.parse_args()
    if not (a.list or a.names or a.players or a.suggest):
        ap.error('至少给一个开关：--list / --names / --players / --suggest')
    if a.suggest:
        do_suggest()
        return
    if a.list:
        do_list()
    if a.names:
        do_names(a.limit)
    if a.players:
        do_players()


if __name__ == '__main__':
    main()
