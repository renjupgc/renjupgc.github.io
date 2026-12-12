#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
从五子棋赛事备份库（whr_backup_*.db）中抽取「赛事表」与「对局表」，生成：

    data/renju.db      新的 SQLite 数据库（tournaments / matches / ratings 三张表）
    zayu.html          杂豫栏目页：赛事列表 + 等级分横幅
    zayu/t{id}.html    每场赛事的独立页面：赛事信息 + 成绩表（逐轮对手 / 积分 / 名次）
    zayu/rating.html   河南高校爱好者等级分表（WHR 算法预先计算）

等级分表里的姓名会链到各自的个人主页 zayu/p/<姓名>.html，
那些页面由 tools/build_players.py 从 data/renju.db 生成，与本脚本互不覆盖。

用法：
    python tools/build_zayu.py <源数据库路径>
    python tools/build_zayu.py --rebuild     # 无源库时：按 data/renju.db 重出页面

依赖：等级分计算需要 whr 库（pip install whr），未安装时跳过等级分部分。

注：zayu.html 与 zayu/ 下的页面均为脚本生成，手工修改会在下次生成时被覆盖。
    --rebuild 不重算等级分，只重新套用 data/manual.db 的手工覆盖（赛事改名、
    对局改写）并重出页面，同时把覆盖结果写回 data/renju.db。
"""

import collections
import datetime
import html
import math
import os
import re
import sqlite3
import sys
from urllib.parse import quote

# 棋谱：哪些对局有谱、谱在第几手，都由 tools/build_qipu.py 从 board_record 里核出来
try:
    from build_qipu import load_games as _load_qipu
except Exception:                       # 单独拷走本脚本时当作没有棋谱
    _load_qipu = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DB_OUT = os.path.join(ROOT, 'data', 'renju.db')
# 手工增补库：源备份库只读，赛后补录的赛事/对局与「不收录」名单都存在这里
MANUAL_DB = os.path.join(ROOT, 'data', 'manual.db')
LIST_OUT = os.path.join(ROOT, 'zayu.html')
DETAIL_DIR = os.path.join(ROOT, 'zayu')
RATING_OUT = os.path.join(DETAIL_DIR, 'rating.html')
# 可公开的棋手名单：名册外的人不出个人主页，姓名也就不做内链
PUBLIC_FILE = os.path.join(ROOT, 'data', 'public_players.txt')
# 不计入等级分的赛事（非公开进行）：公示表与时光机都读这一份，两侧口径保持一致
UNRATED_FILE = os.path.join(ROOT, 'data', 'rating_excluded.txt')
# 成人（非高校）棋手名单：照算等级分，但不进「河南高校爱好者等级分」榜单，只给预估名次
ADULT_FILE = os.path.join(ROOT, 'data', 'adult_players.txt')

# 等级分参数：沿用 WHR 公开实现（renjurating）的取值
RATING_W2 = 19.3          # 等级分随时间的波动幅度
RATING_VIRTUAL = 2        # 首日附加两个虚拟和棋
RATING_BASE = 2000.0      # 输出基准分

# 种子先验：data/rating_seed.txt 里列出的人，先验中心从 2000 换成人判的实力分。
# 权重取两个约束里的较小值：一是贝叶斯精度（对局越多，数据的精度越高，种子自动让位），
# 二是场次退场（满 RATING_SEED_EVENTS 场先验归零）——单个周末的七局棋再怎么全胜，
# 也只是一场的证据；而「一场就定死、打到第 5 场突然跳一格」又太生硬，
# 所以按场次线性退场，每多一场先验就软两成，不留断点。
RATING_SEED_FILE = os.path.join(ROOT, 'data', 'rating_seed.txt')
RATING_SEED_SD = 80.0     # 种子分的可信度（分）：60 更硬，120 更软
RATING_SEED_EVENTS = 5    # 打满这么多场，先验完全退场，只认对局

# 久未参赛的衰减：满一年开始，按周衰减，最多累计到 730 天；
# 只参加过一次比赛的棋手，满半年就开始衰减
RATING_DECAY_AFTER = 365
RATING_DECAY_AFTER_SINGLE = 180
RATING_DECAY_CAP = 730
RATING_DECAY_RATE = 0.9995

# 高校棋手「上次参赛早于这一天」的，入榜要两场比赛：一别经年，只凭一场旧成绩
# 就上榜单没有说服力。成人（非高校）不走这条，也不衰减。
RATING_STALE_BEFORE = datetime.date(2023, 12, 1)
RATING_STALE_EVENTS = 2

BYE = '轮空'

# winner 编码 -> (假先得点, 假后得点)；f 表示该方弃权
SCORE = {
    '1': (1.0, 0.0),
    '0': (0.0, 1.0),
    '0.5': (0.5, 0.5),
    '0f': (1.0, 0.0),   # 假后弃权，假先胜
    'f0': (0.0, 1.0),   # 假先弃权，假后胜
    'ff': (0.0, 0.0),   # 双方弃权
    None: (0.0, 0.0),
    '': (0.0, 0.0),
}

# winner 编码 -> (假先结果, 假后结果)，用于落库
RESULT = {
    '1': ('1-0', '0-1'),
    '0': ('0-1', '1-0'),
    '0.5': ('½-½', '½-½'),
    '0f': ('+-', '-+'),
    'f0': ('-+', '+-'),
    'ff': ('--', '--'),
}

SYM = {
    'win': '1', 'loss': '0', 'draw': '½',
    # 弃权按普通胜负显示（对手 1、本人 0），弃权与否只在等级分里体现
    'fwin': '1', 'floss': '0', 'double': '0', 'unknown': '·',
}


def esc(s):
    return html.escape(str(s or ''), quote=True)


# 一场比赛按组别拆成多条赛事记录时，各条 name 相同、只有 group_name 不同。
# 标题、页面 title、列表条目都要补上组别，否则十来个页面叫同一个名字。
DUP_NAMES = set()


def mark_dup_names(ts):
    """记下名字重复的赛事名，供 event_title() 判组别。"""
    seen = {}
    for t in ts:
        n = t['name'] or ''
        seen[n] = seen.get(n, 0) + 1
    DUP_NAMES.clear()
    DUP_NAMES.update(n for n, c in seen.items() if c > 1 and n)


def event_title(t):
    """详情页标题：同名赛事补上组别，其余照原名。"""
    name = t['name'] or ''
    g = t['group_name'] or ''
    if g and name in DUP_NAMES:
        return '%s · %s' % (name, g)
    return name


def player_href(name):
    """棋手个人主页的内链（页面由 tools/build_players.py 生成）。"""
    return 'p/%s.html' % quote(name)


_PUBLIC_NAMES = None


def public_names():
    """可公开的棋手名单（data/public_players.txt），由 build_players 出页时遵循。

    名单之外的棋手仍然出现在成绩表里——那是赛事记录——但不单独立页，
    姓名也就不该是链接，免得点出一个不存在的地址。
    """
    global _PUBLIC_NAMES
    if _PUBLIC_NAMES is None:
        try:
            with open(PUBLIC_FILE, encoding='utf-8') as f:
                _PUBLIC_NAMES = {ln.strip() for ln in f
                                 if ln.strip() and not ln.startswith('#')}
        except FileNotFoundError:
            _PUBLIC_NAMES = set()
    return _PUBLIC_NAMES


def name_cell(name, players):
    """成绩表里的姓名格：有个人主页的做成内链，没有的保持纯文本。"""
    txt = esc(name)
    if name in players and name in public_names():
        return '<a href="%s">%s</a>' % (player_href(name), txt)
    return txt


def fmt(x):
    """6.0 -> 6，6.5 -> 6.5"""
    return ('%g' % x)


HEAD = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="{desc}">
<!-- zbx:seo -->
<link rel="canonical" href="{canon}">
<meta property="og:site_name" content="连珠杂箱">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{canon}">
<meta property="og:locale" content="zh_CN">
<meta property="og:image" content="https://renjupgc.github.io/assets/img/og-cover.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="https://renjupgc.github.io/assets/img/og-cover.png">
<!-- /zbx:seo -->
<link rel="stylesheet" href="{base}assets/style.css">
</head>

<body data-nav="杂豫"{base_attr}>

<div class="container">

    <div id="site-header"></div>

    <main>
{body}
    </main>

</div>

<script src="{base}assets/layout.js"></script>

</body>
</html>
'''

FOOT = '        <p class="back-link"><a href="{back}">← 返回杂豫</a> · <a href="{home}">返回首页</a></p>'


SITE = 'https://renjupgc.github.io'


def render_head(**kw):
    """HEAD.format 的包装：canonical 漏传时退回站首页，不至于整个生成流程报错。"""
    kw.setdefault('canon', SITE + '/')
    return HEAD.format(**kw)


# ---------------------------------------------------------------- 数据读取

def region_text(raw):
    """把「河南省,开封市,」这类地区字段整理成「河南省 开封市」。"""
    parts = [x.strip() for x in (raw or '').split(',')]
    return ' '.join(x for x in parts if x)


def opt_rows(conn, sql):
    """读可选表：老版本 manual.db 里可能还没有这些表。"""
    try:
        return [dict(r) for r in conn.execute(sql)]
    except sqlite3.OperationalError:
        return []


def read_manual():
    """读手工增补库 data/manual.db。

    源备份库当作只读原件，赛后补录与排除名单都写在这个库里：
      hidden_tournaments  不收录的赛事（按名称）
      tournaments_extra   新增赛事
      matches_extra       新增对局（winner 编码与源库一致：1 / 0 / 0.5 / f0 / 0f / ff）
      forfeit_players     弃权名单，这些棋手的所有对局都记本人弃权负
      tournament_renames  赛事改名（源库里的名称有误时在这里覆盖）
      match_rules         对局改写规则，在弃权名单之后套用（优先级更高）
    """
    if not os.path.exists(MANUAL_DB):
        return [], [], set(), set(), [], {}
    m = sqlite3.connect(MANUAL_DB)
    m.row_factory = sqlite3.Row
    extra_t = [dict(r) for r in m.execute('SELECT * FROM tournaments_extra')]
    extra_m = [dict(r) for r in m.execute('SELECT * FROM matches_extra')]
    hidden = {r['name'] for r in m.execute('SELECT name FROM hidden_tournaments')}
    forfeit = {r['name'] for r in m.execute('SELECT name FROM forfeit_players')}
    rules = opt_rows(m, 'SELECT * FROM match_rules')
    renames = {r['old_name']: r['new_name']
               for r in opt_rows(m, 'SELECT * FROM tournament_renames')}
    m.close()
    return extra_t, extra_m, hidden, forfeit, rules, renames


def apply_overrides(ts, ms, rules, renames):
    """套用手工覆盖：赛事改名 + 按规则改写对局结果。

    规则形如「某赛事里，凡 subject 的对局，除与 except_players 中的对手外，
    一律改记为 winner/result」——用来纠正整批漏记、误记的成绩。
    """
    for t in ts:
        new = renames.get((t['name'] or '').strip())
        if new:
            t['name'] = new

    for rule in rules:
        subj = (rule['subject'] or '').strip()
        except_ = {x.strip() for x in (rule['except_players'] or '').split(',')
                   if x.strip()}
        for m in ms:
            if m['tournament_id'] != rule['tournament_id']:
                continue
            p1, p2 = m['player1'], m['player2']
            if p1 in (None, '') or p2 in (None, '') or BYE in (p1, p2):
                continue
            if subj == p1:
                opp = p2
            elif subj == p2:
                opp = p1
            else:
                continue
            if opp in except_:
                continue
            m['winner'] = rule['winner']
            if rule['result']:
                m['result'] = rule['result']


def fetch(src):
    s = sqlite3.connect(src)
    s.row_factory = sqlite3.Row
    extra_t, extra_m, hidden, forfeit, rules, renames = read_manual()
    ts = [dict(r) for r in s.execute('SELECT * FROM tournaments WHERE is_public = 1')
          if (r['name'] or '').strip() not in hidden]
    ts += [dict(r) for r in extra_t if (r['name'] or '').strip() not in hidden]
    ts.sort(key=lambda t: ((t['date'] or ''), t['id']), reverse=True)
    ids = [t['id'] for t in ts]
    ph = ','.join('?' * len(ids))
    ms = [dict(r) for r in s.execute(
        'SELECT * FROM matches WHERE tournament_id IN (%s) '
        'ORDER BY tournament_id, round, board_number, id' % ph, ids)]
    kept = set(ids)
    ms += [dict(r) for r in extra_m if r['tournament_id'] in kept]
    ms.sort(key=lambda m: (m['tournament_id'], m['round'] or 0,
                           m['board_number'] or 0, m['id']))
    # 弃权名单：这些棋手的所有对局都改记为本人弃权负
    for m in ms:
        p1, p2 = m['player1'], m['player2']
        if p1 in (None, '') or p2 in (None, '') or BYE in (p1, p2):
            continue
        a, b = p1 in forfeit, p2 in forfeit
        if a and b:
            m['winner'] = 'ff'
        elif a:
            m['winner'] = 'f0'
        elif b:
            m['winner'] = '0f'
    # 手工覆盖（改名、按规则改写对局）放在弃权名单之后，规则优先
    apply_overrides(ts, ms, rules, renames)
    idmap = {r['name']: r['id'] for r in s.execute('SELECT name, id FROM players')}
    unis = {r['name']: (r['university'] or '').strip()
            for r in s.execute('SELECT name, university FROM players')}
    regions = {r['name']: region_text(r['region'])
               for r in s.execute('SELECT name, region FROM players')}
    s.close()
    return ts, ms, idmap, unis, regions


def write_db(ts, ms, ratings=None):
    os.makedirs(os.path.dirname(DB_OUT), exist_ok=True)
    if os.path.exists(DB_OUT):
        os.remove(DB_OUT)
    d = sqlite3.connect(DB_OUT)
    d.executescript("""
    CREATE TABLE tournaments (
        id            INTEGER PRIMARY KEY,
        name          TEXT NOT NULL,
        date          TEXT,
        organizer     TEXT,
        rules         TEXT,
        time_limit    TEXT,
        chief_arbiter TEXT,
        participants  TEXT,
        description   TEXT
    );
    CREATE TABLE matches (
        id            INTEGER PRIMARY KEY,
        tournament_id INTEGER NOT NULL REFERENCES tournaments(id),
        round         INTEGER,
        board_number  INTEGER,
        player1       TEXT,
        player2       TEXT,
        winner        TEXT,
        result        TEXT,
        date          TEXT,
        board_record  TEXT,
        swap_sequence TEXT,
        five_a        TEXT
    );
    CREATE INDEX idx_matches_tournament ON matches(tournament_id, round, board_number);
    CREATE TABLE ratings (
        name       TEXT PRIMARY KEY,
        region     TEXT,
        university TEXT,
        rating     REAL,
        games      INTEGER,
        wins       INTEGER,
        draws      INTEGER,
        losses     INTEGER,
        rank       INTEGER,
        as_of      TEXT,
        college    INTEGER DEFAULT 1,
        est_rank   INTEGER
    );
    """)
    for t in ts:
        d.execute('INSERT INTO tournaments VALUES (?,?,?,?,?,?,?,?,?)',
                  (t['id'], t['name'], t['date'], t['organizer'], t['rules'],
                   t['time_limit'], t['chief_arbiter'], t['participants'], t['description']))
    d.executemany('INSERT INTO matches VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                  [(m['id'], m['tournament_id'], m['round'], m['board_number'],
                    m['player1'], m['player2'], m['winner'],
                    RESULT.get(m['winner'], ('', ''))[0], m['date'],
                    m['board_record'] or '', m['swap_sequence'] or '', m['five_a'] or '')
                   for m in ms])
    if ratings:
        d.executemany('INSERT INTO ratings VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                      [(r['name'], r['region'], r['uni'], r['pt'],
                        r['games'], r['wins'], r['draws'], r['losses'],
                        r['rank'], r['as_of'], r.get('college', 1),
                        r.get('est_rank'))
                       for r in ratings])
    d.commit()
    d.close()


# ---------------------------------------------------------------- 成绩计算

def compute(ms):
    """按瑞士制成绩表口径计算每人：逐轮对手、积分、对手分、中间对手分、胜局数。

    对手分：所有对手的虚拟积分之和。轮空补一个「总轮数一半」的虚拟对手；
    某一轮根本没有对局（空着的格子）则视为一个 0 分的虚拟对手。
    中间对手分：去掉最高、最低各一个后求和，虚拟对手同样参与（0 分自然成为最低分被剔除）。
    """
    rounds = sorted({m['round'] for m in ms if m['round'] is not None})
    total_rounds = max(rounds) if rounds else 0

    p = {}

    def get(name):
        if name not in p:
            p[name] = {'cells': {}, 'score': 0.0, 'wins': 0,
                       'floss': 0, 'bye': 0, 'fwin': 0}
        return p[name]

    def apply(name, kind):
        d = get(name)
        if kind == 'win':
            d['score'] += 1.0
            d['wins'] += 1
        elif kind == 'draw':
            d['score'] += 0.5
        elif kind == 'fwin':          # 对手弃权
            d['score'] += 1.0
            d['fwin'] += 1
        elif kind == 'floss':         # 自己弃权
            d['floss'] += 1
        elif kind == 'double':        # 双方弃权
            d['floss'] += 1

    for m in ms:
        r = m['round']
        p1, p2, w = m['player1'], m['player2'], m['winner']

        # 轮空
        if p1 == BYE or p2 == BYE:
            real = p2 if p1 == BYE else p1
            d = get(real)
            d['score'] += 1.0
            d['bye'] += 1
            d['cells'][r] = ('bye', None, '')
            continue

        if w == '1':
            k1, k2 = 'win', 'loss'
        elif w == '0':
            k1, k2 = 'loss', 'win'
        elif w == '0.5':
            k1, k2 = 'draw', 'draw'
        elif w == '0f':               # 假后弃权
            k1, k2 = 'fwin', 'floss'
        elif w == 'f0':               # 假先弃权
            k1, k2 = 'floss', 'fwin'
        elif w == 'ff':
            k1, k2 = 'double', 'double'
        else:
            k1 = k2 = 'unknown'

        apply(p1, k1)
        apply(p2, k2)
        get(p1)['cells'][r] = ('p', p2, k1, 'first')    # 假先
        get(p2)['cells'][r] = ('p', p1, k2, 'second')   # 假后

    # 虚拟积分 = 积分 + (弃权次数 - 轮空次数 - 对手弃权次数) * 0.5
    virtual = {}
    for name, d in p.items():
        virtual[name] = d['score'] + (d['floss'] - d['bye'] - d['fwin']) * 0.5

    rows = []
    for name, d in p.items():
        opp_vals = []          # 对手分：含虚拟对手（轮空按总轮数一半 / 空局按 0 分）
        mid_vals = []          # 中间对手分：同样含虚拟对手（0 分通常会被当作最低分剔除）
        for r in rounds:
            c = d['cells'].get(r)
            if not c:
                opp_vals.append(0.0)                 # 这一轮没有对局
                mid_vals.append(0.0)
                continue
            if c[0] == 'bye':
                v = total_rounds / 2.0               # 轮空
            else:
                v = virtual.get(c[1], 0.0)
            opp_vals.append(v)
            mid_vals.append(v)

        buch = sum(opp_vals)
        mid = sum(sorted(mid_vals)[1:-1]) if len(mid_vals) >= 3 else 0.0

        rows.append({
            'name': name,
            'cells': d['cells'],
            'score': d['score'],
            'buch': buch,
            'med': mid,
            'wins': d['wins'],
        })

    rows.sort(key=lambda x: (-x['score'], -x['buch'], -x['med'], -x['wins'], x['name']))

    # 名次：同分同名次（1,1,3）
    rank = 0
    prev = None
    for i, row in enumerate(rows, 1):
        key = (row['score'], row['buch'], row['med'], row['wins'])
        if key != prev:
            rank = i
            prev = key
        row['rank'] = rank

    return rows, rounds


# ---------------------------------------------------------------- 等级分

def unrated_event_names():
    """不计入等级分的赛事名（非公开进行的比赛）。

    名单在 data/rating_excluded.txt，一行一个赛事名。读不到就当没有排除项。
    """
    if not os.path.exists(UNRATED_FILE):
        return set()
    names = set()
    with open(UNRATED_FILE, encoding='utf-8') as f:
        for line in f:
            s = line.strip()
            if s and not s.startswith('#'):
                names.add(s)
    return names


def unrated_tids(ts):
    """把上面那份赛事名换成赛事 id。同一届赛事按组别拆成多条记录时一并命中。"""
    bad = unrated_event_names()
    if not bad:
        return set()
    return {t['id'] for t in ts if (t['name'] or '').strip() in bad}


def adult_names():
    """成人（非高校）棋手名单（data/adult_players.txt）。

    站上的榜叫「河南高校爱好者等级分」，只排高校棋手。名单里的人照样算分、
    照样有等级分，但不占榜单位次，个人页给的是「预估名次」。
    名单之外的默认按高校棋手处理；读不到名单就当没有成人。
    """
    if not os.path.exists(ADULT_FILE):
        return set()
    with open(ADULT_FILE, encoding='utf-8') as f:
        return {ln.strip() for ln in f
                if ln.strip() and not ln.startswith('#')}


def seed_priors():
    """种子先验名单（data/rating_seed.txt）：一行「姓名 先验分」，# 开头是注释。

    用来处理「棋手实际很强、但只打过一场、成绩还没跟上」的情况：把那场比赛的
    噪声压下去，先验中心按人判的实力分来定。名单之外的人不受影响。
    """
    if not os.path.exists(RATING_SEED_FILE):
        return {}
    out = {}
    with open(RATING_SEED_FILE, encoding='utf-8') as f:
        for ln in f:
            ln = ln.split('#', 1)[0].strip()
            if not ln:
                continue
            parts = ln.split()
            if len(parts) < 2:
                continue
            try:
                out[parts[0]] = float(parts[1])
            except ValueError:
                continue
    return out


def prior_sd():
    """默认先验（RATING_VIRTUAL 个虚拟和棋）折算成的标准差，单位与输出同为「分」。"""
    return 400.0 / math.log(10.0) / math.sqrt(RATING_VIRTUAL * 0.25)


def blend_seed(rating, sd, seed, seed_sd=None, events=None):
    """把 WHR 的解与种子先验做一次经验贝叶斯收缩。

    权重 w 取两处较小值：
      * 精度比：1/seed_sd² / (1/sd² + 1/seed_sd²)，对局越多 sd 越小，数据自然压过先验；
      * 场次退场：max(0, 1 - events/RATING_SEED_EVENTS)，满 5 场归零。
    只留精度比，打过几场的老将会被先验无谓地压住（5 场 39 局的王红波要低 100 分）；
    只留场次退场，等于每场都把手判的分数当半份证据，太硬。
    这里不把 WHR 解里的「2000 分先验」反卷积剥掉——sd 大时那一步会把噪声放大，
    试算里 39 局的王红波会被反推到 2517，比原解还不靠谱。

    **只抬不压**：种子分比数据算出来的低时不做收缩，直接保留数据的分。先验是用
    来给新人垫起点、防一场失手定终身的，不是用来把已经打出高分的棋手拉下来的；
    宁可不压，也不要让「人判的实力分」反过来否掉场上的成绩。
    """
    s0 = prior_sd()
    s1 = seed_sd or RATING_SEED_SD
    if sd is None or sd >= s0:
        w = 1.0                           # 数据还不如默认先验有把握，先信种子
    else:
        sp = 1.0 / (s1 * s1)
        w = sp / (sp + 1.0 / (sd * sd))
    if events is not None:
        w = min(w, max(0.0, 1.0 - float(events) / RATING_SEED_EVENTS))
    return max(seed * w + rating * (1.0 - w), rating)


def seed_propagation(ratings, games, seeds, sds, events=None,
                     iters=300, tol=1e-4):
    """把种子先验当成「已知条件」再解一遍，让影响顺着对局关系传到所有对手。

    只在末尾给名单上的人做一次收缩是不够的：马子轩的先验把他从 2138 抬到 2259，
    他这 7 局的对手却还停在「他只有 2138」的解上——赢过他的人被少算了，输给他的
    人被多算了。等级分是联立解出来的，一个人的真价变了，对手的评价就得跟着变。

    做法是把 WHR 的解当作工作点，在其上做一次线性化（高斯—马尔可夫）：
    每位棋手的分数 R_i 满足 R_i = R_i^WHR + Δ_i，Δ 最小化

        ½ Σ_对局 w_g (Δ_i - Δ_j)²  +  ½ Σ_i q_i Δ_i²

    * w_g = p(1-p)/S²：一局棋能提供多少信息，强弱悬殊的对局几乎不含信息；
    * q_i = 1/sd_i²：WHR 自己给出的把握程度。打过几十场的人 sd 小、被钉在自己的
      解上，不会被别人的种子带着跑；只打过一场的人 sd 大，跟着动。
    名单上的人不参与求解，Δ 直接钉在「种子目标 − WHR 原解」上（blend_seed 的结果，
    仍然只抬不压）。对局里没有的棋子、和名单上的人没有连通的人，Δ 自然是 0。

    返回新的 {姓名: 分数} 字典；没有种子或种子与解一致时原样返回。
    """
    if not seeds:
        return dict(ratings)
    unit = 400.0 / math.log(10.0)       # 显示分与模型 logit 之间的换算
    fixed = {}
    for name, seed in seeds.items():
        if name not in ratings:
            continue
        r0 = ratings[name]
        target = blend_seed(r0, sds.get(name), seed, events=(events or {}).get(name))
        fixed[name] = target - r0
    if not any(abs(v) > 1e-9 for v in fixed.values()):
        return dict(ratings)

    weight = collections.defaultdict(float)     # 对角：Σ w_g + q
    adj = collections.defaultdict(list)         # 邻接：[(对手, w_g), ...]
    for g in games:
        a, b, res = g[0], g[1], g[2]
        ra, rb = ratings.get(a), ratings.get(b)
        if ra is None or rb is None:
            continue
        p = 1.0 / (1.0 + math.exp(-(ra - rb) / unit))
        w = p * (1.0 - p) / (unit * unit)
        weight[a] += w
        weight[b] += w
        adj[a].append((b, w))
        adj[b].append((a, w))

    q = {}
    for name in ratings:
        sd = sds.get(name)
        q[name] = 1.0 / ((sd if sd and sd > 1.0 else prior_sd()) ** 2)

    dx = {name: 0.0 for name in ratings}
    dx.update(fixed)
    free = [n for n in ratings if n not in fixed]
    for _ in range(iters):
        err = 0.0
        for n in free:
            den = weight.get(n, 0.0) + q[n]
            if not den:
                continue
            num = 0.0
            for m, w in adj.get(n, ()):
                num += w * dx[m]
            new = num / den
            if abs(new - dx[n]) > err:
                err = abs(new - dx[n])
            dx[n] = new
        if err < tol:
            break
    return {name: r + dx[name] for name, r in ratings.items()}


def compute_ratings(ms, unis, regions, exclude_tids=(), adults=None):
    """用 WHR（Whole-History Rating）算法预先计算每位棋手的等级分。

    只统计真正下完的对局：轮空、弃权（f0 / 0f / ff）与无结果的对局都不计入，
    和局按 0.5 计（因此「对局数」也只含非弃权、非轮空的对局）。
    非公开进行的赛事（data/rating_excluded.txt，经 exclude_tids 传进来）整批跳过，
    既不进分数也不进对局数与参赛场次。
    参数：w2 = 19.3，每人首日附加两个虚拟和棋，输出「WHR 分数 + 基准分 2000」。
    高校棋手长期未参赛按 0.9995 每周衰减，最多累计 730 天；起点为 365 天，
    只参加过一次比赛的棋手从 180 天起算。**成人（非高校）棋手不衰减**：
    他们不靠高校赛维持出场，按同一把尺子掉分并不公平。

    高校与成人分开管理（adults = data/adult_players.txt）：两边都照算分，
    但「名次」只在高校棋手里排——成人不进榜，另给一份预估名次 est_rank
    （把所有棋手并在一起排序时的名义位次）。未入榜的人（成人、以及没够门槛的
    高校棋手）都只在个人主页给预估名次，榜单上不出现、也就不占位次。
    """
    try:
        import whr
    except ImportError:
        print('！ 未安装 whr 库，跳过等级分（python -m pip install whr）')
        return None, None

    played = []
    for m in ms:
        p1, p2, w = m['player1'], m['player2'], m['winner']
        if p1 in (None, '', BYE) or p2 in (None, '', BYE) or not m['date']:
            continue
        if exclude_tids and m['tournament_id'] in exclude_tids:
            continue                    # 非公开进行的赛事，整批不计
        res = {'1': 'B', '0': 'W', '0.5': 'D'}.get(w)
        if res:
            played.append((p1, p2, res, datetime.date.fromisoformat(m['date']),
                           m['tournament_id']))
    if not played:
        return None, None

    first = min(g[3] for g in played)
    games = [(a, b, r, (d - first).days) for a, b, r, d, _ in played]

    stats = {}
    events = {}
    last_played = {}

    def bump(name):
        s = stats.setdefault(name, {'games': 0, 'wins': 0, 'draws': 0, 'losses': 0})
        s['games'] += 1
        return s

    # 参赛场次与最后出场日期都只看真正下过的对局
    for a, b, _r, d, tid in played:
        for p in (a, b):
            events.setdefault(p, set()).add(tid)
            if p not in last_played or d > last_played[p]:
                last_played[p] = d

    for a, b, r, _ in games:
        if r == 'B':
            bump(a)['wins'] += 1
            bump(b)['losses'] += 1
        elif r == 'W':
            bump(a)['losses'] += 1
            bump(b)['wins'] += 1
        else:
            bump(a)['draws'] += 1
            bump(b)['draws'] += 1

    base = whr.Base(config={'w2': RATING_W2, 'virtual_games': RATING_VIRTUAL})
    base.create_games(games)
    base.iterate_until_converge(verbose=False)

    # 高校 / 成人先分开：成人不衰减、不排位，下面几处都要用到这个标记
    adults = set(adults or ())

    as_of_date = max(g[3] for g in played)
    as_of = as_of_date.isoformat()
    seeds = seed_priors()

    # 先拿 WHR 原解（分数与不确定度），种子与传导都在原解上做
    raw = {}
    sds = {}
    for name, hist in base.get_ordered_ratings():
        last = hist[-1]
        raw[name] = last[1] + RATING_BASE
        sds[name] = last[2] if len(last) > 2 else None
    # 种子先验：名单上的人钉到人判的实力分，其余人按对局关系连带调整
    rated = seed_propagation(raw, games, seeds, sds,
                             events={n: len(v) for n, v in events.items()})

    rows = []
    for name in raw:
        s = stats.get(name, {'games': 0, 'wins': 0, 'draws': 0, 'losses': 0})
        ev = len(events.get(name, ()))
        rating = rated[name]
        # 长期未参赛：一般满一年开始衰减，只打过一场比赛的满半年就开始；
        # 按周衰减，最多累计两年。成人（非高校）棋手不衰减。
        if name not in adults:
            threshold = (RATING_DECAY_AFTER_SINGLE if ev == 1
                         else RATING_DECAY_AFTER)
            days_since = (as_of_date - last_played[name]).days
            if days_since > threshold:
                decay_days = min(days_since, RATING_DECAY_CAP)
                rating *= RATING_DECAY_RATE ** (decay_days / 7.0)
        rows.append({'name': name, 'uni': unis.get(name, ''),
                     'region': regions.get(name, ''),
                     'rating': rating,
                     'games': s['games'], 'wins': s['wins'],
                     'draws': s['draws'], 'losses': s['losses'],
                     'events': len(events.get(name, ())),
                     'last_played': last_played[name].isoformat(),
                     'college': 0 if name in adults else 1,
                     'as_of': as_of})

    # 入榜门槛（只对高校棋手）：河南选手须下满 4 局，外省选手须至少 2 场比赛；
    # 另外，上次参赛在 2023 年 12 月以前的老棋手，得再打满两场才收——隔了几年
    # 只凭一场旧成绩上榜单，说明不了眼下的水平。成人一律不进榜。
    def is_henan(r):
        return '河南' in (r['region'] or '')

    for r in rows:
        if not r['college']:
            r['listed'] = False
            continue
        ok = (r['games'] >= 4 if is_henan(r) else r['events'] >= 2)
        stale = r['last_played'] < RATING_STALE_BEFORE.isoformat()
        if stale:
            ok = ok and r['events'] >= RATING_STALE_EVENTS
        r['listed'] = ok
        r['stale'] = stale

    for r in rows:
        r['pt'] = round(r['rating'], 2)       # 等级分保留两位小数
    rows.sort(key=lambda r: (-r['pt'], -r['games'], r['name']))

    # 预估名次：不分高校成人、也不看门槛，所有算得出分的人一起排（同分并列）。
    # 未入榜的人（成人、没够门槛的高校棋手）只在个人主页露这个位次——
    # 名义上排第几，但不占榜单的位子，榜单上也不出现。
    est, prev = 0, None
    for i, r in enumerate(rows, 1):
        if r['pt'] != prev:
            est, prev = i, r['pt']
        r['est_rank'] = est

    # 榜上名次：只在入榜的高校棋手里数，并列规则同上
    rank, prev, n = 0, None, 0
    for r in rows:
        if not r['listed']:
            r['rank'] = None
            continue
        n += 1
        if r['pt'] != prev:
            rank, prev = n, r['pt']
        r['rank'] = rank
    return rows, as_of


def rating_page(rows, as_of, n_tournaments, n_games):
    body = ['        <header class="article-header has-tm">',
            # 时光机不单独列出，只在页角留一个入口
            '            <a class="tm-corner" href="shiguang.html"'
            ' title="每个比赛日单算一次，回看当时的榜单">等级分时光机 ›</a>',
            '            <h1 class="article-title">河南高校爱好者等级分</h1>',
            '            <div class="article-meta">',
            '                <span>栏目：<a href="../zayu.html">杂豫</a></span>',
            '                <span>%s 更新</span>' % esc(as_of),
            '            </div>',
            '        </header>',
            '',
            '        <div class="table-scroll">',
            '        <table class="ratings">',
            '            <thead><tr>',
            '                <th class="r-rank">名次</th>',
            '                <th class="r-name">姓名</th>',
            '                <th class="r-region">地区</th>',
            '                <th class="r-uni">学校</th>',
            '                <th class="r-pt">等级分</th>',
            '            </tr></thead>',
            '            <tbody>']

    public = public_names()
    # 榜单只排「入榜的高校棋手」；成人、以及没够门槛的高校棋手都不在这张表里，
    # 他们的等级分照算，位次只在个人主页以「预估名次」出现。
    college = [r for r in rows if r.get('listed')]
    # 只数算得出分的人：整场弃权、没落过子的那几位没有等级分，也就不必提
    n_adult = sum(1 for r in rows if not r.get('college', 1))
    n_short = sum(1 for r in rows
                  if r.get('college', 1) and not r.get('listed'))
    for r in college:
        body.append('                <tr><td class="r-rank">%d</td>'
                    '<td class="r-name">%s</td>'
                    '<td class="r-region">%s</td><td class="r-uni">%s</td>'
                    '<td class="r-pt">%.2f</td></tr>'
                    % (r['rank'], name_cell(r['name'], public),
                       esc(r['region'] or '—'), esc(r['uni'] or '—'), r['pt']))

    body += ['            </tbody>',
             '        </table>',
             '        </div>',
             '']
    tail = []
    if n_adult:
        tail.append('%d 位成人（非高校）棋手' % n_adult)
    if n_short:
        tail.append('%d 位还没够入榜门槛的高校棋手' % n_short)
    if tail:
        body += ['        <p class="player-note">本榜只排高校棋手，且只收达到门槛的：'
                 '河南选手须下满 4 局，外省选手须至少 2 场比赛；上次参赛在 2023 年 12 月'
                 '以前的，还要再打满两场。另有 %s，等级分照算、照常更新，但不占本榜'
                 '位次——他们的个人主页给出的是「预估名次」，即所有棋手并在一起排序时'
                 '的名义位次。成人棋手的等级分不随时间衰减。</p>'
                 % '、'.join(tail),
                 '']
    n_seed = len([x for x in rows if x['name'] in seed_priors()])
    if n_seed:
        body += ['        <p class="player-note">其中 %d 位新面孔的首场成绩不足以判断水平'
                 '（例如省级选拔赛只打一周、失手一两局就定终身），先按「人判的实力分」'
                 '设一个种子先验，只让那场比赛做修正；打满 %d 场后先验完全退场，'
                 '此后分数只由对局决定。</p>'
                 % (n_seed, RATING_SEED_EVENTS),
                 '']
    body += [FOOT.format(back='../zayu.html', home='../index.html')]

    page = render_head(
        title='河南高校爱好者等级分（%s 更新） - 杂豫 - 连珠杂箱' % as_of,
        desc='河南高校五子棋爱好者等级分，WHR 算法计算，%s 更新。' % as_of,
        canon=SITE + '/zayu/rating.html',
        base='../',
        base_attr=' data-base="../"',
        body='\n'.join(body))
    with open(RATING_OUT, 'w', encoding='utf-8') as f:
        f.write(page)


# ---------------------------------------------------------------- 分档统计

# 需要出等级分分档的赛事：名称里带「高校」或「大学生」的场次
SCHOOL_EVENT_RE = re.compile('高校|大学生')

# 每 25 分一档，1800 起算，到 2100 交棒给 SS；1800 以下单列 D-
BAND_NAMES = ['D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S']

FORFEIT = {'f0', '0f', 'ff'}


def grade_of(score):
    """等级分 -> 档位：<1800 D-；1800–2100 每 25 分一档；2100–2200 SS；2200 以上 SSS。"""
    if score is None:
        return ''
    if score >= 2200:
        return 'SSS'
    if score >= 2100:
        return 'SS'
    if score < 1800:
        return 'D-'
    i = min(int((score - 1800) // 25), len(BAND_NAMES) - 1)
    return BAND_NAMES[i]


_RATINGS = {}


def rating_map():
    """公示等级分 {姓名: 分}。页面在 write_db 之后生成，直接读库里的快照。"""
    if _RATINGS:
        return _RATINGS
    if not os.path.exists(DB_OUT):
        return _RATINGS
    d = sqlite3.connect(DB_OUT)
    try:
        for name, pt in d.execute('SELECT name, rating FROM ratings'):
            if pt is not None:
                _RATINGS[name] = pt
    except sqlite3.OperationalError:
        pass
    finally:
        d.close()
    return _RATINGS


def event_bands(ms, ratings):
    """本场「完赛且弃权少于 3 次」的棋手，按等级分每 25 分一档。

    完赛：本场至少有一局（轮空、空行不算）。弃权：判本人负的 f0 / 0f，
    双弃 ff 双方各记一次；本场弃权累计 3 次及以上的不列入。
    没有公示等级分的（对局数不够入榜）无从分档，也不进平均。
    """
    forfeits = {}
    for m in ms:
        p1, p2, w = m['player1'], m['player2'], m['winner']
        if p1 in (None, '') or p2 in (None, '') or BYE in (p1, p2):
            continue
        forfeits.setdefault(p1, 0)
        forfeits.setdefault(p2, 0)
        if w == 'ff':
            forfeits[p1] += 1
            forfeits[p2] += 1
        elif w == 'f0':
            forfeits[p1] += 1
        elif w == '0f':
            forfeits[p2] += 1

    kept = [p for p, n in forfeits.items() if n < 3 and p in ratings]
    if not kept:
        return None

    avg = sum(ratings[p] for p in kept) / len(kept)
    return {
        'n': len(kept),
        'played': len(forfeits),
        'avg': avg,
        'grade': grade_of(avg),
    }


def band_hero(st):
    """赛事页顶部的平均等级分：只留平均分与它对应的等级，不列个人档位。"""
    return ['            <div class="band-hero">',
            '                <span class="band-figure">',
            '                    <span class="band-k">选手平均等级分</span>',
            '                    <span class="band-v">%.2f</span>' % st['avg'],
            '                </span>',
            '                <span class="band-div"></span>',
            '                <span class="band-figure">',
            '                    <span class="band-k">等级</span>',
            '                    <span class="band-g">%s</span>' % esc(st['grade']),
            '                </span>',
            '            </div>']


# ---------------------------------------------------------------- 页面

def crosstab(rows, rounds, idmap, players=(), qmap=None, tid=None):
    """成绩表。姓名链到个人主页（p/<姓名>.html），并列名次按赛事编号从小到大排。

    qmap 是本场赛事的棋谱索引 {(轮次, frozenset(双方)): match_id}：命中的格子会
    带上 data-qipu，点一下由 assets/qipu.js 在表格下方就地展开棋盘与复盘。
    """
    rows = sorted(rows, key=lambda r: (r['rank'], idmap.get(r['name'], 0)))
    out = ['            <div class="table-scroll">',
           '            <table class="crosstab">',
           '                <thead><tr>',
           '                    <th class="c-no">编号</th>',
           '                    <th class="c-name">姓名</th>']
    out += ['                    <th class="c-round">R%d</th>' % r for r in rounds]
    out.append('                    <th class="c-pt">积分</th>')
    out.append('                    <th class="c-tb">对手分</th>')
    out.append('                    <th class="c-tb">中间对手分</th>')
    out.append('                    <th class="c-tb">胜局数</th>')
    out.append('                    <th class="c-rank">名次</th>')
    out.append('                </tr></thead>')
    out.append('                <tbody>')

    for row in rows:
        cells = []
        for r in rounds:
            c = row['cells'].get(r)
            if not c:
                cells.append('<td class="rt"></td>')
            elif c[0] == 'bye':
                cells.append('<td class="rt bye">轮空</td>')
            else:
                no = idmap.get(c[1], '')
                # 假先的格子用阴影底，假后留白
                cls = 'rt first' if len(c) > 3 and c[3] == 'first' else 'rt'
                gid = (qmap or {}).get((r, frozenset((row['name'], c[1]))))
                if gid:
                    cells.append('<td class="%s has-qipu" data-qipu="%s" tabindex="0"'
                                 ' role="button" aria-expanded="false"'
                                 ' title="第 %s 轮：%s 对 %s，点开看棋谱与复盘">'
                                 '<span class="opp">%s</span>'
                                 '<span class="res">%s</span></td>'
                                 % (cls, gid, r, esc(row['name']), esc(c[1]),
                                    esc(no), SYM.get(c[2], '')))
                else:
                    cells.append('<td class="%s"><span class="opp">%s</span>'
                                 '<span class="res">%s</span></td>'
                                 % (cls, esc(no), SYM.get(c[2], '')))

        out.append('                    <tr>'
                   '<td class="c-no">%s</td><td class="c-name">%s</td>%s'
                   '<td class="c-pt">%s</td><td class="c-tb">%s</td>'
                   '<td class="c-tb">%s</td><td class="c-tb">%s</td>'
                   '<td class="c-rank">%s</td></tr>'
                   % (esc(idmap.get(row['name'], '')), name_cell(row['name'], players),
                      ''.join(cells), fmt(row['score']), fmt(row['buch']),
                      fmt(row['med']), row['wins'], row['rank']))

    out.append('                </tbody>')
    out.append('            </table>')
    out.append('            </div>')
    return out


def roster_ids(t, ms):
    """赛事内编号：秩序册上登记过编号的（players 表）就用秩序册的号，中间缺号也照抄；
    没登记的按参赛名单顺序从 1 开始编，名单外出场的人依次续编。

    2023 年智运会选拔赛就是缺号的例子：编号 13 全场未出场，若按顺序重编，
    后面每个人的号都会往前挪一位，与成绩表上的号对不上。
    """
    ids = {}
    for no, name, _unit in roster_rows(t['id']):
        if name and name != BYE and no:
            ids[name] = no
    nxt = max(ids.values(), default=0) + 1
    for name in [x.strip() for x in (t['participants'] or '').split(',') if x.strip()]:
        if name not in ids:
            ids[name] = nxt
            nxt += 1
    for m in ms:
        for p in (m['player1'], m['player2']):
            if p and p != BYE and p not in ids:
                ids[p] = nxt
                nxt += 1
    return ids


def all_players(ms):
    """全部出场过的棋手：每个人在 zayu/p/ 下都会有一页主页（build_players.py 生成）。"""
    out = set()
    for m in ms:
        for p in (m['player1'], m['player2']):
            if p and p != BYE:
                out.add(p)
    return out


def roster_rows(tid):
    """报名名单：players 表里登记的「编号 / 姓名 / 单位」，按报名表顺序。"""
    if not os.path.exists(DB_OUT):
        return []
    d = sqlite3.connect(DB_OUT)
    try:
        return d.execute('SELECT player_no, name, unit FROM players '
                         'WHERE tournament_id=? ORDER BY player_no', (tid,)).fetchall()
    except sqlite3.OperationalError:
        return []
    finally:
        d.close()


def roster_table(rows, players=()):
    """未开赛赛事的名单表：编号、姓名、单位。"""
    out = ['            <div class="table-scroll">',
           '            <table class="crosstab p-roster">',
           '                <thead><tr>'
           '<th class="c-no">编号</th><th class="c-name">姓名</th><th>单位</th>'
           '</tr></thead>',
           '                <tbody>']
    for no, name, unit in rows:
        out.append('                    <tr><td class="c-no">%s</td>'
                   '<td class="c-name">%s</td><td>%s</td></tr>'
                   % (esc(no), name_cell(name, players), esc(unit or '')))
    out.append('                </tbody>')
    out.append('            </table>')
    out.append('            </div>')
    return out


def declared_rounds(tid):
    """赛事规程里登记的总轮数（manual.db tournaments_extra.total_rounds）。

    只收录了部分对局的赛事，轮次数推不出来——已录对局的轮次最大值不一定就是
    比赛的轮数（末几轮没留下记录时更少），所以按登记的写，没登记再退回推算。
    """
    if not os.path.exists(MANUAL_DB):
        return 0
    m = sqlite3.connect(MANUAL_DB)
    try:
        row = m.execute('SELECT total_rounds FROM tournaments_extra WHERE id=?',
                        (tid,)).fetchone()
    except sqlite3.OperationalError:
        row = None
    finally:
        m.close()
    return (row[0] or 0) if row else 0


def event_ranks_for(tid):
    """某场赛事里人工/报道登记的名次：{姓名: 名次}。"""
    if not os.path.exists(MANUAL_DB):
        return {}
    m = sqlite3.connect(MANUAL_DB)
    try:
        rows = m.execute('SELECT player, rank FROM event_ranks WHERE tournament_id=?',
                         (tid,)).fetchall()
    except sqlite3.OperationalError:
        rows = []
    m.close()
    return {p: r for p, r in rows}


def qipu_index():
    """{赛事 id: {(轮次, frozenset(双方姓名)): match_id}}，没有棋谱时返回空。"""
    if _load_qipu is None:
        return {}
    try:
        games = _load_qipu(quiet=True)
    except Exception as e:
        print('！棋谱索引不可用：%s' % e)
        return {}

    out = {}
    for g in games:
        out.setdefault(g['tournament_id'], {})[
            (g['round'], frozenset((g['player1'], g['player2'])))] = g['id']
    if out:
        print('棋谱：%d 局可在成绩表里展开' % sum(len(v) for v in out.values()))
    return out


def detail_page(t, ms, players=(), qmap=None, as_of=''):
    qmap = qmap or {}
    rows, rounds = compute(ms)
    idmap = roster_ids(t, ms)
    # 只录了编排表、还没出结果的对局：页面按「未开赛」处理
    played = sum(1 for m in ms
                 if m['player1'] != BYE and m['player2'] != BYE
                 and (m['winner'] or '') != '' and (m['result'] or '') != '')
    # 弃权（f0 / 0f / ff）算是出了结果的一台，但不计「对局」——
    # 和等级分、个人主页的口径一致：没落子的不算一局棋。
    real = sum(1 for m in ms
               if m['player1'] != BYE and m['player2'] != BYE
               and m['winner'] in ('1', '0', '0.5'))
    roster = roster_rows(t['id']) if (not rows or not played) else []
    # 成绩表只收录了部分对局的赛事，算出来的名次不等于最终成绩；
    # 登记过名次的（报道公布或棋友补录）以登记的为准。
    fixed = event_ranks_for(t['id'])
    for r in rows:
        if r['name'] in fixed:
            r['rank'] = fixed[r['name']]
        elif not played:
            r['rank'] = ''          # 还没出成绩，名次一栏留空

    info = []
    if t['organizer']:
        info.append('主办：' + esc(t['organizer']))
    if t['chief_arbiter']:
        info.append('裁判：' + esc(t['chief_arbiter']))
    if t['rules']:
        info.append('规则：' + esc(t['rules']))
    if t['time_limit']:
        info.append('用时：' + esc(t['time_limit']))
    if rows:
        info.append('棋手：%d 人' % len(rows))
        info.append('轮次：%d 轮' % (declared_rounds(t['id']) or max(rounds)))
        if played:
            info.append('对局：%d 局' % real)
            if played > real:
                info.append('弃权：%d 台' % (played - real))
        else:
            info.append('状态：未开赛')
    elif roster:
        info.append('棋手：%d 人' % len(roster))
        info.append('状态：未开赛')

    body = ['            <header class="article-header">',
            '                <h1 class="article-title">%s</h1>' % esc(event_title(t)),
            '                <div class="article-meta">',
            '                    <span>栏目：<a href="../zayu.html">杂豫</a></span>',
            '                    <span>%s</span>' % esc(t['date'] or ''),
            '                </div>',
            '            </header>',
            '']

    if SCHOOL_EVENT_RE.search(t['name'] or '') and ms:
        st = event_bands(ms, rating_map())
        if st:
            body += band_hero(st)
            body.append('')

    if info:
        body.append('            <div class="event-info">%s</div>' %
                    ''.join('<span>%s</span>' % i for i in info))
        body.append('')

    if t['description']:
        # 空行分段：一段一个 <p>，长说明读起来不至于糊成一块
        for para in [x.strip() for x in t['description'].split('\n\n') if x.strip()]:
            body.append('            <p>%s</p>' % esc(para))
        body.append('')

    if rows:
        if qmap:
            body.append('            <p class="qp-hint">成绩表里结果带金色小标的格子，'
                        '是当时记下了棋谱的对局——点一下就在下方展开棋盘与逐手复盘。</p>')
        body += crosstab(rows, rounds, idmap, players, qmap, t['id'])
        if roster:
            body.append('')
            body.append('            <p class="qp-hint">首轮台次与先后手据编排表录入，'
                        '底色带阴影的一格是先手（黑方）；报名名单如下。</p>')
            body += roster_table(roster, players)
        if qmap:
            body.append('')
            body.append('            <div class="qp-panel" data-qp-panel hidden></div>')
            body.append('            <script src="../assets/qipu.js" defer></script>')
    else:
        if roster:
            body.append('            <p class="qp-hint">名单据报名表录入，'
                        '编号即报名顺序；抽签与成绩待开赛后补录。</p>')
            body += roster_table(roster, players)
        else:
            body.append('            <p class="empty">该赛事暂无对局记录。</p>')

    body.append('')
    body.append(FOOT.format(back='../zayu.html', home='../index.html'))

    page = render_head(
        title=esc(event_title(t)) + ' - 杂豫 - 连珠杂箱',
        desc=esc('河南五子棋赛事成绩：' + event_title(t)),
        canon=SITE + '/zayu/t%d.html' % t['id'],
        base='../',
        base_attr=' data-base="../"',
        body='\n'.join(body))
    with open(os.path.join(DETAIL_DIR, 't%d.html' % t['id']), 'w', encoding='utf-8') as f:
        f.write(page)


BANNER_RE = re.compile(r'(河南高校爱好者等级分（)[^）]*( 更新）)')


def public_tids():
    """杂豫列表里公开的赛事 id。这一页的名单是手工维护的（哪几场公开、先后、
    未开赛预告），生成器不去猜；读不到就返回 None，表示不做限制。"""
    if not os.path.exists(LIST_OUT):
        return None
    with open(LIST_OUT, encoding='utf-8') as f:
        text = f.read()
    ids = {int(x) for x in re.findall(r'href="zayu/t(\d+)\.html"', text)}
    return ids or None


def list_page(ts, by_tid, as_of=None):
    """zayu.html 的赛事名单是手工挑的：只在文件还不存在时给出初版，
    已有就保留原样，只把等级分横幅上的日期刷新一下。"""
    if os.path.exists(LIST_OUT):
        if as_of:
            with open(LIST_OUT, encoding='utf-8', newline='') as f:
                text = f.read()
            new = BANNER_RE.sub(lambda m: m.group(1) + as_of + m.group(2), text, count=1)
            if new != text:
                with open(LIST_OUT, 'w', encoding='utf-8', newline='') as f:
                    f.write(new)
                print('列表 -> 横幅日期更新为 %s' % as_of)
        print('列表 -> 沿用现有 zayu.html（手工维护，未覆盖）')
        return

    body = []
    if as_of:
        body += ['        <a class="banner" href="zayu/rating.html">',
                 '            <span class="banner-text">河南高校爱好者等级分'
                 '（%s 更新）</span>' % esc(as_of),
                 '            <span class="banner-more">查看 →</span>',
                 '        </a>',
                 '']
    body += ['        <section>',
             '            <h2>世界舞台与对比</h2>',
             '            <ul class="tool-list">',
             '                <li><a href="zayu/rif.html"><b>RIF 世界等级分榜</b>'
             '<span>国际连珠联盟自己的一套分：全世界在榜棋手的名次、等级分与近一年局数'
             '，中国棋手可按中文名检索</span></a></li>',
             '                <li><a href="zayu/compare.html"><b>棋手对比</b>'
             '<span>挑两位棋手放在一起比：等级分走势叠加、历次交手记录与胜负统计</span>'
             '</a></li>',
             '            </ul>',
             '        </section>',
             '',
             '        <section>',
             '            <h2>杂豫</h2>',
             '            <ul class="tournament-list">']
    for t in ts:
        ms_t = by_tid.get(t['id'], [])
        # 「局」一律指真正下完的棋：只录了编排表、或整台弃权的都不算。
        n = sum(1 for m in ms_t
                if m['player1'] != BYE and m['player2'] != BYE
                and m['winner'] in ('1', '0', '0.5'))
        body.append('                <li><a href="zayu/t%d.html">%s</a>'
                    '<span class="date">%s · %s</span></li>' %
                    (t['id'], esc(t['name']), esc(t['date'] or ''),
                     ('%d 局' % n) if n else '未开赛'))
    body.append('            </ul>')
    body.append('        </section>')

    page = render_head(
        title='杂豫 - 连珠杂箱',
        desc='河南五子棋赛事与对局记录：各场赛事的成绩表、逐轮对手与先后手，另有河南高校爱好者等级分榜。',
        canon=SITE + '/zayu.html',
        base='',
        base_attr='',
        body='\n'.join(body))
    with open(LIST_OUT, 'w', encoding='utf-8') as f:
        f.write(page)


def sync_overrides(ts, ms):
    """把手上的覆盖结果写回 data/renju.db，只更新真正有变化的那几行。"""
    d = sqlite3.connect(DB_OUT)
    n_t = n_m = 0
    for t in ts:
        cur = d.execute('UPDATE tournaments SET name = ? WHERE id = ? AND name <> ?',
                        (t['name'], t['id'], t['name']))
        n_t += cur.rowcount
    for m in ms:
        cur = d.execute(
            'UPDATE matches SET winner = ?, result = ? WHERE id = ? '
            'AND (winner IS NOT ? OR result IS NOT ?)',
            (m['winner'], m['result'], m['id'], m['winner'], m['result']))
        n_m += cur.rowcount
    d.commit()
    d.close()
    return n_t, n_m


def rebuild_pages():
    """不碰源备份库：直接读 data/renju.db，套用手工覆盖后重建页面。

    等级分沿用库内既有快照（不重算 WHR —— 弃权、轮空本来就不计入等级分，
    把弃权改成双弃不会改变任何人的等级分），适合在没有源库、也没装 whr
    的机器上改完数据后重出页面。
    """
    d = sqlite3.connect(DB_OUT)
    d.row_factory = sqlite3.Row
    ts = [dict(r) for r in d.execute('SELECT * FROM tournaments')]
    ts.sort(key=lambda t: ((t['date'] or ''), t['id']), reverse=True)
    mark_dup_names(ts)
    ms = [dict(r) for r in d.execute(
        'SELECT * FROM matches ORDER BY tournament_id, round, board_number, id')]
    as_of = d.execute('SELECT MAX(as_of) FROM ratings').fetchone()[0] or ''
    d.close()

    _extra_t, _extra_m, _hidden, _forfeit, rules, renames = read_manual()
    apply_overrides(ts, ms, rules, renames)
    n_t, n_m = sync_overrides(ts, ms)

    by_tid = {}
    for m in ms:
        by_tid.setdefault(m['tournament_id'], []).append(m)

    os.makedirs(DETAIL_DIR, exist_ok=True)
    for old in os.listdir(DETAIL_DIR):
        if old.startswith('t') and old.endswith('.html'):
            os.remove(os.path.join(DETAIL_DIR, old))
    players = all_players(ms)
    qipu = qipu_index()
    public = public_tids()
    n_pages = 0
    for t in ts:
        if public is not None and t['id'] not in public:
            continue                    # 没列进杂豫的赛事不出页面，也不出棋谱入口
        detail_page(t, by_tid.get(t['id'], []), players,
                    qipu.get(t['id']) if (public is None or t['id'] in public) else None,
                    as_of)
        n_pages += 1
    list_page(ts, by_tid, as_of)

    print('赛事 %d 场 / 对局 %d 局' % (len(ts), len(ms)))
    print('覆盖 -> 赛事改名 %d 处，对局改写 %d 处' % (n_t, n_m))
    print('list   ->', LIST_OUT)
    print('detail ->', DETAIL_DIR, '(%d 页，另有 %d 场未列入杂豫)' % (n_pages, len(ts) - n_pages))
    print('rating -> 沿用库内快照（截至 %s），未重算' % as_of)


def main(src):
    ts, ms, idmap, unis, regions = fetch(src)
    mark_dup_names(ts)
    by_tid = {}
    for m in ms:
        by_tid.setdefault(m['tournament_id'], []).append(m)

    os.makedirs(DETAIL_DIR, exist_ok=True)
    for old in os.listdir(DETAIL_DIR):
        if old.startswith('t') and old.endswith('.html'):
            os.remove(os.path.join(DETAIL_DIR, old))

    ratings, as_of = compute_ratings(ms, unis, regions,
                                     exclude_tids=unrated_tids(ts),
                                     adults=adult_names())
    write_db(ts, ms, ratings)
    players = all_players(ms)
    qipu = qipu_index()
    public = public_tids()
    n_pages = 0
    for t in ts:
        if public is not None and t['id'] not in public:
            continue                    # 没列进杂豫的赛事不出页面，也不出棋谱入口
        detail_page(t, by_tid.get(t['id'], []), players,
                    qipu.get(t['id']) if (public is None or t['id'] in public) else None,
                    as_of)
        n_pages += 1
    list_page(ts, by_tid, as_of)
    if ratings:
        rating_page(ratings, as_of, len(ts),
                    sum(r['games'] for r in ratings) // 2)

    print('赛事 %d 场 / 对局 %d 局' % (len(ts), len(ms)))
    print('db     ->', DB_OUT)
    print('list   ->', LIST_OUT)
    print('detail ->', DETAIL_DIR, '(%d 页，另有 %d 场未列入杂豫)' % (n_pages, len(ts) - n_pages))
    if ratings:
        print('rating ->', RATING_OUT,
              '(%d 人，截至 %s)' % (len(ratings), as_of))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == '--rebuild':
        rebuild_pages()
    else:
        main(sys.argv[1])
