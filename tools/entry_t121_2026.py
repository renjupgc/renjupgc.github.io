# -*- coding: utf-8 -*-
"""把 2026 河南省第六届智运会五子棋集训队选拔赛（成人组）录入 data/renju.db。

数据取自 data_t121_2026.py（由 zayu/t121.html 那张成绩表还原）：
31 人报名（7 号刘浩宇未出场），7 轮 88 局，31 号吴贝第 2 轮、29 号郭子路第 7 轮轮空。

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

import data_t121_2026 as D

DB = os.path.join(ROOT, 'data', 'renju.db')
TID = 121
DATE = D.DATE
BYE = '轮空'

# 结果码 -> (winner, result)
CODE = {
    '1:0': ('1', '1-0'),
    '0:1': ('0', '0-1'),
    '½:½': ('0.5', '½-½'),
    '1+:0-': ('0f', '+-'),
    '0-:1+': ('f0', '-+'),
}

ORGANIZER = '河南省全民健身中心'
RULES = '《中国五子棋竞赛规则》（2025版），成人各组执行指定塔拉山口-10开局规则'
TIME_LIMIT = '30分钟包干'
CHIEF = '赵严'

DESC = '\n\n'.join([
    '第六届全国智力运动会将于2027年9月至11月在重庆合川举办。为扎实推进河南省备战工作，'
    '择优遴选运动员组建省级集训队伍，以赛事选拔方式完成梯队初选，由河南省全民健身中心主办、'
    '河南省棋类协会承办、河南德弈五子棋俱乐部协办的第六届全国智力运动会河南省五子棋集训队'
    '选拔赛，于2026年11月27日至29日在郑州市粤港中州国际饭店举行。裁判长赵严。',

    '2023年以来省级赛事录取的优秀选手有资格参赛。竞赛分组为成人男子组、成人女子组。'
    '比赛采用国家体育总局棋牌运动管理中心审定的《中国五子棋竞赛规则》（2025版），'
    '成人各组执行指定塔拉山口-10开局规则，各组时限均采用30分钟包干制。比较积分排列名次，'
    '如积分相同则依次比较对手分、中间对手分、胜局区分名次，均为高者列前；如仍相同则涉及'
    '录取奖牌名次的进行加赛决定最终名次，否则并列名次。',

    '成人各组分别录取前八名颁发获奖证书，前三名颁发奖牌。成人男子组前六名、成人女子组'
    '前六名获得河南省五子棋集训队预选资格，经综合评定考核后成为省五子棋集训队正式运动员。',

    '本站只收录成人组条款。成人组实到 30 人，秩序册编号 1—31，其中 7 号刘浩宇未出场，'
    '列于末位。27 号闫震首轮对牛继扬弃权负，第 2 轮起不再编排；2 号耿石第 2 轮对刘林君'
    '弃权负；2、3、17、23、28 号自第 3 轮起未再出场，故第 3—6 轮每轮只排 24 人。'
    '共 7 轮，对局 88 局，31 号吴贝第 2 轮、29 号郭子路第 7 轮轮空。表内积分与名次按'
    '赛会公布的名次表录入，胜局数含轮空与对手弃权所得。',

    '资料取自RenjuNet，原文链接：http://www.ljrenju.com/news/cnhen2026/cmsg6hen.htm',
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
               ','.join(names), DESC, ''))
    for no in sorted(D.NO):
        d.execute('INSERT INTO players(tournament_id, player_no, name, unit)'
                  ' VALUES(?,?,?,?)', (TID, no, D.NO[no], ''))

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
