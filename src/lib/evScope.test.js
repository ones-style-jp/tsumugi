import { describe, it, expect } from 'vitest';
import { evIsRepeat, evEndOf, evDaysOf, evKeepDays, evSameContent, evScopeGroup, evScopeOcc, evApplyScope, evSplitOccurrence, evSplitFrom } from './evScope';

// ★ 2026-11-30 trial667: 予定・タスク・申し送りを直すとき「どの日の分を直すか」の計算
const K = ['title', 'patientId'];
let _n = 0; const opts = () => ({ mkId: () => `new_${++_n}`, now: 'T1' });

describe('evDaysOf / evKeepDays(何日か続く行の日)', () => {
  it('その日だけ・何日か続く・消した日を除く・月をまたぐ', () => {
    expect(evDaysOf({ id: 'a', date: '2026-12-01' })).toEqual(['2026-12-01']);
    expect(evDaysOf({ id: 'a', date: '2026-11-29', endDate: '2026-12-02' })).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
    expect(evDaysOf({ id: 'a', date: '2026-12-01', endDate: '2026-12-04', skipDates: ['2026-12-02'] })).toEqual(['2026-12-01', '2026-12-03', '2026-12-04']);
  });
  it('繰り返しは空・タスクは終わりの日を見ない・終わりの日が前なら 1 日', () => {
    expect(evDaysOf({ id: 'a', date: '2026-12-01', repeat: 'weekly' })).toEqual([]);
    expect(evIsRepeat({ repeat: 'none' })).toBe(false);
    expect(evDaysOf({ id: 'a', kind: 'task', date: '2026-12-01', endDate: '2026-12-03' })).toEqual(['2026-12-01']);
    expect(evEndOf({ date: '2026-12-05', endDate: '2026-12-01' })).toBe('2026-12-05');
  });
  it('残す日に合わせて端を縮め、途中の抜けは消した日に入れる', () => {
    const e = { id: 'a', title: 'x', date: '2026-12-01', endDate: '2026-12-05' };
    expect(evKeepDays(e, ['2026-12-02', '2026-12-03'])).toEqual({ id: 'a', title: 'x', date: '2026-12-02', endDate: '2026-12-03' });
    expect(evKeepDays(e, ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'])).toEqual({ id: 'a', title: 'x', date: '2026-12-01', endDate: '2026-12-05', skipDates: ['2026-12-03'] });
    expect(evKeepDays(e, ['2026-12-04'])).toEqual({ id: 'a', title: 'x', date: '2026-12-04' });
    expect(evKeepDays(e, [])).toBeNull();
    expect(evKeepDays(e, ['2027-01-01'])).toBeNull();
  });
});

describe('evScopeGroup / evScopeOcc(同じものとして並べる行)', () => {
  const base = { id: 'm1', kind: 'memo', title: 'A', patientId: 3, date: '2026-12-01', endDate: '2026-12-02' };
  const list = [
    base,
    { id: 'm2', kind: 'memo', title: 'A', patientId: 3, date: '2026-12-05', copyOf: 'm1' },          // 写し(同じ中身)
    { id: 'm3', kind: 'memo', title: 'A（直した）', patientId: 3, date: '2026-12-06', copyOf: 'm1' }, // 写しを 1 つだけ直したもの
    { id: 'm4', kind: 'memo', title: 'A', patientId: 3, date: '2026-12-07' },                         // たまたま同じ文の別の申し送り
    { id: 'e1', title: 'A', patientId: 3, date: '2026-12-08', copyOf: 'm1' },                         // 種類が違う
    null,
  ];
  it('元が同じで中身が同じ行だけ', () => {
    const g = evScopeGroup(list, base, K, r => r.kind === 'memo');
    expect(g.map(r => r.id)).toEqual(['m1', 'm2']);
    expect(evScopeOcc(g)).toEqual([{ id: 'm1', iso: '2026-12-01' }, { id: 'm1', iso: '2026-12-02' }, { id: 'm2', iso: '2026-12-05' }]);
  });
  it('写しの側から開いても同じ組・繰り返しは組にしない', () => {
    expect(evScopeGroup(list, list[1], K, r => r.kind === 'memo').map(r => r.id)).toEqual(['m1', 'm2']);
    expect(evScopeGroup(list, { ...base, repeat: 'weekly' }, K)).toEqual([]);
  });
  it('空と未設定は同じ中身に数える', () => {
    expect(evSameContent({ title: 'A', patientId: '' }, { title: 'A' }, K)).toBe(true);
    expect(evSameContent({ title: 'A', patientId: 3 }, { title: 'A', patientId: '3' }, K)).toBe(true);
    expect(evSameContent({ title: 'A' }, { title: 'B' }, K)).toBe(false);
  });
});

describe('evApplyScope(選んだ日の分だけ直す)', () => {
  const m1 = { id: 'm1', kind: 'memo', title: 'A', by: '職員A', spId: 'sp1', spAt: '2026-12-01', date: '2026-12-01', endDate: '2026-12-03', _savedAt: 'T0' };
  const m2 = { id: 'm2', kind: 'memo', title: 'A', by: '職員A', date: '2026-12-05', copyOf: 'm1', _savedAt: 'T0' };
  const other = { id: 'x', kind: 'memo', title: 'Z', date: '2026-12-01', _savedAt: 'T0' };
  it('すべての日を選ぶと、番号はそのままで中身だけ変わる(行は増えない)', () => {
    const r = evApplyScope([m1, other, m2], { m1: ['2026-12-01', '2026-12-02', '2026-12-03'], m2: ['2026-12-05'] }, { title: 'B' }, opts());
    expect(r.list.length).toBe(3); expect(r.created).toEqual([]);
    expect(r.list.map(e => e.id)).toEqual(['m1', 'x', 'm2']);
    expect(r.list[0]).toEqual({ ...m1, title: 'B', _savedAt: 'T1' });
    expect(r.list[1]).toBe(other);
    expect(r.list[2].title).toBe('B'); expect(r.list[2].copyOf).toBe('m1');
  });
  it('途中の 1 日だけ → 元の行はその日を抜き、その日は新しい番号の行になる', () => {
    const r = evApplyScope([m1, m2], { m1: ['2026-12-02'] }, { title: 'B' }, { ...opts(), drop: ['spId', 'spAt'] });
    expect(r.list.length).toBe(3);
    const base = r.list.find(e => e.id === 'm1'); const nw = r.created[0];
    expect(base.title).toBe('A'); expect(base.date).toBe('2026-12-01'); expect(base.endDate).toBe('2026-12-03'); expect(base.skipDates).toEqual(['2026-12-02']); expect(base.spId).toBe('sp1'); expect(base._savedAt).toBe('T1');
    expect(nw.id).not.toBe('m1'); expect(nw.title).toBe('B'); expect(nw.date).toBe('2026-12-02'); expect(nw.endDate).toBeUndefined(); expect(nw.skipDates).toBeUndefined();
    expect(nw.copyOf).toBe('m1'); expect(nw.spId).toBeUndefined(); expect(nw.by).toBe('職員A');
    expect(r.list.find(e => e.id === 'm2')).toBe(m2);
    // どの日にも 1 行だけ当たる
    ['2026-12-01', '2026-12-02', '2026-12-03'].forEach(d => expect(r.list.filter(e => evDaysOf(e).includes(d)).length).toBe(1));
  });
  it('端の日だけ → 元の行は縮む。写しの元は元の元(copyOf)を引き継ぐ', () => {
    const r = evApplyScope([m1], { m1: ['2026-12-03'] }, { title: 'B' }, opts());
    expect(r.list.find(e => e.id === 'm1').endDate).toBe('2026-12-02'); expect(r.created[0].date).toBe('2026-12-03');
    const r2 = evApplyScope([{ ...m2, endDate: '2026-12-06' }], { m2: ['2026-12-06'] }, { title: 'B' }, opts());
    expect(r2.created[0].copyOf).toBe('m1'); expect(r2.list.find(e => e.id === 'm2').endDate).toBeUndefined();
  });
  it('選んだ日が離れていても新しい行は 1 つ(間の日は消した日)・中身は行ごとに決められる・extra を入れる', () => {
    const r = evApplyScope([m1], { m1: ['2026-12-01', '2026-12-03'] }, rec => ({ title: `${rec.title}!` }), { ...opts(), extra: { notify: false } });
    expect(r.created.length).toBe(1); const nw = r.created[0];
    expect(nw.title).toBe('A!'); expect(nw.date).toBe('2026-12-01'); expect(nw.endDate).toBe('2026-12-03'); expect(nw.skipDates).toEqual(['2026-12-02']); expect(nw.notify).toBe(false);
    const base = r.list.find(e => e.id === 'm1'); expect(base.date).toBe('2026-12-02'); expect(base.endDate).toBeUndefined();
  });
  it('その行に無い日・繰り返しの行・選んでいない行は変えない', () => {
    const rep = { id: 'r', title: 'A', date: '2026-12-01', repeat: 'weekly' };
    const r = evApplyScope([m1, rep], { m1: ['2027-01-01'], r: ['2026-12-01'], zz: ['2026-12-01'] }, { title: 'B' }, opts());
    expect(r.list[0]).toBe(m1); expect(r.list[1]).toBe(rep); expect(r.changed).toEqual([]); expect(r.created).toEqual([]);
  });
});

describe('繰り返しの「この回だけ」「この日から先」', () => {
  const t = { id: 't1', kind: 'task', title: '月末の締め', date: '2026-11-02', repeat: 'weekly', repeatEvery: 1, repeatUntil: '2027-03-31', skipDates: ['2026-11-09', '2026-12-14'], notify: true,
    done: { '2026-11-16': { by: '職員A', at: 'a' }, '2026-11-30': { by: '職員B', at: 'b' }, '2026-12-07': { off: true, by: '職員B', at: 'c' } }, _savedAt: 'T0' };
  it('この回だけ: 元はその日を消した日に足す・新しい行は繰り返しなしの 1 日で、その回の済みだけ持つ', () => {
    const r = evSplitOccurrence(t, '2026-11-30', { title: '月末の締め（早め）' }, { ...opts(), extra: { notify: false } });
    expect(r.base.id).toBe('t1'); expect(r.base.title).toBe('月末の締め'); expect(r.base.skipDates).toEqual(['2026-11-09', '2026-11-30', '2026-12-14']); expect(r.base.repeat).toBe('weekly');
    expect(r.one.id).not.toBe('t1'); expect(r.one.date).toBe('2026-11-30'); expect(r.one.title).toBe('月末の締め（早め）'); expect(r.one.kind).toBe('task');
    expect(r.one.repeat).toBeUndefined(); expect(r.one.repeatUntil).toBeUndefined(); expect(r.one.skipDates).toBeUndefined();
    expect(r.one.done).toEqual({ '2026-11-30': { by: '職員B', at: 'b' } }); expect(r.one.copyOf).toBe('t1'); expect(r.one.notify).toBe(false);
    const r2 = evSplitOccurrence(t, '2026-11-23', { title: 'x' }, opts()); expect(r2.one.done).toBeUndefined();
    expect(evSplitOccurrence({ id: 'a', date: '2026-12-01' }, '2026-12-01', {}, opts())).toBeNull();
  });
  it('この日から先: 元は前の日で終わり・新しい行はその日から同じ繰り返し。消した日と済みを日付で分ける', () => {
    const r = evSplitFrom(t, '2026-11-30', { title: '月末の締め（新）' }, { ...opts(), extra: { notify: false } });
    expect(r.base.id).toBe('t1'); expect(r.base.repeatUntil).toBe('2026-11-29'); expect(r.base.skipDates).toEqual(['2026-11-09']); expect(r.base.title).toBe('月末の締め');
    expect(r.tail.date).toBe('2026-11-30'); expect(r.tail.repeat).toBe('weekly'); expect(r.tail.repeatUntil).toBe('2027-03-31'); expect(r.tail.skipDates).toEqual(['2026-12-14']);
    expect(Object.keys(r.tail.done)).toEqual(['2026-11-30', '2026-12-07']); expect(r.tail.title).toBe('月末の締め（新）'); expect(r.tail.copyOf).toBe('t1');
  });
  it('最初の回から先 = すべて なので分けない', () => {
    expect(evSplitFrom(t, '2026-11-02', { title: 'x' }, opts())).toBeNull();
    expect(evSplitFrom(t, '2026-10-01', { title: 'x' }, opts())).toBeNull();
  });
});
