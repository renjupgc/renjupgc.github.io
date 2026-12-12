#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「站点数据与更新时间」页 zayu/data.html。

    python tools/build_freshness.py

把站上每份数据「有多少、最近一次更新是什么时候」摊在一页上，
免得看着旧数字却不知道它旧。RIF 那两份由 GitHub Actions 每周自动刷新，
其余的跟着赛事录入走。
"""

import glob
import json
import os
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'zayu', 'data.html')


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))


def load(path):
    if not os.path.exists(path):
        return {}
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def main():
    con = sqlite3.connect(os.path.join(ROOT, 'data', 'renju.db'))
    n_t = con.execute('select count(*) from tournaments').fetchone()[0]
    n_m = con.execute('select count(*) from matches').fetchone()[0]
    n_r = con.execute('select count(*) from ratings').fetchone()[0]
    as_of = con.execute('select max(as_of) from ratings').fetchone()[0] or '—'
    n_q = con.execute("select count(*) from matches where board_record is not null "
                      "and trim(board_record) <> ''").fetchone()[0]

    rank = load(os.path.join(ROOT, 'data', 'rif_ranking.json'))
    rate = load(os.path.join(ROOT, 'data', 'rif_ratings.json'))
    prof = load(os.path.join(ROOT, 'data', 'rif_players.json'))
    links = load(os.path.join(ROOT, 'data', 'rif_links.json'))

    with open(os.path.join(ROOT, 'data', 'public_players.txt'), encoding='utf-8') as f:
        n_pub = sum(1 for ln in f if ln.strip() and not ln.startswith('#'))
    n_pages = len(glob.glob(os.path.join(ROOT, 'zayu', 'p', '*.html')))
    n_posts = len(glob.glob(os.path.join(ROOT, 'posts', '*.html')))

    rows = [
        ('赛事与对局', 'data/renju.db',
         '%d 场赛事 · %d 局' % (n_t, n_m), as_of, '录入比赛时更新'),
        ('等级分', 'data/renju.db · ratings',
         '%d 人有分' % n_r, as_of, '每录入一场赛事重算一次'),
        ('棋谱', 'data/renju.db · matches.board_record',
         '%d 局有手顺' % n_q, as_of, '随对局录入'),
        ('棋手主页', 'zayu/p/',
         '%d 页（公开名单 %d 人）' % (n_pages, n_pub), as_of,
         'tools/build_players.py 生成'),
        ('文章', 'posts/', '%d 篇' % n_posts, '—', '手写'),
        ('RIF 世界等级分榜', 'data/rif_ranking.json',
         '%d 人在榜' % len(rank.get('players') or []),
         rank.get('fetched') or '—', '每周一自动抓 rating.renju.net'),
        ('RIF 等级分详情', 'data/rif_ratings.json',
         '%d 人' % len(rate.get('players') or []),
         rate.get('fetched') or '—', '每周一自动抓 rating.renju.net'),
        ('RIF 选手档案', 'data/rif_players.json',
         '%d 人' % len(prof.get('players') or {}),
         prof.get('fetched') or '—', '每月 1 号自动抓 renju.net'),
        ('姓名 ↔ RIF 编号', 'data/rif_links.json',
         '%d 条' % len(links.get('links') or {}), '—',
         '人工确认，见 tools/fetch_rif_rating.py --suggest'),
    ]

    body = '\n'.join(
        '                    <tr><td class="c-name">%s</td>'
        '<td class="c-tb">%s</td><td>%s</td><td class="c-tb">%s</td>'
        '<td>%s</td></tr>'
        % (esc(a), esc(b), esc(c), esc(d), esc(e))
        for a, b, c, d, e in rows)

    html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>站点数据与更新时间 - 杂豫 - 连珠杂箱</title>
<meta name="description" content="站上每份数据有多少、最近一次更新是什么时候：赛事与对局、等级分、棋谱、RIF 国际档案。">
<!-- zbx:seo -->
<!-- /zbx:seo -->
<link rel="stylesheet" href="../assets/style.css">
</head>

<body data-nav="杂豫" data-base="../">

<div class="container">

    <div id="site-header"></div>

    <main>

        <header class="article-header">
            <h1 class="article-title">站点数据与更新时间</h1>
            <div class="article-meta">
                <span>栏目：<a href="../zayu.html">杂豫</a></span>
                <span>生成于本机</span>
            </div>
        </header>

        <p class="prif-note">站上的数字分两类：一类跟着比赛录入走（赛事、对局、等级分、
        棋谱），一类从国际连珠联盟那边抓（RIF 的等级分与选手档案）。这一页把两者
        「有多少、最近一次更新是什么时候」摊开，免得对着旧数字犯嘀咕。</p>

        <div class="table-scroll">
            <table class="crosstab">
                <thead><tr>
                    <th>数据</th><th>存在哪</th><th>规模</th><th>最近更新</th><th>怎么更新</th>
                </tr></thead>
                <tbody>
%s
                </tbody>
            </table>
        </div>

        <p class="prif-note">RIF 的两份数据由 GitHub Actions 定时刷新：每周一抓
        <a href="https://rating.renju.net/" target="_blank" rel="noopener">rating.renju.net</a>
        的榜单与已挂档案棋手的详情，每月 1 号再把
        <a href="https://www.renju.net/" target="_blank" rel="noopener">renju.net</a>
        的选手档案（段位、开局偏好）重抓一遍，抓完自动重出页面并提交。
        哪些棋手挂 RIF 档案是人工确认的：<code>python tools/fetch_rif_rating.py --suggest</code>
        会把站内名单里能对上中文名的候选连同地点、分一起列出来。</p>

        <p class="back-link"><a href="../zayu.html">← 返回杂豫</a>
        · <a href="rif.html">RIF 世界等级分榜</a>
        · <a href="rating.html">等级分榜</a>
        · <a href="../index.html">返回首页</a></p>

    </main>

</div>

<script src="../assets/layout.js"></script>

</body>
</html>
""" % body

    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    print('写入 %s（%d 行）' % (OUT, len(rows)))


if __name__ == '__main__':
    main()
