import { describe, it, expect } from 'vitest';
import { capTodayCounted, capTodayCut, capTodayWeight, capOpenHalves } from './capToday.js';

describe('capTodayCounted / capTodayCut 今日は終わった時間帯だけ数える', () => {
  it('朝(12 時より前)は、記録が入っていても午前・午後とも数えない', () => {
    expect(capTodayCounted(['AM', 'PM'], [], 7)).toEqual([]); expect(capTodayCut(['AM', 'PM'], [], 7)).toBe(2);
    expect(capTodayCounted(['AM', 'PM'], ['AM', 'AM'], 11)).toEqual([]); expect(capTodayCut(['AM', 'PM'], ['AM'], 11)).toBe(2);
  });
  it('12 時を過ぎたら午前を数える(午後は今日のうちは数えない)', () => {
    expect(capTodayCounted(['AM', 'PM'], ['AM'], 12)).toEqual(['AM']); expect(capTodayCut(['AM', 'PM'], ['AM'], 12)).toBe(1);
    expect(capTodayCounted(['AM', 'PM'], ['AM', 'PM', 'PM'], 23)).toEqual(['AM']); expect(capTodayCut(['AM', 'PM'], ['AM', 'PM'], 18)).toBe(1);
  });
  it('12 時を過ぎても午前の記録がまだ無ければ数えない(午後の記録だけでは午前は数えない)', () => {
    expect(capTodayCut(['AM', 'PM'], [], 13)).toBe(2); expect(capTodayCut(['AM', 'PM'], ['PM'], 15)).toBe(2);
  });
  it('1日利用・時間帯の分からない記録は午前に入ったものとみる', () => {
    expect(capTodayCounted(['AM', 'PM'], ['1日'], 13)).toEqual(['AM']); expect(capTodayCounted(['AM', 'PM'], [''], 13)).toEqual(['AM']);
  });
  it('午前が休業の日(午後だけ営業)は、今日のうちは何も数えない', () => { expect(capTodayCut(['PM'], ['PM'], 20)).toBe(1); expect(capTodayCounted(['PM'], ['PM'], 20)).toEqual([]); });
  it('午後が休業の日(午前だけ営業)', () => { expect(capTodayCut(['AM'], ['AM'], 9)).toBe(1); expect(capTodayCut(['AM'], ['AM'], 13)).toBe(0); });
  it('休みの日は 0', () => { expect(capTodayCut([], [], 13)).toBe(0); expect(capTodayCut(null, null, 13)).toBe(0); });
});
describe('capTodayWeight 今日の記録 1 件の重み', () => {
  it('数えない時間帯の記録は 0', () => { expect(capTodayWeight('AM', [])).toBe(0); expect(capTodayWeight('PM', ['AM'])).toBe(0); expect(capTodayWeight('1日', [])).toBe(0); });
  it('午前を数えるとき: 午前 1・1日利用は午前の分の 1・午後 0・分からない記録は 1', () => {
    expect(capTodayWeight('AM', ['AM'])).toBe(1); expect(capTodayWeight('1日', ['AM'])).toBe(1); expect(capTodayWeight('PM', ['AM'])).toBe(0); expect(capTodayWeight('', ['AM'])).toBe(1);
  });
});
describe('capOpenHalves', () => {
  it('ふつうの営業日は午前・午後', () => { expect(capOpenHalves(false, undefined)).toEqual(['AM', 'PM']); });
  it('定休日・1日休業は空', () => { expect(capOpenHalves(true, undefined)).toEqual([]); expect(capOpenHalves(false, '1日')).toEqual([]); });
  it('半日休業は休みでない方(印は休みの時間帯)', () => { expect(capOpenHalves(false, 'AM')).toEqual(['PM']); expect(capOpenHalves(false, 'PM')).toEqual(['AM']); });
});
