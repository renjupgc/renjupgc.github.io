# -*- coding: utf-8 -*-
"""把 2026 年河南省五子棋公开赛·公开组录入 data/renju.db。

数据取自 data_t125_2026hn.py：34 人、7 轮。第 1—6 轮结果由相邻两轮上轮积分反推，
第 7 轮按名次表最终积分核出。潘冠臣第 4、7 轮、李酉第 5、6 轮共四局记弃权负，不计等级分。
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
MANUAL = os.path.join(ROOT, 'data', 'manual.db')
TID = 125
DATE = D.DATE
BYE = '轮空'
RANK_SOURCE = '赛会名次表'
RANK_NOTE = '2026 年河南省五子棋公开赛公开组名次表（成绩册公布）'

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

DESC = ('2026 年河南省五子棋公开赛于 2026 年 6 月 27 日在郑州东风路百脑汇商场举行，'
        '裁判长赵严，编排长张世豪。公开组执行五手两打开局。')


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

    # 名次以赛会成绩册为准：直接登记到 event_ranks，页面与个人主页照登，
    # 不再用本站自己的对手分口径去排（两者对轮空、弃权的折算不同，并列组会差一两档）。
    m = sqlite3.connect(MANUAL)
    m.execute('DELETE FROM event_ranks WHERE tournament_id=?', (TID,))
    m.executemany('INSERT INTO event_ranks(tournament_id, player, rank, source, note)'
                  ' VALUES(?,?,?,?,?)',
                  [(TID, n, r, RANK_SOURCE, RANK_NOTE) for n, r in D.RANKS.items()])
    m.commit()
    m.close()

    ms = [dict(zip(('round', 'player1', 'player2', 'winner'),
                   (r[0], r[1], r[2], r[3])))
          for r in d.execute('SELECT round, player1, player2, winner FROM matches'
                             ' WHERE tournament_id=?', (TID,))]
    d.close()

    import build_zayu as bz
    rows, _ = bz.compute(ms)
    print('t%d 已录入：%d 人、%d 台（含轮空）；名次按赛会成绩册登记 %d 人' % (TID, len(names), n, len(D.RANKS)))
    for row in rows[:12]:
        print('  %2d  %-4s %4.1f  对手分 %5.1f' % (row['rank'], row['name'],
                                                 row['score'], row['buch']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
