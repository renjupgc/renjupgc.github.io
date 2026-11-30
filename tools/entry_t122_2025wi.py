# -*- coding: utf-8 -*-
"""把 2025 年河南省五子棋（冬季）等级赛·公开组录入 data/renju.db。

数据取自 data_t122_2025wi.py：16 人、5 轮、40 局，无轮空与弃权。
只录公开组，3-7 级、8-9 级、10 级与无级组不计入本站。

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

import data_t122_2025wi as D

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 122
DATE = D.DATE
BYE = '轮空'

# 结果码 -> (winner, result)
CODE = {
    '1:0': ('1', '1-0'),
    '0:1': ('0', '0-1'),
    '½:½': ('0.5', '½-½'),
}

ORGANIZER = '河南省棋类协会'
RULES = '自由开局，三手可交换，五手二打'
TIME_LIMIT = '20分钟包干'
CHIEF = '姜林'

DESC = '\n\n'.join([
    '为贯彻落实《全民健身计划（2021-2025年）》和《“十五五”体育发展规划》相关要求，'
    '进一步普及河南省五子棋运动，提高五子棋运动竞技水平，培养优秀后备人才，由河南省'
    '棋类协会主办，河南德弈五子棋俱乐部承办，迪空间协办的河南省五子棋（冬季）等级赛'
    '于2026年2月8日在郑州市二七路与太康路交叉口迪空间举行。裁判长姜林，编排长赵严。',

    '组别设置有公开组、3-7级组、8-9级组、10级组以及无级A组（学龄前儿童，未上小学）、'
    '无级B组，报名人数较少的组别合并到临近组别进行比赛。本站只收录公开组：实到 16 人，'
    '共 5 轮 40 局，无轮空与弃权；级位各组不计入本站。公开组执行自由开局、三手可交换、'
    '五手二打，每盘 20 分钟包干。采用比较积分区分名次，积分高者列前；如积分相同则依次'
    '比较对手分、中间对手分、胜局数，均为高者列前。',

    '公开组录取前 8 名，前 3 名颁发证书、奖牌，4-8 名加发获奖证书。公开组第 1 名授予'
    '二段，第 2 至 4 名授予初段，第一名奖励小米智能音响一台，第 2 至 3 名奖励 A1 智能'
    '学习台灯，第 4 至 8 名奖励精美礼包。辛仲庙由 4 级棋士晋升初段。',

    '表内积分与名次按赛会公布的名次表录入；对手分、中间对手分与胜局数由本站按逐轮'
    '对阵重算，与成绩册一致。资料取自河南省棋类协会，原文链接：'
    'https://www.ljrenju.com/news/cnhen2026/hencl2025wi.htm',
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
                  (TID, no, D.NO[no], '郑州轻工业大学' if D.NO[no] == '邢腾飞' else ''))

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
    d.close()
    print('t%d 已录入：%d 人、%d 台（含轮空）' % (TID, len(names), n))
    return 0


if __name__ == '__main__':
    sys.exit(main())
