#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
给站内引用的 css / js 打上版本号（?v=<VERSION>），可反复执行。

为什么要做：Pages 的静态文件走 CDN，缓存没过期时用户拿到的仍是上一版的
assets/*.js；升级词库、修脚本以后，旧缓存会把新页面配旧脚本，症状是「功能没变」
或干脆报错。页面里带一个版本号，改过就换 URL，缓存自然失效。

只动 css / js 的 href、src；跳过外链、data:、renju/（第三方构建）与已带 ?v= 的。
版本号取根目录 VERSION，与页脚显示的那个同源。

用法：
    python tools/version_assets.py            # 写入
    python tools/version_assets.py --dry-run  # 只看会改多少处
"""

import argparse
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'node_modules', '__pycache__'}
SKIP_PREFIX = ('renju/', 'http://', 'https://', '//', 'data:', 'blob:', 'mailto:')

RE_REF = re.compile(r'\b(href|src)="([^"]+?\.(?:css|js))(?:\?[^"]*)?"', re.I)


def version():
    with open(os.path.join(ROOT, 'VERSION'), encoding='utf-8') as f:
        return f.read().strip().split('\n')[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    ver = version()
    if not re.fullmatch(r'\d+\.\d+\.\d+', ver):
        raise SystemExit('VERSION 不正常：%r' % ver)

    hits, files = 0, 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if not name.endswith('.html'):
                continue
            path = os.path.join(dirpath, name)
            rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
            with open(path, encoding='utf-8') as f:
                src = f.read()
            out = []
            last = 0
            n = 0
            for m in RE_REF.finditer(src):
                url = m.group(2)
                if url.startswith(SKIP_PREFIX) or rel.startswith(SKIP_PREFIX):
                    continue
                n += 1
                out.append(src[last:m.start()])
                out.append('%s="%s?v=%s"' % (m.group(1), url, ver))
                last = m.end()
            if not n:
                continue
            out.append(src[last:])
            hits += n
            files += 1
            if not a.dry_run:
                with open(path, 'w', encoding='utf-8', newline='\n') as f:
                    f.write(''.join(out))

    print('%s v%s：%d 个页面，%d 处引用' % (
        '预览' if a.dry_run else '已写入', ver, files, hits))
    return 0


if __name__ == '__main__':
    sys.exit(main())
