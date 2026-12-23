import { describe, it, expect } from 'vitest';
import { autoDeleteYearsOf, autoDeleteIsoOf, autoDeleteSoon, daysBetweenIso } from './autoDeleteNotice.js';

describe('退所後の自動削除: 消える日', () => {
  it('年数は 2 か 5 だけ(前の形 autoDeleteAfter5Years も)', () => {
    expect(autoDeleteYearsOf({ autoDeleteYears: 2 })).toBe(2); expect(autoDeleteYearsOf({ autoDeleteYears: 5 })).toBe(5);
    expect(autoDeleteYearsOf({ autoDeleteAfter5Years: true })).toBe(5); expect(autoDeleteYearsOf({ autoDeleteYears: 0, autoDeleteAfter5Years: true })).toBe(0);
    expect(autoDeleteYearsOf({ autoDeleteYears: 3 })).toBe(0); expect(autoDeleteYearsOf({})).toBe(0); expect(autoDeleteYearsOf(null)).toBe(0);
  });
  it('利用終了日 + 年数', () => {
    expect(autoDeleteIsoOf({ endDate: '2024-12-28', autoDeleteYears: 2 }, '2026-12-21')).toBe('2026-12-28');
    expect(autoDeleteIsoOf({ endDate: '2022-01-05', autoDeleteYears: 5 }, '2026-12-21')).toBe('2027-01-05');
  });
  it('決められないとき(設定なし・終了日なし・年がおかしい)', () => {
    expect(autoDeleteIsoOf({ endDate: '2024-12-28' }, '2026-12-21')).toBe('');
    expect(autoDeleteIsoOf({ autoDeleteYears: 2 }, '2026-12-21')).toBe('');
    expect(autoDeleteIsoOf({ endDate: '0202-12-28', autoDeleteYears: 2 }, '2026-12-21')).toBe('');
    expect(autoDeleteIsoOf({ endDate: '2031-12-28', autoDeleteYears: 2 }, '2026-12-21')).toBe('');
  });
  it('日数', () => { expect(daysBetweenIso('2026-12-21', '2026-12-28')).toBe(7); expect(daysBetweenIso('2026-12-21', '2027-01-05')).toBe(15); expect(daysBetweenIso('', '2027-01-05')).toBe(null); });
});

describe('もうすぐ消える方', () => {
  const ps = [
    { id: 1, name: '見本 A', status: '利用終了', endDate: '2024-12-28', autoDeleteYears: 2 },   // あと 7 日
    { id: 2, name: '見本 B', status: '利用終了', endDate: '2022-01-05', autoDeleteYears: 5 },   // あと 15 日(年をまたぐ)
    { id: 3, name: '見本 C', status: '利用終了', endDate: '2025-06-30', autoDeleteYears: 2 },   // まだ先
    { id: 4, name: '見本 D', status: '利用終了', endDate: '2024-12-28' },                        // 削除しない
    { id: 5, name: '見本 E', status: '利用中' },
    { id: 6, name: '見本 F', status: '利用終了', endDate: '2024-12-20', autoDeleteYears: 2 },   // もう過ぎた(次に開いたとき)
  ];
  it('30 日前から・近い順', () => { const r = autoDeleteSoon(ps, '2026-12-21'); expect(r.map(x => x.id)).toEqual([6, 1, 2]); expect(r.map(x => x.daysLeft)).toEqual([-1, 7, 15]); expect(r[1].delIso).toBe('2026-12-28'); });
  it('日数を変えられる', () => { expect(autoDeleteSoon(ps, '2026-12-21', 7).map(x => x.id)).toEqual([6, 1]); expect(autoDeleteSoon(ps, '2026-11-01').length).toBe(0); });
  it('空でも落ちない', () => { expect(autoDeleteSoon(null, '2026-12-21')).toEqual([]); expect(autoDeleteSoon([null], '2026-12-21')).toEqual([]); });
});
