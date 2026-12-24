import { describe, it, expect } from 'vitest';
import { monAsOf, monFitSplit, monMidRule, monDropFuture } from './monAsOf';

describe('monAsOf(対象月が どこまで進んでいるか)', () => {
  it('今月で月末より前 = 月の途中', () => {
    const a = monAsOf(2026, 12, new Date(2026, 11, 24, 10, 0));
    expect(a).toEqual({ cur: true, dim: 31, today: 24, mid: true, untilIso: '2026-12-24' });
  });
  it('今月の月末 = 途中ではない', () => { expect(monAsOf(2026, 12, new Date(2026, 11, 31)).mid).toBe(false); });
  it('前の月 = 月末まで', () => {
    const a = monAsOf(2026, 11, new Date(2026, 11, 24));
    expect(a.cur).toBe(false); expect(a.mid).toBe(false); expect(a.today).toBe(30); expect(a.untilIso).toBe('2026-11-30');
  });
  it('年をまたいだ前の月(1 月に 12 月分)', () => { const a = monAsOf(2026, 12, new Date(2027, 0, 5)); expect(a.cur).toBe(false); expect(a.today).toBe(31); });
  it('先の月は 1 日も進んでいない', () => { const a = monAsOf(2027, 1, new Date(2026, 11, 24)); expect(a.today).toBe(0); expect(a.mid).toBe(false); });
});

describe('monFitSplit(体力測定を 当月の分と その前に分ける)', () => {
  const recs = [{ date: '2026-09-10', id: 'a' }, { date: '2026-12-08', id: 'b' }, { date: '2026-12-28', id: 'c' }, { date: '2026-11-02', id: 'd' }, { date: '', id: 'x' }, null];
  it('当月は きょうまでの分だけ・その前は いちばん新しい 1 件', () => {
    const r = monFitSplit(recs, 2026, 12, '2026-12-24');
    expect(r.inMonth.map(x => x.id)).toEqual(['b']); expect(r.prev.id).toBe('d');
  });
  it('当月に測定が無ければ 当月の分は空(前の月の測定を 当月のことにしない)', () => {
    const r = monFitSplit(recs, 2026, 10, '2026-10-31'); expect(r.inMonth).toEqual([]); expect(r.prev.id).toBe('a');
  });
  it('一覧が無くても落ちない', () => { expect(monFitSplit(null, 2026, 12)).toEqual({ inMonth: [], prev: null }); });
});

describe('monMidRule(月の途中のときだけ AI に渡す決まり)', () => {
  it('月の途中: きょうの日付・きょうまでの予定・月全体と比べない', () => {
    const t = monMidRule({ m: 12, today: 24, dim: 31, mid: true, planned: 4, plannedSoFar: 3 });
    expect(t).toContain('きょうは12月24日'); expect(t).toContain('12月25日〜31日'); expect(t).toContain('12月24日までの予定3回のうち'); expect(t).toContain('「4回のうち」と書かない');
  });
  it('残りの予定が無ければ 月全体との比べの文は足さない', () => {
    const t = monMidRule({ m: 12, today: 24, dim: 31, mid: true, planned: 3, plannedSoFar: 3 }); expect(t).not.toContain('月全体の回数');
  });
  it('月が終わっていれば 空', () => { expect(monMidRule({ m: 11, today: 30, dim: 30, mid: false, planned: 4, plannedSoFar: 4 })).toBe(''); });
});

describe('monDropFuture(きょうより先の日付に触れた文を落とす)', () => {
  const a = { m: 12, today: 24, dim: 31, mid: true };
  it('先の日付の文だけ落とす', () => {
    const t = '12月22日の通所では運動に取り組まれました。12月25日の振替では数値の記録はありません。１２月２８日は活動意欲も感じられました。今後も見守っていきます。';
    expect(monDropFuture(t, a)).toBe('12月22日の通所では運動に取り組まれました。今後も見守っていきます。');
  });
  it('月の付かない日付も', () => { expect(monDropFuture('17日はお休みでした。28日は通所されました。', a)).toBe('17日はお休みでした。'); });
  it('長さ・回数の「日」は日付ではない', () => { expect(monDropFuture('入院は30日間でした。週に3日ほど運動されています。', a)).toBe('入院は30日間でした。週に3日ほど運動されています。'); });
  it('きょうの日付・ほかの月の日付は残す', () => { expect(monDropFuture('12月24日はお休みでした。11月28日の退院の後は落ち着いています。', a)).toBe('12月24日はお休みでした。11月28日の退院の後は落ち着いています。'); });
  it('月が終わっていれば 何もしない', () => { const t = '12月28日は通所されました。'; expect(monDropFuture(t, { m: 12, today: 31, dim: 31, mid: false })).toBe(t); });
  it('空・null', () => { expect(monDropFuture('', a)).toBe(''); expect(monDropFuture(null, a)).toBe(''); });
});
