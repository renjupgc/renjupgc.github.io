# -*- coding: utf-8 -*-
"""把 2026 年河南省五子棋（春季）等级赛·公开组录入 data/renju.db。

数据取自 data_t123_2026sp.py：20 人、7 轮、70 局，乔仕鑫前三轮弃权。
只录公开组，3-4 级、5-6 级、7 级、8 级、9 级、10 级与无级组不计入本站。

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

import data_t123_2026sp as D

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 123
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
RULES = '五手二打开局'
TIME_LIMIT = '20分钟包干'
CHIEF = '姜林'

DESC = '\n\n'.join([
    '为贯彻落实《“十五五”体育发展规划》相关要求，进一步普及河南省五子棋运动，'
    '提高五子棋运动竞技水平，培养优秀后备人才，由河南省棋类协会主办，郑州市金水区'
    '仁玖体育培训有限公司承办的 2026 年河南省五子棋（春季）等级赛于 2026 年 5 月 '
    '23 日至 24 日在郑州市中原万达举行。裁判长姜林，编排长赵严。',

    '组别设置有公开组、3-4级组、5-6级组、7级组、8级组、9级组、10级组以及无级A组'
    '（学龄前儿童，未上小学）、无级B组。本站只收录公开组：实到 20 人，共 7 轮 70 台，'
    '其中 67 局实战、3 台弃权（乔仕鑫前三轮分别对张晋赫、贾友霖、姚云逸，均判对手胜），'
    '无轮空。级位各组不计入本站。',

    '比赛采用国家体育总局最新审定的《中国五子棋竞赛规则》（2025 版），公开组执行'
    '五手二打开局，每盘 20 分钟包干。采用比较积分区分名次，积分高者列前；如积分相同'
    '则依次比较对手分、中间对手分、胜局数，均为高者列前。',

    '表内积分与名次按赛会公布的名次表录入；对手分、中间对手分与胜局数由本站按逐轮'
    '对阵重算。弃权局按赛会口径折半计入对手分，故个别选手的对手分与成绩册相差 0.5，'
    '名次不受影响。资料取自河南省棋类协会，原文链接：'
    'https://www.ljrenju.com/news/cnhen2026/hencl2026sp.htm',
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

    # 复核：积分与名次表一致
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
