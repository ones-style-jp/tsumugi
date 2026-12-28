import { describe, it, expect } from 'vitest';
import { monAsOf, monFitSplit, monMidRule, monDropFuture, monUseSentence, monAiUseLine, monMidCount } from './monAsOf';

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
  it('月の途中: きょうの日付・予定の回数と並べて書かせない・月が終わったような言い方をさせない(trial837)', () => {
    const t = monMidRule({ m: 12, today: 24, dim: 31, mid: true, planned: 4, plannedSoFar: 3 });
    expect(t).toContain('きょうは12月24日'); expect(t).toContain('12月25日〜31日');
    expect(t).toContain('12月24日までに○回ご利用'); expect(t).toContain('予定の回数と並べて書かない'); expect(t).toContain('月の残りの予定 1回はまだ来ていない');
    expect(t).toContain('「月を通して」'); expect(t).toContain('12月24日までのところ');
    expect(t).not.toContain('12月24日までの予定3回のうち');
  });
  it('残りの予定が無ければ 残りの予定の文は足さない', () => {
    const t = monMidRule({ m: 12, today: 24, dim: 31, mid: true, planned: 3, plannedSoFar: 3 }); expect(t).not.toContain('月の残りの予定');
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

describe('monUseSentence(通所の回数の決まった文・trial837)', () => {
  const base = { month: '2026年12月', asOfDay: 24, planned: 4, plannedSoFar: 3, attended: 3, shukseki: 3, furikae: 0, rinji: 0, absent: 0, kyushi: 0 };
  it('月の途中は 予定の回数と並べない(残り 1 回があっても「4回のうち3回」と書かない)', () => {
    const t = monUseSentence({ ...base, mid: true });
    expect(t).toBe('2026年12月は24日までに3回ご利用いただきました（出席3回）。'); expect(t).not.toContain('のうち');
  });
  it('月の途中で 欠席の記録があれば お休みの回数を添える', () => {
    expect(monUseSentence({ ...base, mid: true, attended: 2, shukseki: 2, absent: 1 })).toBe('2026年12月は24日までに2回ご利用いただきました（出席2回）。お休みは1回でした。');
  });
  it('月が終わっていれば 今までどおり 予定の回数に対して書く', () => {
    expect(monUseSentence({ ...base, mid: false, attended: 3, shukseki: 2, furikae: 1 })).toBe('2026年12月は予定4回のうち3回ご利用いただきました（出席2回・振替1回）。');
  });
});

describe('monAiUseLine(AI に渡す 通所実績の行・trial837)', () => {
  const base = { asOfDay: 24, planned: 4, plannedSoFar: 3, attended: 3, shukseki: 3, furikae: 0, rinji: 0, absent: 0, kyushi: 0 };
  it('月の途中は 予定の回数(分母)を渡さず、残りの予定は「まだ来ていない」と渡す', () => {
    const t = monAiUseLine({ ...base, mid: true }, 12);
    expect(t).toContain('12月24日までに3回ご利用'); expect(t).toContain('お休み（欠席・長期のお休みの記録がある回）は0回'); expect(t).toContain('まだ来ていない予定が1回');
    expect(t).not.toMatch(/予定\d+回（基本利用日/); expect(t).toContain('「○回のうち○回」「○回中○回」とは書かない');
  });
  it('月の途中で 一度も通所なし', () => { expect(monAiUseLine({ ...base, mid: true, attended: 0, shukseki: 0 }, 12)).toContain('※12月24日まで一度も通所なし'); });
  it('月が終わっていれば 今までどおり', () => {
    const t = monAiUseLine({ ...base, mid: false, attended: 4, shukseki: 4 }, 11);
    expect(t).toContain('予定4回（基本利用日の数・休業日を除く）のうち4回ご利用'); expect(t).not.toContain('までに');
  });
});

describe('monMidCount(月の途中の文に残った「○回のうち○回」を直す網・trial837)', () => {
  const mid = { mid: true, today: 24, dim: 31, m: 12 };
  it('「予定4回のうち3回ご利用」→「3回ご利用」', () => {
    expect(monMidCount('12月24日までの予定4回のうち3回ご利用いただきました。', mid)).toBe('12月24日までに3回ご利用いただきました。');
    expect(monMidCount('今月は4回中3回のご利用でした。', mid)).toBe('今月は3回のご利用でした。');
    expect(monMidCount('予定４回のうち、３回通所されました。', mid)).toBe('３回通所されました。');
  });
  it('利用の回数でない数え方は そのまま', () => {
    const t = '3回のうち1回は早めに帰宅されました。'; expect(monMidCount(t, mid)).toBe(t);
  });
  it('月が終わっていれば 触らない', () => {
    const t = '予定4回のうち3回ご利用いただきました。'; expect(monMidCount(t, { mid: false, today: 30, dim: 30, m: 11 })).toBe(t);
  });
});
