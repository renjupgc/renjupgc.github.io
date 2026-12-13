#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""仓库体积预算守卫：列出最大的文件，超预算就红灯。

阈值按站点现状定：单文件 60 MB、合计 240 MB。
`data/all_games.csv` 是可再生的中间产物，已移出仓库；规则见 docs/REPO_SIZE.md。

用法：
    python tools/check_size.py
    python tools/check_size.py --total-mb 240 --file-mb 60
"""

import argparse
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {'.git', 'node_modules', '__pycache__', '.pytest_cache'}


def main():
    ap = argparse.ArgumentParser(description='检查仓库体积预算')
    ap.add_argument('--total-mb', type=float, default=240.0, help='合计上限（MB）')
    ap.add_argument('--file-mb', type=float, default=60.0, help='单文件上限（MB）')
    a = ap.parse_args()

    files = []
    for dirpath, dirnames, names in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in names:
            path = os.path.join(dirpath, name)
            if os.path.isfile(path):
                rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
                files.append((os.path.getsize(path), rel))
    files.sort(reverse=True)
    total = sum(s for s, _ in files)
    mb = 1024 * 1024

    print('文件 %d 个，合计 %.1f MB' % (len(files), total / mb))
    for size, rel in files[:10]:
        print('  %8.1f MB  %s' % (size / mb, rel))

    problems = []
    if total > a.total_mb * mb:
        problems.append('合计 %.1f MB 超过 %.1f MB' % (total / mb, a.total_mb))
    for path, size in [(p, s) for s, p in files]:
        if size > a.file_mb * mb:
            problems.append('单文件 %s 为 %.1f MB，超过 %.1f MB' % (path, size / mb, a.file_mb))

    if problems:
        print('\n[体积超限]')
        for p in problems:
            print(' - ' + p)
        return 1
    print('\n[体积预算] 通过')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
