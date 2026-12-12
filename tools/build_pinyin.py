#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给公开名单里的棋手名生成拼音，写进 data/player_pinyin.json。

    python tools/build_pinyin.py

搜索框里打「panguanchen」或「pgc」都能找到潘冠臣——名字是汉字，光靠字面匹配，
打拼音的人得先切输入法。生成结果随仓库提交，所以日常构建并不需要这个脚本，
只有新增棋手、想补拼音时才跑一次；它依赖 pypinyin：

    pip install pypinyin

文件格式：{"潘冠臣": ["panguanchen", "pgc"], ...}
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, 'data', 'public_players.txt')
OUT = os.path.join(ROOT, 'data', 'player_pinyin.json')


def main():
    try:
        from pypinyin import lazy_pinyin, Style
    except ImportError:
        sys.exit('！ 需要 pypinyin：pip install pypinyin')

    if not os.path.exists(PUBLIC):
        sys.exit('！ 缺 %s' % PUBLIC)
    with open(PUBLIC, encoding='utf-8') as f:
        names = [ln.strip() for ln in f if ln.strip() and not ln.startswith('#')]

    out = {}
    for n in names:
        # 「李丹（洛阳）」这类带括号的，括号里的字不参与匹配
        base = re.sub(r'[（(].*?[)）]', '', n)
        full = ''.join(lazy_pinyin(base)).lower()
        ini = ''.join(lazy_pinyin(base, style=Style.FIRST_LETTER)).lower()
        full = re.sub(r'[^a-z0-9]', '', full)
        ini = re.sub(r'[^a-z0-9]', '', ini)
        if full:
            out[n] = [full, ini]

    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=0, sort_keys=True)
        f.write('\n')
    print('写入 %s：%d 人' % (OUT, len(out)))


if __name__ == '__main__':
    main()
