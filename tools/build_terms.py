#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成 zaji/terms.html：五子棋术语中英文对照表。

数据源只有一个：data/english/renju_terms.json（与连珠英语词库同一份，
官方九章在前、站内补充在后）。改词条只改那份 JSON，再跑这个脚本。

用法：
    python tools/build_terms.py
"""

import datetime
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'english', 'renju_terms.json')
OUT = os.path.join(ROOT, 'zaji', 'terms.html')

SECTIONS = [
    ('一', '项目名称与组织机构'),
    ('二', '棋具术语与基本概念'),
    ('三', '棋型与禁手'),
    ('四', '开局类型与开局规则'),
    ('五', '对局与终局'),
    ('六', '用时与棋钟'),
    ('七', '赛事名称'),
    ('八', '赛制与报名'),
    ('九', '名次与等级分'),
]

TAGS = ['项目', '棋具', '棋型', '开局', '对局', '用时', '赛事', '赛制', '名次']

TITLE = '五子棋术语中英文对照表'
DESC = ('五子棋术语中英文对照表：133 条官方术语按项目组织、棋具、棋型与禁手、开局、'
        '对局与终局、用时、赛事、赛制、名次九章排列，中英对照带释义与备注，可搜索、可按章跳转。')
LEAD = '九章 133 条照《五子棋术语中英文对照表（征求意见稿）》录入，另附站内补充；可搜可跳章。'


def esc(s):
    return html.escape(str(s), quote=True)


def table(rows, extra_cls=''):
    out = ['<div class="table-scroll"><table class="crosstab term%s">' % extra_cls,
           '<thead><tr><th class="t-en">英文</th><th class="t-zh">中文</th>'
           '<th class="t-note">备注</th></tr></thead><tbody>']
    for r in rows:
        note = r.get('note') or ''
        out.append(
            '<tr data-k="%s">'
            '<td class="t-en"><b>%s</b>%s</td>'
            '<td class="t-zh">%s</td>'
            '<td class="t-note%s">%s</td>'
            '</tr>' % (
                esc((r['w'] + ' ' + r['zh'] + ' ' + note).lower()),
                esc(r['w']),
                ('<i class="t-ph">%s</i>' % esc(r['ph'])) if r.get('ph') else '',
                esc(r['zh']),
                '' if note else ' is-blank',
                esc(note) if note else '—'))
    out.append('</tbody></table></div>')
    return '\n'.join(out)


def main():
    rows = json.load(open(SRC, encoding='utf-8'))
    official = [r for r in rows if r.get('off')]
    extra = [r for r in rows if not r.get('off')]

    body = []
    for num, name in SECTIONS:
        part = [r for r in official if r.get('sec', '').startswith(num + '、')]
        if not part:
            continue
        body.append('<section class="term-sec" id="s%s">' % num)
        body.append('    <h2><span class="term-no">%s</span>%s'
                    '<small>%d 条</small></h2>' % (num, name, len(part)))
        body.append(table(part))
        body.append('</section>')

    if extra:
        body.append('<section class="term-sec" id="sx">')
        body.append('    <h2><span class="term-no">补</span>站内补充术语<small>%d 条</small></h2>'
                    % len(extra))
        body.append('    <p class="term-lead">官方表未收、但在本站赛事页与工具里直接用到的说法。</p>')
        for tag in TAGS:
            part = [r for r in extra if r['tag'] == tag]
            if not part:
                continue
            body.append('    <h3 class="term-sub">%s<small>%d 条</small></h3>' % (tag, len(part)))
            body.append(table(part))
        body.append('</section>')

    chips = ''.join('<a href="#s%s">%s</a>' % (num, name.split('与')[0].replace('术语', '').replace('名称', '')
                                                .replace('类型', '').replace('规则', '')[:6])
                    for num, name in SECTIONS)
    chips += '<a href="#sx">补充</a>'

    doc = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} - 连珠杂箱</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#f6f2e9">
<link rel="stylesheet" href="../assets/style.css">
<style>
/* 术语表专用：三列表格放宽一点，词条不折行 */
.term td {{ vertical-align: top; }}
.term .t-en {{ font-family: var(--mono); font-size: 13px; color: var(--ink); }}
.term .t-en b {{ font-weight: 600; }}
.term .t-ph {{ margin-left: 8px; font-style: normal; color: var(--faint); font-size: 11.5px; }}
.term .t-zh {{ white-space: normal; min-width: 8em; }}
.term .t-note {{ white-space: normal; color: var(--muted); font-size: 12.5px; line-height: 1.6; }}
.term .t-note.is-blank {{ color: var(--line); }}
.term-sec:first-of-type {{ margin-top: 8px; }}
.term-no {{ display: inline-block; margin-right: 8px; padding: 1px 7px; border-radius: 6px;
    background: var(--gold-tint); color: var(--gold-deep); font-family: var(--sans); font-size: 12px; }}
.term-sub {{ margin: 22px 0 2px; font-size: 14px; color: var(--ink-3); }}
.term-lead {{ margin: 4px 0 8px; font-size: 13.5px; color: var(--muted); }}
.term-bar {{ display: flex; flex-wrap: wrap; gap: 8px;
    align-items: center; margin: 10px 0 4px; padding: 10px 0; }}
.term-sec, .term-sub {{ scroll-margin-top: 70px; }}
.term-bar input {{ flex: 1 1 200px; min-width: 160px; padding: 9px 12px; border-radius: 9px;
    border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit; }}
.term-bar input:focus {{ outline: none; border-color: var(--gold); }}
.term-count {{ font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; }}
.term-chips {{ display: flex; flex-wrap: wrap; gap: 6px; }}
.term-chips a {{ padding: 5px 10px; border-radius: 999px; border: 1px solid var(--line);
    background: var(--surface); color: var(--ink-3); font-size: 12.5px; text-decoration: none; }}
.term-chips a:hover {{ border-color: var(--gold); color: var(--gold-deep); }}
.term-empty {{ margin: 10px 0; font-size: 13.5px; color: var(--muted); }}
.term-sec.is-hidden, .term-sub.is-hidden {{ display: none; }}
@media (max-width: 640px) {{
    .term-sec .table-scroll {{ border: 0; background: transparent; margin: 12px 0 4px; }}
    table.term, table.term tbody, table.term tr, table.term td {{ display: block; }}
    table.term thead {{ display: none; }}
    table.term tr {{ padding: 8px 0 9px; border-bottom: 1px solid var(--line-soft); }}
    table.term td {{ border: 0; padding: 0; white-space: normal; }}
    table.term td.t-en {{ font-size: 13px; }}
    table.term td.t-zh {{ margin-top: 2px; font-size: 13px; color: var(--ink-2); }}
    table.term td.t-note {{ margin-top: 3px; font-size: 12px; color: var(--muted); }}
    table.term td.t-note.is-blank {{ display: none; }}
    table.term tr:hover td {{ background: transparent; }}
}}
</style>
</head>

<body data-nav="杂技" data-base="../">

<div class="container">

    <div id="site-header"></div>

    <main>

        <header class="page-head">
            <p class="eyebrow">杂技</p>
            <h1 class="page-title">{title}</h1>
            <p class="page-desc">{lead}</p>
        </header>

        <div class="term-bar">
            <input id="term-q" type="search" placeholder="搜英文或中文：renju / 禁手 / 五手两打" autocomplete="off">
            <span class="term-count" id="term-count">{n} 条</span>
            <nav class="term-chips" aria-label="按章跳转">{chips}</nav>
        </div>

{body}

        <p class="term-empty" id="term-empty" hidden>没有匹配的条目。</p>

        <p class="page-foot">官方九章照《五子棋术语中英文对照表（征求意见稿）》原文录入，备注照录。
            同一份数据也做成了<a href="english.html">连珠英语</a>的背词卡。</p>

    </main>

</div>

<script src="../assets/layout.js"></script>
<script>
(function () {{
    var q = document.getElementById('term-q');
    var cnt = document.getElementById('term-count');
    var empty = document.getElementById('term-empty');
    var rows = [].slice.call(document.querySelectorAll('tr[data-k]'));
    var secs = [].slice.call(document.querySelectorAll('.term-sec'));
    var subs = [].slice.call(document.querySelectorAll('.term-sub'));
    var total = rows.length;
    var timer = 0;

    function apply() {{
        var v = q.value.trim().toLowerCase();
        var hit = 0;
        rows.forEach(function (tr) {{
            var ok = !v || tr.getAttribute('data-k').indexOf(v) > -1;
            tr.hidden = !ok;
            if (ok) {{ hit += 1; }}
        }});
        /* 分段与分组标题跟着结果一起收起，不留空壳 */
        secs.forEach(function (sec) {{
            var any = [].slice.call(sec.querySelectorAll('tr[data-k]')).some(function (tr) {{ return !tr.hidden; }});
            sec.classList.toggle('is-hidden', !any);
        }});
        subs.forEach(function (h) {{
            var t = h.nextElementSibling;
            var any = t && [].slice.call(t.querySelectorAll('tr[data-k]')).some(function (tr) {{ return !tr.hidden; }});
            h.classList.toggle('is-hidden', !any);
        }});
        cnt.textContent = (v ? hit + ' / ' + total : total + '') + ' 条';
        empty.hidden = !(v && !hit);
    }}

    q.addEventListener('input', function () {{
        window.clearTimeout(timer);
        timer = window.setTimeout(apply, 90);
    }});
    q.addEventListener('keydown', function (e) {{
        if (e.key === 'Escape') {{ q.value = ''; apply(); }}
    }});
    apply();
}})();
</script>

</body>
</html>
'''.format(title=esc(TITLE), desc=esc(DESC), lead=esc(LEAD), n=len(rows), chips=chips,
           body='\n'.join('        ' + line for line in body))

    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(doc)
    print('术语表 %d 条（官方 %d，补充 %d）-> %s（%.1f KB）' % (
        len(rows), len(official), len(extra), os.path.relpath(OUT, ROOT),
        os.path.getsize(OUT) / 1024))


if __name__ == '__main__':
    main()
