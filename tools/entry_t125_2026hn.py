# -*- coding: utf-8 -*-
"""把 2026 年河南省五子棋公开赛·公开组录入 data/renju.db。

数据取自 data_t125_2026hn.py：34 人、5 轮。第 1—4 轮结果由相邻两轮上轮积分反推；
第 5 轮成绩尚未公布，只录对阵，winner/result 留空，不计分。
第 3 轮 36 号、第 4 轮 3 号轮空。裁判长赵严，编排长张世豪，五手两打。

本次先不重算等级分：录入后只跑 build_zayu.py --rebuild 出赛事页，
不跑 recompute_ratings.py。
"""
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import data_t125_2026hn as D

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 125
DATE = D.DATE
BYE = '轮空'

# 结果码 -> (winner, result)；None 表示未赛
CODE = {
    '1:0': ('1', '1-0'),
    '0:1': ('0', '0-1'),
    '½:½': ('0.5', '½-½'),
    None: ('', ''),
}

ORGANIZER = ''
RULES = '五手两打'
TIME_LIMIT = ''
CHIEF = '赵严'

DESC = '\n\n'.join([
    '2026 年河南省五子棋公开赛于 2026 年 6 月 28 日举行，裁判长赵严，编排长张世豪。'
    '公开组执行五手两打开局。本站按赛会公布的第 1—5 轮编排对阵表录入。',

    '公开组编号 1—37，实到 34 人（16、22、23 号未参赛），共 5 轮。'
    '第 1—4 轮胜负由相邻两轮「上轮积分」相减还原，逐人自洽；'
    '第 5 轮成绩尚未公布，暂只录对阵、不计分。'
    '第 3 轮 36 号、第 4 轮 3 号轮空。',

    '本次先不纳入等级分计算。资料取自赛会编排对阵表。',
])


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
                  (TID, no, D.NO[no], ''))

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
    print('t%d 已录入：%d 人、%d 台（含轮空）；第 5 轮未赛不计分' % (TID, len(names), n))
    for row in rows[:12]:
        print('  %2d  %-4s %4.1f  对手分 %5.1f' % (row['rank'], row['name'],
                                                 row['score'], row['buch']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
