import { describe, it, expect } from 'vitest';
import { drvKey, drvStaffIds, drvGap, drvKeyCar } from './driverMatch.js';

const STAFF = [
  { id: 's1', name: '見本 太郎' }, { id: 's2', name: '検査　花子 ' }, { id: 's3', name: '試験 次郎' }, { id: 's4', name: '試験 三郎' },
  { id: 's5', name: '見本 太郎', _to: '2026-01-31' }, // 同じ名前の前の行
];
describe('drvKey', () => { it('空白(全角も)を除く', () => { expect(drvKey(' 検査　花子 ')).toBe('検査花子'); expect(drvKey(null)).toBe(''); }); });
describe('drvStaffIds', () => {
  it('同じ名前(空白の有り無しは見ない)', () => {
    expect(drvStaffIds('検査 花子', STAFF)).toEqual(['s2']); // 職員の名前の後ろに空白
    expect(drvStaffIds('検査花子', STAFF)).toEqual(['s2']);
    expect(drvStaffIds('見本 太郎', STAFF)).toEqual(['s1', 's5']); // 同じ名前の行は全部(前と同じ)
  });
  it('姓だけ: その日の名簿で 1 人だけなら その方', () => {
    const active = STAFF.filter(x => !x._to);
    expect(drvStaffIds('検査', STAFF, active)).toEqual(['s2']);
    expect(drvStaffIds('見本', STAFF, active)).toEqual(['s1']);
    expect(drvStaffIds('試験', STAFF, active)).toEqual([]); // 2 人いるので決めない
  });
  it('フルネームで選んで、職員は姓だけ', () => { expect(drvStaffIds('見本 太郎', [{ id: 'x', name: '見本' }])).toEqual(['x']); });
  it('1 文字・空・いない名前は決めない', () => { expect(drvStaffIds('見', STAFF)).toEqual([]); expect(drvStaffIds('', STAFF)).toEqual([]); expect(drvStaffIds('別人', STAFF)).toEqual([]); });
});
describe('drvGap', () => {
  const plan = { cars: { c1: [{ pid: 1 }], c2: [{ pid: 2 }], c3: [] }, driver: { c1: '検査', c2: '別人', c3: '見本 太郎' } };
  const active = STAFF.filter(x => !x._to);
  it('入っていない運転者を足す・いない名前は miss・誰も乗っていない車は見ない', () => {
    const g = drvGap(plan, {}, STAFF, active);
    expect(g.add).toEqual({ a_c1_s2: true }); expect(g.names).toEqual(['検査']); expect(g.miss).toEqual(['別人']);
  });
  it('その車に運転者がもう入っていれば触らない', () => {
    const g = drvGap(plan, { a_c1_s3: true, a_c2_s1: true }, STAFF, active);
    expect(g.add).toEqual({}); expect(g.miss).toEqual([]);
  });
  it('送りを別に決めた日は送りも', () => {
    const p2 = { ...plan, dropMode: 'custom', drop: { cars: { c1: [{ pid: 1 }] }, driver: { c1: '見本' } } };
    const g = drvGap(p2, { a_c1_s2: true, a_c2_s1: true }, STAFF, active);
    expect(g.add).toEqual({ d_c1_s1: true });
  });
  it('送迎表が無いとき', () => { expect(drvGap(null, {}, STAFF)).toEqual({ add: {}, names: [], miss: [] }); });
});

describe('drvKeyCar(運転者の鍵から車の番号)', () => {
  const cars = ['car1', 'car10', 'car1700000000000'];
  const staff = ['ds1', 's1700000000001', 'ds_sync_m_12', 'ds_sync_abc'];
  it('ふつうの職員の番号', () => { expect(drvKeyCar('a_car1_ds1', cars, staff)).toBe('car1'); expect(drvKeyCar('d_car10_s1700000000001', cars, staff)).toBe('car10'); });
  it('スタッフ管理から入った職員(番号に _ がある)でも車の番号を読み違えない', () => {
    expect(drvKeyCar('a_car1_ds_sync_m_12', cars, staff)).toBe('car1');
    expect(drvKeyCar('d_car1700000000000_ds_sync_abc', cars, staff)).toBe('car1700000000000');
  });
  it('car1 と car10 を取り違えない', () => { expect(drvKeyCar('a_car10_ds_sync_abc', cars, staff)).toBe('car10'); });
  it('消した車(一覧に無い)は職員の番号から決める', () => { expect(drvKeyCar('a_carOld_ds_sync_m_12', cars, staff)).toBe('carOld'); });
  it('車も職員も分からないときは最後の _ まで', () => { expect(drvKeyCar('a_carX_zz9', [], [])).toBe('carX'); });
  it('形が違う鍵は空', () => { expect(drvKeyCar('x_car1_ds1', cars, staff)).toBe(''); expect(drvKeyCar('', cars, staff)).toBe(''); expect(drvKeyCar(null, cars, staff)).toBe(''); });
});
