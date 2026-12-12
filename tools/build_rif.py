#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 RIF 世界等级分榜：zayu/rif.html 与它读的数据 assets/rif-ranking.js。

    python tools/build_rif.py

数据来自 data/rif_ranking.json（tools/fetch_rif_rating.py --list 的产物）。
页面默认先把「世界前 100」直接写进 HTML（不靠脚本也能看、能被搜索引擎抓到），
脚本接管之后才按搜索词与筛选重排。站内已经挂上档案的棋手（data/rif_links.json
且在公开名单里）多带一个站内主页链接。
"""

import json
import os
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RANKING = os.path.join(ROOT, 'data', 'rif_ranking.json')
LINKS = os.path.join(ROOT, 'data', 'rif_links.json')
PUBLIC = os.path.join(ROOT, 'data', 'public_players.txt')
OUT_JS = os.path.join(ROOT, 'assets', 'rif-ranking.js')
OUT_HTML = os.path.join(ROOT, 'zayu', 'rif.html')

# RIF 榜单上的国家 / 地区原文 → 页面上的中文称呼
COUNTRY = {
    'China': '中国',
    'Macao, China': '中国澳门',
    'Hong Kong, China': '中国香港',
    'Chinese Taipei': '中国台北',
    'Russian Renju Association': '俄罗斯',
    'Japan': '日本',
    'Estonia': '爱沙尼亚',
    'Republic of Korea': '韩国',
    'Armenia': '亚美尼亚',
    'Ukraine': '乌克兰',
    'Sweden': '瑞典',
    'Czechia': '捷克',
    'Greece': '希腊',
    'Poland': '波兰',
    'Türkiye': '土耳其',
    'Uzbekistan': '乌兹别克斯坦',
    'Finland': '芬兰',
    'Malaysia': '马来西亚',
    'Kazakhstan': '哈萨克斯坦',
    'Georgia': '格鲁吉亚',
    'Latvia': '拉脱维亚',
    'Netherlands': '荷兰',
}

PAGE_CSS = """
/* RIF 榜页专用：控件与表格。全站样式不动。 */
.rif-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin: 22px 0 14px;
}
.rif-q {
    flex: 1 1 220px;
    min-width: 0;
    padding: 9px 12px;
    font-family: var(--sans);
    font-size: 14px;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
}
.rif-q:focus {
    outline: none;
    border-color: var(--gold);
}
.rif-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
.rif-tabs button {
    padding: 7px 12px;
    font-family: var(--sans);
    font-size: 12.5px;
    color: var(--ink-3);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 999px;
    cursor: pointer;
}
.rif-tabs button:hover {
    color: var(--ink);
    border-color: var(--gold);
}
.rif-tabs button.is-on {
    color: #ffffff;
    background: var(--gold-deep);
    border-color: var(--gold-deep);
}
.rif-country {
    padding: 8px 10px;
    font-family: var(--sans);
    font-size: 13px;
    color: var(--ink-2);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
}
.rif-count {
    font-family: var(--sans);
    font-size: 12.5px;
    color: var(--muted);
}
table.rif-rank {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.6;
    font-variant-numeric: tabular-nums;
}
table.rif-rank th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 9px 10px;
    font-family: var(--sans);
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    text-align: left;
    background: var(--paper);
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
}
table.rif-rank td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--line-soft);
    color: var(--ink-2);
    vertical-align: baseline;
}
table.rif-rank td.rr-rank {
    width: 62px;
    font-family: var(--sans);
    font-size: 12.5px;
    color: var(--muted);
}
table.rif-rank td.rr-pt {
    font-weight: 600;
    color: var(--ink);
}
table.rif-rank td.rr-num {
    color: var(--muted);
    font-size: 12.5px;
}
table.rif-rank .rr-name a {
    color: var(--ink);
    text-decoration: none;
    border-bottom: 1px solid transparent;
}
table.rif-rank .rr-name a:hover {
    color: var(--gold-deep);
    border-bottom-color: var(--gold-deep);
}
table.rif-rank .rr-native {
    margin-left: 6px;
    font-size: 13px;
    color: var(--muted);
}
table.rif-rank .rr-site {
    display: inline-block;
    margin-left: 8px;
    padding: 0 7px;
    font-family: var(--sans);
    font-size: 11px;
    line-height: 1.7;
    color: var(--gold-deep);
    background: var(--gold-tint);
    border-radius: 999px;
    text-decoration: none;
}
table.rif-rank .rr-site:hover {
    color: #ffffff;
    background: var(--gold-deep);
}
.rif-foot {
    margin: 18px 0 0;
    font-size: 12.5px;
    line-height: 1.9;
    color: var(--muted);
}
@media (max-width: 620px) {
    table.rif-rank th,
    table.rif-rank td {
        padding: 7px 6px;
    }
    .rr-hide-sm {
        display: none;
    }
}
"""


def esc(s):
    return (str(s).replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))


def load(path, default):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def row_html(p):
    rank, pid, en, native, rating, std, gy1, country, country_zh, by, site = p
    name = '<a href="https://www.renju.net/people/%s/" target="_blank" ' \
           'rel="noopener">%s</a>' % (esc(pid), esc(en))
    if native:
        name += '<span class="rr-native">%s</span>' % esc(native)
    if site:
        name += '<a class="rr-site" href="%s">站内主页</a>' % esc(site)
    return ('                <tr><td class="rr-rank">%d</td>'
            '<td class="rr-name">%s</td>'
            '<td class="rr-pt">%.2f</td>'
            '<td class="rr-num rr-hide-sm">%s</td>'
            '<td class="rr-num rr-hide-sm">%d</td>'
            '<td class="rr-num">%s</td>'
            '<td class="rr-num rr-hide-sm">%s</td></tr>'
            % (rank, name, rating,
               ('±%.0f' % std) if std else '—',
               gy1 or 0,
               esc(country_zh or country),
               esc(by) or '—'))


def main():
    db = load(RANKING, {})
    rows = db.get('players') or []
    links = load(LINKS, {}).get('links') or {}
    public = set()
    if os.path.exists(PUBLIC):
        with open(PUBLIC, encoding='utf-8') as f:
            public = {ln.strip() for ln in f if ln.strip() and not ln.startswith('#')}
    by_id = {v['id']: k for k, v in links.items() if k in public}

    out = []
    for r in rows:
        name = by_id.get(r['id'])
        out.append([
            r['rank'], r['id'], r['en'], r.get('native') or '',
            r['rating'], r.get('std'), r.get('gy1'),
            r['country'], COUNTRY.get(r['country'], r['country']),
            r.get('by') or '',
            ('p/%s.html' % quote(name)) if name else '',
        ])

    fetched = db.get('fetched') or ''
    with open(OUT_JS, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* 由 tools/build_rif.py 生成：RIF 世界等级分榜（rating.renju.net）。\n'
                '   每行：[名次, 编号, 英文名, 中文名, 等级分, 标准差, 近一年局数, '
                '国家或地区原文, 中文称呼, 出生年, 站内主页] */\n')
        f.write('window.ZBX_RIF = ' + json.dumps({
            'source': db.get('source') or 'https://rating.renju.net',
            'fetched': fetched,
            'players': out,
        }, ensure_ascii=False, separators=(',', ':')) + ';\n')

    top = out[:100]
    body = '\n'.join(row_html(p) for p in top)
    html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>RIF 世界等级分榜 - 杂豫 - 连珠杂箱</title>
<meta name="description" content="国际连珠联盟（RIF）的世界等级分榜：全世界在榜棋手的名次、等级分与近一年局数，中国棋手可按中文名检索。">
<!-- zbx:seo -->
<!-- /zbx:seo -->
<link rel="stylesheet" href="../assets/style.css">
<style>%s</style>
</head>

<body data-nav="杂豫" data-base="../">

<div class="container">

    <div id="site-header"></div>

    <main>

        <header class="article-header">
            <h1 class="article-title">RIF 世界等级分榜</h1>
            <div class="article-meta">
                <span>栏目：<a href="../zayu.html">杂豫</a></span>
                <span>%s 抓取</span>
            </div>
        </header>

        <p class="prif-note">这份是国际连珠联盟（RIF）自己的一套分：rating.renju.net 用
        Whole-History Rating 算法给所有下过等级赛的人算分，名次是全世界在榜棋手一起排的。
        它与本站的 <a href="rating.html">河南高校爱好者等级分</a> 是两套算法、两个口径，
        不能直接比大小。表里带「站内主页」的棋手，本站有他的个人页，点进去能看他逐轮的
        国际赛事记录。</p>

        <div class="rif-controls">
            <input class="rif-q" id="rif-q" type="search" placeholder="搜英文名、中文名或 RIF 编号" aria-label="搜索棋手">
            <div class="rif-tabs" id="rif-tabs" role="group" aria-label="显示范围">
                <button type="button" data-view="top" class="is-on">世界前 100</button>
                <button type="button" data-view="china">中国棋手</button>
                <button type="button" data-view="site">站内棋手</button>
                <button type="button" data-view="all">全部</button>
            </div>
            <select class="rif-country" id="rif-country" aria-label="按国家或地区筛选">
                <option value="">全部国家和地区</option>
            </select>
            <span class="rif-count" id="rif-count"></span>
        </div>

        <div class="table-scroll">
            <table class="rif-rank">
                <thead><tr>
                    <th>名次</th><th>棋手</th><th>等级分</th>
                    <th class="rr-hide-sm">标准差</th><th class="rr-hide-sm">近一年</th>
                    <th>国家或地区</th><th class="rr-hide-sm">出生年</th>
                </tr></thead>
                <tbody id="rif-body">
%s
                </tbody>
            </table>
        </div>

        <p class="rif-foot">数据抓取自 <a href="https://rating.renju.net/" target="_blank"
        rel="noopener">rating.renju.net</a>（%s），由 <code>tools/fetch_rif_rating.py</code>
        定时更新。「近一年」是这位棋手最近一年在 RIF 登记的局数；标准差越大，说明他的分
        越「新」、越不确定。</p>

        <p class="back-link"><a href="../zayu.html">← 返回杂豫</a>
        · <a href="rating.html">等级分榜</a>
        · <a href="../index.html">返回首页</a></p>

    </main>

</div>

<script src="../assets/layout.js"></script>
<script src="../assets/rif-ranking.js"></script>
<script src="../assets/rif-page.js"></script>
<script>
/* 站内无刷新换页时外链脚本不会重跑，这里再叫一次；boot() 自带守卫 */
if (window.ZBX_RIF_PAGE) { window.ZBX_RIF_PAGE.boot(); }
</script>

</body>
</html>
""" % (PAGE_CSS, esc(fetched or '—'), body, esc(fetched or '—'))

    with open(OUT_HTML, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)

    print('写入 %s（%d 人，%d 人有站内主页）与 %s'
          % (OUT_JS, len(out), sum(1 for x in out if x[10]), OUT_HTML))


if __name__ == '__main__':
    main()
