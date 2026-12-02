import { describe, it, expect } from 'vitest';
import { msPickPid, msDropLocalDeletions } from './msMerge.js';

describe('月間の予定の付き合わせ(1202b)', () => {
  it('両方にある行は時刻の新しい方', () => {
    expect(msPickPid({ hasL: true, hasC: true, lv: 'L', cv: 'C', lt: 5, ct: 3 }).value).toBe('L');
    expect(msPickPid({ hasL: true, hasC: true, lv: 'L', cv: 'C', lt: 3, ct: 5 }).value).toBe('C');
    expect(msPickPid({ hasL: true, hasC: true, lv: 'L', cv: 'C', localNewerGlobal: false }).value).toBe('C');
  });
  it('手元で消した(手元の時刻が新しい)行は、クラウドから戻さない', () => {
    expect(msPickPid({ hasC: true, cv: 'C', lt: 9, ct: 3 }).keep).toBe(false);
  });
  it('クラウドで消した(クラウドの時刻が新しい)行は、手元から戻さない', () => {
    expect(msPickPid({ hasL: true, lv: 'L', lt: 3, ct: 9 }).keep).toBe(false);
  });
  it('時刻が同じ・無いときは今までどおり残す', () => {
    expect(msPickPid({ hasC: true, cv: 'C' })).toEqual({ keep: true, value: 'C' });
    expect(msPickPid({ hasL: true, lv: 'L', lt: 4, ct: 4 })).toEqual({ keep: true, value: 'L' });
  });
  it('その月の表が無い側は「消した」とみなさない', () => {
    expect(msPickPid({ hasC: true, cv: 'C', lt: 9, ct: 3, lMonth: false })).toEqual({ keep: true, value: 'C' });
    expect(msPickPid({ hasL: true, lv: 'L', lt: 3, ct: 9, cMonth: false })).toEqual({ keep: true, value: 'L' });
  });
  it('取り込み: 手元で消した行を外す(クラウドの方が新しければ外さない)', () => {
    const merged = { monthlyShifts: { '2026-12': { a: { '3_AM': '振' }, b: { '4_AM': '欠' } } }, _msTs: { '2026-12': { a: 5, b: 9 } } };
    const n = msDropLocalDeletions({ '2026-12': {} }, { '2026-12': { a: 8, b: 7 } }, merged);
    expect(n).toBe(1);
    expect(merged.monthlyShifts['2026-12']).toEqual({ b: { '4_AM': '欠' } });
    expect(merged._msTs['2026-12'].a).toBe(8);
  });
});
