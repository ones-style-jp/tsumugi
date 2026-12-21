import { describe, it, expect } from 'vitest';
import { cbNextYear, cbNextIso } from './cbNextYear.js';

describe('連絡帳の次回の年(年をまたぐ)', () => {
  it('12 月の連絡帳の次回 1 月は 次の年', () => {
    expect(cbNextYear(1, 5, '2026-12-28', 2026)).toBe(2027);
    expect(cbNextIso('1月5日（火）', '2026-12-28', 2026)).toBe('2027-01-05');
    expect(cbNextIso('1月4日（月）', '2026-12-26')).toBe('2027-01-04');
  });
  it('同じ年の先の日は そのまま', () => {
    expect(cbNextIso('12月30日（水）', '2026-12-28', 2026)).toBe('2026-12-30');
    expect(cbNextIso('6月12日（金）', '2026-06-10')).toBe('2026-06-12');
  });
  it('先の 1 月の連絡帳(記録がまだ無く 年の手がかりが無い)は 連絡帳の日付の年', () => {
    expect(cbNextIso('1月6日（水）', '2027-01-04', undefined)).toBe('2027-01-06');
    expect(cbNextIso('1月6日（水）', '2027-01-04', 2026)).toBe('2027-01-06'); // 記録の年より 連絡帳の日付
  });
  it('数日前の日付に直してある古い上書きは 同じ年のまま', () => {
    expect(cbNextIso('12月20日（日）', '2026-12-28', 2026)).toBe('2026-12-20');
    expect(cbNextIso('1月3日', '2027-01-10')).toBe('2027-01-03');
  });
  it('連絡帳の日付と同じ日は 同じ年', () => { expect(cbNextIso('12月28日', '2026-12-28')).toBe('2026-12-28'); });
  it('連絡帳の日付が読めないときは 年の手がかり → 今年', () => {
    expect(cbNextYear(1, 5, '', 2025)).toBe(2025);
    expect(cbNextYear(1, 5, null, undefined)).toBe(new Date().getFullYear());
  });
  it('日付が読めないときは 空', () => { expect(cbNextIso('　月　日（　）', '2026-12-28')).toBe(''); expect(cbNextIso('未定', '2026-12-28')).toBe(''); });
  it('うるう年の 2/29', () => { expect(cbNextIso('2月29日', '2027-12-30')).toBe('2028-02-29'); });
});
