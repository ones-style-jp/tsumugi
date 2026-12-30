import { describe, it, expect } from 'vitest';
import { exValDone, exDoneOn, exKindCount, exKindFreqWord, exKindCountTop, exKindCountLine, exKindsInText, exKindCountFor, planCountRange, planMonthRange } from './exKindCount.js';

const slots = [
  { id: 'm1', name: '①バイク' }, { id: 'm2', name: '②レッグプレス' }, { id: 'm3', name: '③ホットパック' },
  { id: 's1', name: '個別①', type: 'individual' }, { id: 's2', name: '個別②', type: 'individual' },
];
const menu = [{ id: 'i1', name: '片足立ち' }, { id: 'i2', name: 'スクワット' }, { id: 'i3', name: 'お楽しみ' }];
const opt = { slots, menu, kinds: {} };
const rec = (ex) => ({ status: '出席', exercises: ex });

describe('exValDone', () => {
  it('○・数値は行った / 空・×・ーは行っていない', () => {
    expect(exValDone('○')).toBe(true); expect(exValDone('5分')).toBe(true); expect(exValDone(10)).toBe(true);
    expect(exValDone('')).toBe(false); expect(exValDone(null)).toBe(false); expect(exValDone('×')).toBe(false); expect(exValDone('ー')).toBe(false); expect(exValDone(' - ')).toBe(false);
  });
});

describe('exDoneOn', () => {
  it('マシン運動は 値のある項目・個別運動は 枠に入っている運動', () => {
    const d = exDoneOn(rec({ m1: '5', m2: '×', s1: { itemId: 'i1', value: '○' }, s2: { itemId: 'i2', value: '' } }), opt);
    expect(d.map(x => x.name)).toEqual(['①バイク', '片足立ち']);
  });
  it('枠の運動は effId で決める(値だけ入っていて 運動が既定のとき)', () => {
    const d = exDoneOn(rec({ s1: { value: '10' } }), { ...opt, effId: (cur, slotId) => (slotId === 's1' ? 'i2' : '') });
    expect(d.map(x => x.name)).toEqual(['スクワット']);
  });
  it('同じ運動が 2 つの枠にあっても 1 つ・運動の記録が無い記録は 空', () => {
    expect(exDoneOn(rec({ s1: { itemId: 'i1', value: '○' }, s2: { itemId: 'i1', value: '○' } }), opt).length).toBe(1);
    expect(exDoneOn(rec(undefined), opt)).toEqual([]); expect(exDoneOn(null, opt)).toEqual([]);
  });
});

describe('exKindCount', () => {
  const recs = [
    rec({ m1: '5', m2: '20', s1: { itemId: 'i1', value: '○' } }),
    rec({ m1: '5', m2: '×', s1: { itemId: 'i2', value: '10' } }),
    rec({ m1: 'ー', m2: '20', m3: '○' }),
    rec({}),
  ];
  const res = exKindCount(recs, opt);
  it('通所の回数と 運動の記録がある回', () => { expect(res.visits).toBe(4); expect(res.withEx).toBe(3); });
  it('種類ごとに 行った通所の数(同じ日に 同じ種類が 2 つあっても 1 回)', () => {
    const by = Object.fromEntries(res.rows.map(r => [r.key, r.n]));
    expect(by).toEqual({ leg: 3, balance: 1, endurance: 2, relax: 1 });
    expect(res.rows.find(r => r.key === 'leg').names).toEqual(['②レッグプレス', 'スクワット']);
    expect(res.rows.find(r => r.key === 'relax').notTraining).toBe(true);
  });
  it('お店が決めた種類が先・種類の分からない運動は rest', () => {
    const r2 = exKindCount([rec({ m1: '5', s1: { itemId: 'i3', value: '○' } })], { ...opt, kinds: { m1: 'gait' } });
    expect(r2.rows.map(r => r.key)).toEqual(['gait']); expect(r2.rest).toEqual([{ name: 'お楽しみ', n: 1 }]);
  });
  it('空でも落ちない', () => { expect(exKindCount(null, opt)).toEqual({ visits: 0, withEx: 0, rows: [], rest: [] }); });
});

describe('回数の言葉と AI に渡す行', () => {
  it('exKindFreqWord', () => {
    expect(exKindFreqWord(8, 8)).toBe('毎回'); expect(exKindFreqWord(6, 8)).toBe('ほとんどの回'); expect(exKindFreqWord(4, 8)).toBe('半分ほどの回'); expect(exKindFreqWord(2, 8)).toBe('ときどき');
    expect(exKindFreqWord(1, 1)).toBe(''); expect(exKindFreqWord(0, 8)).toBe('');
  });
  const res = { visits: 8, withEx: 8, rows: [
    { key: 'leg', mon: '下肢の筋力', n: 8 }, { key: 'balance', mon: 'バランス', n: 2 }, { key: 'endurance', mon: '持久力', n: 6 }, { key: 'relax', mon: '温め・ほぐし', n: 8, notTraining: true }] };
  it('多い順・温め ほぐしは入れない', () => { expect(exKindCountTop(res).map(r => r.key)).toEqual(['leg', 'endurance', 'balance']); });
  it('数字つき(予定が終わっている方)', () => { expect(exKindCountLine(res)).toBe('通所 8 回のうち: 下肢の筋力 8回（毎回）／持久力 6回／バランス 2回'); });
  it('予定が残っている方は 数字を入れない', () => {
    const t = exKindCountLine(res, { noCount: true }); expect(t).toBe('下肢の筋力: 毎回／持久力: ほとんどの回／バランス: ときどき'); expect(/\d/.test(t)).toBe(false);
  });
  it('運動の記録が無い回があるときは 分けて書く・1 回だけは「毎回」と書かない', () => {
    expect(exKindCountLine({ ...res, visits: 9 })).toMatch(/^通所 9 回のうち 運動の記録がある 8 回について: /);
    expect(exKindCountLine({ visits: 1, withEx: 1, rows: [{ key: 'leg', mon: '下肢の筋力', n: 1 }] })).toBe('通所 1 回のうち: 下肢の筋力 1回');
    expect(exKindCountLine({ visits: 1, withEx: 1, rows: [{ key: 'leg', mon: '下肢の筋力', n: 1 }] }, { noCount: true })).toBe('下肢の筋力');
  });
  it('運動の記録が無ければ 渡さない', () => { expect(exKindCountLine({ visits: 5, withEx: 0, rows: [] })).toBe(''); expect(exKindCountLine(null)).toBe(''); });
});

describe('exKindsInText', () => {
  it('行うことの言葉に当てる(目的の「歩行の安定」は 歩行に数えない)', () => {
    expect(exKindsInText('マシンを使った下肢の筋力運動で、立ち上がりと歩行の安定を図る')).toEqual(['leg']);
    expect(exKindsInText('有酸素運動（自転車こぎ等）で、長く歩ける持久力を保つ')).toEqual(['endurance']);
    expect(exKindsInText('体幹とバランスの運動で、ふらつかずに歩ける体をつくる')).toEqual(['trunk', 'balance']);
    expect(exKindsInText('下肢の筋力向上訓練と歩行訓練を行う')).toEqual(['leg', 'gait']);
    expect(exKindsInText('運動前後に血圧・脈拍を測り、体調に合わせて運動量を調整する')).toEqual([]);
    expect(exKindsInText('')).toEqual([]);
  });
});

describe('exKindCountFor', () => {
  const res = { visits: 8, withEx: 8, rows: [{ key: 'leg', label: '下肢筋力', n: 8 }] };
  it('行の種類ごとの回数・お店に その種類の運動が無ければ 出さない', () => {
    expect(exKindCountFor(res, ['leg', 'balance', 'oral'], new Set(['leg', 'balance']))).toEqual([{ key: 'leg', label: '下肢筋力', n: 8 }, { key: 'balance', label: 'バランス', n: 0 }]);
    expect(exKindCountFor(res, ['relax'], new Set(['relax']))).toEqual([]); expect(exKindCountFor(null, ['leg'], new Set())).toEqual([]);
  });
});

describe('planCountRange', () => {
  it('作成日から 今日まで・次の計画書があれば その前の日まで', () => {
    expect(planCountRange('2026-10-01', '', '2026-12-30')).toEqual({ from: '2026-10-01', to: '2026-12-30', clipped: false });
    expect(planCountRange('2026-10-01', '2026-12-20', '2026-12-30')).toEqual({ from: '2026-10-01', to: '2026-12-19', clipped: false });
    expect(planCountRange('2026-10-01', '2027-01-01', '2026-12-30')).toEqual({ from: '2026-10-01', to: '2026-12-30', clipped: false });
    expect(planCountRange('2026-10-01', '2026-10-01', '2026-12-30')).toEqual({ from: '2026-10-01', to: '2026-12-30', clipped: false });
  });
  it('まだ始まっていない・作成日が無い = null ／ 12 か月より長いときは 直近の 12 か月', () => {
    expect(planCountRange('2027-01-05', '', '2026-12-30')).toBe(null); expect(planCountRange('', '', '2026-12-30')).toBe(null);
    expect(planCountRange('2025-04-01', '', '2026-12-30')).toEqual({ from: '2025-12-31', to: '2026-12-30', clipped: true });
    expect(planCountRange('2026-01-01', '2026-01-01', '2026-01-01')).toEqual({ from: '2026-01-01', to: '2026-01-01', clipped: false });
  });
});

describe('planMonthRange(運動器機能向上計画書の i か月目)', () => {
  it('期間の始まりの月から数える・始まりと終わりと今日で切る', () => {
    expect(planMonthRange('2026-10-15', '2027-01-14', 0, '10月', '2026-12-30')).toEqual({ from: '2026-10-15', to: '2026-10-31' });
    expect(planMonthRange('2026-10-15', '2027-01-14', 1, '11月', '2026-12-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(planMonthRange('2026-10-15', '2027-01-14', 2, '12月', '2026-12-30')).toEqual({ from: '2026-12-01', to: '2026-12-30' });
  });
  it('年をまたぐ・欄の月を書きかえたら その月・まだ来ていない月は null', () => {
    expect(planMonthRange('2026-12-01', '2027-02-28', 1, '1月', '2027-01-20')).toEqual({ from: '2027-01-01', to: '2027-01-20' });
    expect(planMonthRange('2026-12-01', '2027-02-28', 2, '2月', '2027-01-20')).toBe(null);
    expect(planMonthRange('2026-10-01', '2026-12-31', 0, '11月', '2026-12-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(planMonthRange('2026-10-01', '', 1, '', '2026-12-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(planMonthRange('', '', 0, '10月', '2026-12-30')).toBe(null);
  });
});
