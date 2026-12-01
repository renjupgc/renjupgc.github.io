# -*- coding: utf-8 -*-
"""把 2024 年河南省五子棋（夏季）等级赛（t104）的完整成绩录入 data/renju.db。

数据取自成绩表照片：14 人报名、7 轮、42 局 + 7 台轮空。
原库内 t104 只有潘冠臣—乔仕鑫一局残表，本脚本整场覆盖重录。

姜博仁（编号 3）报名后一场未下，成绩表上七轮全空、0 分；他对到的七位对手
按「对手未到场」记轮空得 1 分，与表上的「+1/+2/+3」一致。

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

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 104
DATE = '2024-06-23'
BYE = '轮空'

NAME = '2024河南省五子棋夏季等级赛'
ORGANIZER = '河南省棋类协会'
RULES = '指定开局，三手可交换，五手两打'
TIME_LIMIT = '20分钟包干'
CHIEF = '赵严'

DESC = (
    '为贯彻落实《全民健身计划（2021—2025年）》和《“十四五”体育发展规划》相关要求，'
    '进一步普及河南省五子棋运动，提高五子棋运动竞技水平，培养优秀后备人才，'
    '由河南省棋类协会主办，河南德弈五子棋俱乐部承办的 2024 年河南省五子棋（夏季）'
    '等级赛于 2024 年 6 月在郑州国家大学科技园举行。本站收录公开组：14 人报名、'
    '瑞士制 7 轮，姜博仁报名后未出场，其余 13 人完成全部轮次。'
)

NO = {
    1: '党琪铧', 2: '何山', 3: '姜博仁', 4: '李涵语', 5: '刘宸甫', 6: '刘林君',
    7: '刘睿泽', 8: '刘怡丹', 9: '刘祎琪', 10: '芦子涵', 11: '马欣怡',
    12: '潘冠臣', 13: '乔仕鑫', 14: '任书娴',
}

# 每轮：(先手, 后手, 结果)；结果 '1' 先手胜、'0' 后手胜、'0.5' 和棋
GAMES = {
    1: [(12, 6, '1'), (10, 4, '0'), (8, 1, '1'), (5, 11, '0'), (7, 13, '1'), (2, 9, '0')],
    2: [(6, 2, '1'), (4, 12, '0'), (1, 14, '0'), (11, 8, '1'), (13, 5, '0'), (9, 7, '0')],
    3: [(14, 12, '0'), (8, 4, '0'), (6, 10, '1'), (7, 11, '0'), (5, 9, '1'), (2, 1, '1')],
    4: [(12, 11, '1'), (4, 6, '1'), (14, 2, '1'), (10, 8, '0'), (7, 5, '0.5'), (9, 13, '0')],
    5: [(12, 5, '1'), (11, 4, '0'), (7, 14, '0'), (6, 8, '1'), (1, 13, '0'), (2, 10, '1')],
    6: [(13, 12, '0'), (4, 14, '1'), (11, 6, '0'), (5, 1, '1'), (2, 7, '0'), (10, 9, '0')],
    7: [(12, 7, '1'), (5, 4, '0'), (14, 6, '1'), (8, 13, '1'), (9, 11, '0.5'), (1, 10, '1')],
}

# 轮空（对手未到场）：每轮一人
BYES = {1: [14], 2: [10], 3: [13], 4: [1], 5: [9], 6: [8], 7: [2]}

RESULT = {'1': '1-0', '0': '0-1', '0.5': '½-½'}


def main():
    d = sqlite3.connect(DB)
    d.execute('DELETE FROM matches WHERE tournament_id=?', (TID,))
    d.execute('DELETE FROM players WHERE tournament_id=?', (TID,))

    names = [NO[no] for no in sorted(NO)]
    d.execute('UPDATE tournaments SET name=?, date=?, organizer=?, rules=?, time_limit=?,'
              ' chief_arbiter=?, participants=?, description=? WHERE id=?',
              (NAME, DATE, ORGANIZER, RULES, TIME_LIMIT, CHIEF, ','.join(names), DESC, TID))
    for no in sorted(NO):
        d.execute('INSERT INTO players(tournament_id, player_no, name, unit)'
                  ' VALUES(?,?,?,?)', (TID, no, NO[no], '个人'))

    n = 0
    for rnd in sorted(GAMES):
        for board, (b, w, code) in enumerate(GAMES[rnd], 1):
            d.execute('INSERT INTO matches(tournament_id, round, board_number, player1,'
                      ' player2, winner, result, date, board_record, swap_sequence,'
                      ' five_a, unplayed, walkover) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                      (TID, rnd, board, NO[b], NO[w], code, RESULT[code], DATE,
                       '', '', '', 0, 0))
            n += 1
        for no in BYES.get(rnd, []):
            d.execute('INSERT INTO matches(tournament_id, round, board_number, player1,'
                      ' player2, winner, result, date, board_record, swap_sequence,'
                      ' five_a, unplayed, walkover) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                      (TID, rnd, 99, NO[no], BYE, '1', '1-0', DATE, '', '', '', 0, 0))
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
        print('  %2d  %-4s %4.1f  对手分 %5.1f  中间 %5.1f  胜 %d'
              % (row['rank'], row['name'], row['score'], row['buch'], row['med'], row['wins']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
