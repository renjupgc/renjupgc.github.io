# -*- coding: utf-8 -*-
"""把 2024 年河南省五子棋锦标赛暨冬季等级赛·公开组录入 data/renju.db。

数据取自 data_t124_2024winter.py：13 人、7 轮、42 局 + 7 台轮空。
只录公开组，6级7级组、8级组、9级组、10级组与无级组不计入本站。

注意：库内 t13（2024-12-21，邹澔非、潘冠臣、乔仕鑫）是同一届冬季赛的旧三人残表，
只有 1 轮 2 局，已被本表取代，且邹澔非—乔仕鑫与本站第 5 轮重复；现从站点列表下线，
并写入 data/rating_excluded.txt，不再计入等级分。

录入后重出页面与等级分：
    python tools/recompute_ratings.py
    python tools/build_zayu.py --rebuild
    python tools/build_rating_history.py
    python tools/build_players.py
"""
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import data_t124_2024winter as D

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 124
DATE = D.DATE
BYE = '轮空'

# 结果码 -> (winner, result)
CODE = {
    '1:0': ('1', '1-0'),
    '0:1': ('0', '0-1'),
    '½:½': ('0.5', '½-½'),
    'F0': ('f0', '-+'),   # 先手弃权
    '0F': ('0f', '+-'),   # 后手弃权
}

ORGANIZER = '河南省棋类协会'
RULES = '指定开局，三手可交换，五手二打'
TIME_LIMIT = '20分钟包干'
CHIEF = '赵严'

DESC = (
    '为贯彻落实《全民健身计划（2021—2025年）》和《“十四五”体育发展规划》相关要求，'
    '进一步普及河南省五子棋、国际跳棋运动，提高五子棋、国际跳棋运动竞技水平，培养'
    '优秀后备人才，由河南省全民健身中心指导，河南省棋类协会主办，河南德弈五子棋俱乐部'
    '承办的 2024 年河南省五子棋、国际跳棋锦标赛暨冬季等级赛于 2024 年 12 月 22 日在'
    '郑州国家大学科技园举行。'
)


def main():
    d = sqlite3.connect(DB)
    if d.execute('SELECT 1 FROM tournaments WHERE id=?', (TID,)).fetchone():
        print('！t%d 已在库里，先删掉再录' % TID)
        return 1

    names = [D.NO[no] for no in sorted(D.NO)]
    d.execute('INSERT INTO tournaments(id, name, date, organizer, rules, time_limit,'
              ' chief_arbiter, participants, description, group_name)'
              ' VALUES(?,?,?,?,?,?,?,?,?,?)',
              (TID, D.NAME, DATE, ORGANIZER, RULES, TIME_LIMIT, CHIEF,
               ','.join(names), DESC, '公开组'))
    for no in sorted(D.NO):
        d.execute('INSERT INTO players(tournament_id, player_no, name, unit)'
                  ' VALUES(?,?,?,?)',
                  (TID, no, D.NO[no], D.UNIT.get(no, '')))

    n = 0
    for rnd in sorted(D.GAMES):
        for board, (b, w, code) in enumerate(D.GAMES[rnd], 1):
            winner, result = CODE[code]
            d.execute('INSERT INTO matches(tournament_id, round, board_number, player1,'
                      ' player2, winner, result, date, board_record, swap_sequence,'
                      ' five_a, unplayed, walkover) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                      (TID, rnd, board, D.NO[b], D.NO[w], winner, result, DATE,
                       '', '', '', 0, 0))
            n += 1
        for no in D.BYES.get(rnd, []):
            d.execute('INSERT INTO matches(tournament_id, round, board_number, player1,'
                      ' player2, winner, result, date, board_record, swap_sequence,'
                      ' five_a, unplayed, walkover) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                      (TID, rnd, 99, D.NO[no], BYE, '1', '1-0', DATE, '', '', '', 0, 0))
            n += 1
    d.commit()

    ms = [dict(zip(('round', 'player1', 'player2', 'winner'),
                   (r[0], r[1], r[2], r[3])))
          for r in d.execute('SELECT round, player1, player2, winner FROM matches'
                             ' WHERE tournament_id=?', (TID,))]
    d.close()

    import build_zayu as bz
    rows, _ = bz.compute(ms)
    print('t%d 已录入：%d 人、%d 台（含轮空）' % (TID, len(names), n))
    for row in rows:
        print('  %2d  %-4s %4.1f  对手分 %5.1f' % (row['rank'], row['name'],
                                                 row['score'], row['buch']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
