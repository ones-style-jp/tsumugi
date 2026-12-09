import { describe, it, expect } from 'vitest';
import { capTodayCut, capOpenHalves } from './capToday.js';

describe('capTodayCut 今日のまだ記録が無い時間帯を分母から外す', () => {
  it('朝いちばん(記録なし)は午前・午後の 2 コマを外す', () => { expect(capTodayCut(['AM', 'PM'], [])).toBe(2); });
  it('午前の記録が入ったら午後の 1 コマだけ外す', () => { expect(capTodayCut(['AM', 'PM'], ['AM', 'AM'])).toBe(1); });
  it('午前・午後とも入ったら外さない', () => { expect(capTodayCut(['AM', 'PM'], ['AM', 'PM'])).toBe(0); });
  it('1日利用の記録は両方の時間帯に入ったものとみる', () => { expect(capTodayCut(['AM', 'PM'], ['1日'])).toBe(0); });
  it('時間帯が分からない記録も両方に入ったものとみる(高く出さない側)', () => { expect(capTodayCut(['AM', 'PM'], [''])).toBe(0); });
  it('半日休業の日は営業している方だけ見る', () => { expect(capTodayCut(['PM'], [])).toBe(1); expect(capTodayCut(['PM'], ['PM'])).toBe(0); expect(capTodayCut(['PM'], ['AM'])).toBe(1); });
  it('休みの日は 0', () => { expect(capTodayCut([], [])).toBe(0); expect(capTodayCut(null, null)).toBe(0); });
});
describe('capOpenHalves', () => {
  it('ふつうの営業日は午前・午後', () => { expect(capOpenHalves(false, undefined)).toEqual(['AM', 'PM']); });
  it('定休日・1日休業は空', () => { expect(capOpenHalves(true, undefined)).toEqual([]); expect(capOpenHalves(false, '1日')).toEqual([]); });
  it('半日休業は休みでない方(印は休みの時間帯)', () => { expect(capOpenHalves(false, 'AM')).toEqual(['PM']); expect(capOpenHalves(false, 'PM')).toEqual(['AM']); });
});
