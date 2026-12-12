#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 PWA 应用图标 assets/img/icon-192.png / icon-512.png。

站点没有方形图标（只有 1200×630 的分享图），而 manifest 需要方图。
这里用纯标准库画一遍站标：深色圆角底、赭金棋盘线、中心一子。
不依赖 Pillow，方便在任何一台机器上重跑。

用法：
    python tools/build_pwa_icons.py
"""

import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'assets', 'img')

BG = (0x1e, 0x1b, 0x16)
LINE = (0xc9, 0xa8, 0x6f)
STONE = (0xf0, 0xd7, 0xa6)


def blend(dst, src, a):
    return tuple(int(round(d + (s - d) * a)) for d, s in zip(dst, src))


def render(size, ss=3):
    """返回 size×size 的 RGB 像素；先按 ss 倍超采样再缩小，边缘才不毛。"""
    n = size * ss
    r = n * 0.22                      # 圆角半径
    line_w = max(1.0, n * 0.016)
    stone_r = n * 0.137
    grid = [n * t for t in (0.30, 0.50, 0.70)]
    cx = cy = n / 2.0

    rows = []
    for y in range(n):
        row = bytearray()
        for x in range(n):
            px = x + 0.5
            py = y + 0.5

            # 圆角矩形：算到圆角矩形的距离，边缘外透明
            dx = max(r - px, px - (n - r), 0.0)
            dy = max(r - py, py - (n - r), 0.0)
            if dx * dx + dy * dy > r * r:
                row += bytes((0, 0, 0))
                row.append(0)
                continue

            col = BG

            # 棋盘线
            d = min(min(abs(px - g) for g in grid), min(abs(py - g) for g in grid))
            if d < line_w:
                col = blend(col, LINE, 0.55 * (1 - d / line_w))

            # 中心一子
            ds = math.hypot(px - cx, py - cy)
            if ds < stone_r:
                col = blend(col, STONE, min(1.0, (stone_r - ds) / (line_w * 0.6) + 0.35))

            row += bytes(col)
            row.append(255)
        rows.append(row)

    # 缩小：按 ss×ss 取平均（含 alpha）
    out = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r_acc = g_acc = b_acc = a_acc = 0
            for sy in range(ss):
                src = rows[y * ss + sy]
                base = (x * ss) * 4
                for sx in range(ss):
                    o = base + sx * 4
                    a = src[o + 3]
                    r_acc += src[o] * a
                    g_acc += src[o + 1] * a
                    b_acc += src[o + 2] * a
                    a_acc += a
            if a_acc == 0:
                row += bytes((0, 0, 0, 0))
            else:
                row += bytes((r_acc // a_acc, g_acc // a_acc, b_acc // a_acc,
                              a_acc // (ss * ss)))
        out.append(bytes(row))
    return out


def write_png(path, size, rows):
    raw = b''.join(b'\x00' + r for r in rows)

    def chunk(tag, data):
        body = tag + data
        return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)
    print('wrote %s (%d bytes)' % (path, len(png)))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in (192, 512):
        write_png(os.path.join(OUT_DIR, 'icon-%d.png' % size), size, render(size))


if __name__ == '__main__':
    main()
