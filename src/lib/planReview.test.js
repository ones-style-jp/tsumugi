import { describe, it, expect } from 'vitest';
import { prSame, prGoalRows, prRowsSame, prSvcEvalCopied, prSvcEvalClear, prPeriod, prSvcPeriod } from './planReview.js';

const D = (y, m, d) => new Date(y, m - 1, d);
const GD = [{ key: 'longGoal', label: '長期目標', achKey: 'longAchieve' }, { key: 'shortGoal', label: '短期目標', achKey: 'shortAchieve' }];

describe('prSame / prGoalRows', () => {
  it('空白や改行の違いは 同じとみる・空どうしは 同じとしない', () => {
    expect(prSame('一人で 買い物に行く\n', '一人で買い物に行く')).toBe(false);
    expect(prSame(' 一人で買い物に行く\n', '一人で買い物に行く')).toBe(true);
    expect(prSame('', '')).toBe(false);
  });
  it('前回と同じ・変えた・空 を見分ける', () => {
    const r = prGoalRows({ longGoal: '杖で歩く', shortGoal: '新しい目標' }, { longGoal: '杖で歩く', shortGoal: '前の目標', longAchieve: '一部' }, GD);
    expect(r[0].same).toBe(true); expect(r[0].warn).toBe(false); expect(r[0].ach).toBe('一部');
    expect(r[1].same).toBe(false); expect(r[1].prevText).toBe('前の目標');
  });
  it('前回が 達成 なのに 同じ文のまま なら知らせる', () => {
    const r = prGoalRows({ shortGoal: '椅子から立つ' }, { shortGoal: '椅子から立つ', shortAchieve: '達成' }, GD);
    expect(r[1].warn).toBe(true); expect(r[0].empty).toBe(true); expect(r[0].same).toBe(false);
  });
});

describe('prRowsSame', () => {
  it('中身のある行だけ数える・並びが変わっても 同じ文なら 同じ', () => {
    const cur = [{ content: '体調の確認' }, { content: '下肢の運動' }, { content: '' }, { content: '新しい内容' }];
    const prev = [{ content: '下肢の運動' }, { content: '体調の確認' }, { content: '集団体操' }];
    expect(prRowsSame(cur, prev)).toEqual({ total: 3, same: 2 });
    expect(prRowsSame(null, null)).toEqual({ total: 0, same: 0 });
  });
});

describe('prSvcEvalCopied / prSvcEvalClear', () => {
  it('前回と同じ内容・同じ印の行だけ 写ったままとみる', () => {
    const prev = [{ content: 'A', jisshi: '実施', tassei: '達成', effect: '良い' }, { content: 'B', jisshi: '', tassei: '', effect: '' }];
    const cur = [{ content: 'A', jisshi: '実施', tassei: '達成', effect: '良い' }, { content: 'B' }, { content: 'C', jisshi: '実施' }];
    expect(prSvcEvalCopied(cur, prev)).toBe(1);
    expect(prSvcEvalCopied([{ content: 'A', jisshi: '実施', tassei: '一部', effect: '良い' }], prev)).toBe(0);
    expect(prSvcEvalClear(cur).every(r => !r.jisshi && !r.tassei && !r.effect)).toBe(true);
    expect(prSvcEvalClear(cur)[0].content).toBe('A');
  });
});

describe('prPeriod', () => {
  const prev = { longSetDate: '令和8年7月1日', longDueDate: '令和8年12月31日', shortSetDate: '令和8年7月1日', shortDueDate: '令和8年9月30日' };
  it('前回のまま なら 今回の案(作成日から・同じ長さ・月末まで)', () => {
    const p = prPeriod({ ...prev }, prev, D(2026, 12, 29));
    expect(p.stale).toBe(true);
    expect(p.next).toEqual({ longSetDate: '令和8年12月29日', longDueDate: '令和9年6月30日', shortSetDate: '令和8年12月29日', shortDueDate: '令和9年3月31日' });
    expect(p.items.find(x => x.k === 'long').months).toBe(6); expect(p.items.find(x => x.k === 'short').months).toBe(3);
  });
  it('月の 1 日からなら ちょうど 月末', () => {
    const p = prPeriod({ ...prev }, prev, D(2027, 1, 1));
    expect(p.next.shortDueDate).toBe('令和9年3月31日'); expect(p.next.longDueDate).toBe('令和9年6月30日');
  });
  it('直してあれば 何もしない', () => {
    const p = prPeriod({ longSetDate: '令和8年12月29日', longDueDate: '令和9年6月30日', shortSetDate: '令和8年12月29日', shortDueDate: '令和9年3月31日' }, prev, D(2026, 12, 29));
    expect(p.stale).toBe(false); expect(p.next).toEqual({});
  });
  it('片方だけ 前回のまま なら その目標だけ', () => {
    const p = prPeriod({ ...prev, shortSetDate: '令和8年12月29日', shortDueDate: '令和9年3月31日' }, prev, D(2026, 12, 29));
    expect(Object.keys(p.next).sort()).toEqual(['longDueDate', 'longSetDate']);
  });
  it('文字が違っても 終わりが 作成日より前なら 直す', () => {
    const p = prPeriod({ shortSetDate: '令和8年8月1日', shortDueDate: '令和8年10月31日' }, prev, D(2026, 12, 29));
    expect(p.items.find(x => x.k === 'short').stale).toBe(true); expect(p.items.find(x => x.k === 'long').stale).toBe(false);
  });
  it('月だけの書き方は 月だけで返す・その月のうちは 切れていない', () => {
    const pv = { shortSetDate: '令和8年10月', shortDueDate: '令和8年12月' };
    const p = prPeriod({ ...pv }, pv, D(2026, 12, 29));
    expect(p.next).toEqual({ shortSetDate: '令和8年12月', shortDueDate: '令和9年2月' });
    const q = prPeriod({ shortSetDate: '令和8年11月', shortDueDate: '令和8年12月' }, {}, D(2026, 12, 29));
    expect(q.stale).toBe(false);
  });
  it('前回に期間が無ければ 短期 3 か月・長期 6 か月(日は そのまま)', () => {
    const p = prPeriod({ shortSetDate: '令和8年1月5日', shortDueDate: '令和8年4月5日', longSetDate: '令和8年1月5日', longDueDate: '令和8年7月5日' }, {}, D(2026, 12, 29));
    expect(p.next).toEqual({ longSetDate: '令和8年12月29日', longDueDate: '令和9年6月29日', shortSetDate: '令和8年12月29日', shortDueDate: '令和9年3月29日' });
  });
  it('期間が どちらも空なら 触らない', () => {
    expect(prPeriod({}, prev, D(2026, 12, 29)).stale).toBe(false);
  });
  it('8 月 31 日の 6 か月後は 2 月の末日', () => {
    const p = prPeriod({ longSetDate: '令和8年3月1日', longDueDate: '令和8年8月30日' }, { longSetDate: '令和8年3月1日', longDueDate: '令和8年8月30日' }, D(2026, 8, 31));
    expect(p.next.longDueDate).toBe('令和9年2月28日');
  });
});

describe('prSvcPeriod', () => {
  const prev = [{ content: 'A', from: '令和8年7月1日', to: '令和8年12月31日' }, { content: 'B', from: '7月1日', to: '12月31日' }];
  it('前回と同じ文字の期間だけ 今回の期間に・書き方は その行に合わせる', () => {
    const cur = [{ content: 'A', from: '令和8年7月1日', to: '令和8年12月31日' }, { content: 'B', from: '7月1日', to: '12月31日' }, { content: 'C', from: '令和9年1月1日', to: '' }, { content: '', from: '令和8年7月1日', to: '' }];
    const r = prSvcPeriod(cur, prev, '令和8年12月29日', '令和9年6月30日');
    expect(r.changed).toBe(2);
    expect(r.rows[0]).toEqual({ content: 'A', from: '令和8年12月29日', to: '令和9年6月30日' });
    expect(r.rows[1]).toEqual({ content: 'B', from: '12月29日', to: '6月30日' });
    expect(r.rows[2]).toBe(cur[2]); expect(r.rows[3]).toBe(cur[3]);
  });
  it('前回に期間が無ければ 何もしない', () => {
    const cur = [{ content: 'A', from: '', to: '' }];
    expect(prSvcPeriod(cur, [{ content: 'A' }], '令和8年12月29日', '令和9年6月30日').changed).toBe(0);
  });
});
