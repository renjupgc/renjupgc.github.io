#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成全站搜索索引（文章 + 赛事），供首页搜索框使用。

棋手索引由 build_players.py 另出一份；这里只补文章与赛事。
索引很轻：标题、日期、一句话摘要、类型与地址，不塞正文，
既够搜，也不至于让首页在弱网下多等一个几百 KB 的文件。

用法：
    python tools/build_search_index.py
"""

import glob
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'search-index.js')

TITLE_RE = re.compile(r'<h1[^>]*class=["\'][^"\']*article-title[^"\']*["\'][^>]*>(.*?)</h1>', re.I | re.S)
OG_TITLE_RE = re.compile(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\'](.*?)["\']', re.I | re.S)
DESC_RE = re.compile(r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']', re.I | re.S)
DATE_RE = re.compile(r'<span>\s*(\d{4}[-年]\d{1,2}[-月]\d{1,2})\s*日?\s*</span>')


def plain(value):
    value = re.sub(r'<[^>]+>', ' ', value or '')
    return re.sub(r'\s+', ' ', html.unescape(value)).strip()


def first(pattern, text):
    m = pattern.search(text)
    return plain(m.group(1)) if m else ''


def collect(pattern, kind):
    out = []
    for path in sorted(glob.glob(os.path.join(ROOT, pattern))):
        with open(path, encoding='utf-8') as f:
            src = f.read()
        title = first(TITLE_RE, src) or first(OG_TITLE_RE, src)
        if not title:
            continue
        title = re.sub(r'\s+-\s+连珠杂箱$', '', title)
        desc = first(DESC_RE, src)
        date = DATE_RE.search(src)
        out.append({
            't': title,
            'd': desc,
            'u': os.path.relpath(path, ROOT).replace(os.sep, '/'),
            'k': kind,
            'y': date.group(1) if date else ''
        })
    return out


def main():
    entries = collect('posts/*.html', '文章') + collect('zayu/t*.html', '赛事')
    entries.sort(key=lambda e: e['y'], reverse=True)
    payload = json.dumps(entries, ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* 由 tools/build_search_index.py 生成：文章与赛事的轻量搜索索引。 */\n')
        f.write('window.ZBX_SEARCH_DOCS=' + payload + ';\n')
    print('生成 %s：%d 条（文章与赛事）' % (os.path.relpath(OUT, ROOT), len(entries)))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
