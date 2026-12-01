# -*- coding: utf-8 -*-
"""把 2026 年河南省五子棋公开赛·公开组录入 data/renju.db。

数据取自 data_t125_2026hn.py：34 人、7 轮。第 1—6 轮结果由相邻两轮上轮积分反推，
第 7 轮按名次表最终积分核出。潘冠臣第 4、7 轮两局记弃权负，不计等级分。
第 3 轮 36 号、第 4 轮 3 号、第 7 轮 33 号轮空。裁判长赵严，编排长张世豪，五手两打。

同赛事此前另有一条 t4（2026-06-27，只录了 6 局有棋谱的对局），本脚本一并删掉，
免得同一批对局在 WHR 里被算两遍。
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
    'F0': ('f0', '-+'),   # 先手（黑）弃权，判后手胜
    '0F': ('0f', '+-'),   # 后手（白）弃权，判先手胜
    None: ('', ''),
}

ORGANIZER = ''
RULES = '五手两打'
TIME_LIMIT = ''
CHIEF = '赵严'

DESC = '\n\n'.join([
    '2026 年河南省五子棋公开赛于 2026 年 6 月 27 日在郑州东风路百脑汇商场举行，'
    '裁判长赵严，编排长张世豪。公开组执行五手两打开局。'
    '本站按赛会公布的第 1—7 轮编排对阵表与名次表录入。',

    '公开组编号 1—37，实到 34 人（16 号商恩硕、22 号王晨阳、23 号王俊彤列入名次表但未落座），共 7 轮。'
    '第 1—6 轮胜负由相邻两轮「上轮积分」相减还原，第 7 轮按名次表最终积分核出，逐人自洽。'
    '第 3 轮 36 号、第 4 轮 3 号、第 7 轮 33 号轮空。',

    '潘冠臣第 4 轮对刘林君（后手）、第 7 轮对任书娴（先手）两局记弃权负，'
    '按赛会口径判对手胜，成绩表上仍按 0 分显示，这两局不计入等级分。',

    '资料取自赛会编排对阵表与名次表。',
])


def main():
    d = sqlite3.connect(DB)
    # 可重录：先清掉本赛事旧数据
    for table in ('matches', 'players'):
        d.execute('DELETE FROM %s WHERE tournament_id=?' % table, (TID,))
    d.execute('DELETE FROM tournaments WHERE id=?', (TID,))
    # 同赛事的重复记录 t4（只录了 6 局有棋谱的对局）一并删除，避免等级分重复计入
    for table in ('matches', 'players'):
        d.execute('DELETE FROM %s WHERE tournament_id=4' % table)
    d.execute('DELETE FROM tournaments WHERE id=4')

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
