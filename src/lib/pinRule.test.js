import { describe, it, expect } from 'vitest';
import { pinWeakReason, pinWeak } from './pinRule.js';

describe('PIN として使えない番号(trial715)', () => {
  it('同じ数字・くり返し・順番の並びは使えない', () => {
    ['0000', '9999', '1212', '1122', '1221', '1234', '4321', '8901', '0987'].forEach(p => expect(pinWeakReason(p)).not.toBe(''));
  });
  it('誕生日・西暦に見える番号は使えない', () => {
    ['0101', '0412', '1231', '1985', '2001', '1900', '2099'].forEach(p => expect(pinWeakReason(p)).not.toBe(''));
    expect(pinWeakReason('0412')).toMatch(/誕生日/);
    expect(pinWeakReason('1985')).toMatch(/西暦/);
  });
  it('キーの並び・よく使われる番号は使えない', () => {
    ['2580', '0852', '1357', '2468', '4649'].forEach(p => expect(pinWeak(p)).toBe(true));
  });
  it('数字 4 桁でなければ使えない', () => {
    ['', '123', '12345', '12a4', null, undefined].forEach(p => expect(pinWeak(p)).toBe(true));
  });
  it('ふつうの番号は使える・十分な数が残る', () => {
    ['7391', '4827', '5602', '8306', '1301', '0039', '6174'].forEach(p => expect(pinWeakReason(p)).toBe(''));
    let n = 0; for (let i = 0; i < 10000; i++) if (!pinWeak(String(i).padStart(4, '0'))) n++;
    expect(n).toBeGreaterThan(8500);
  });
});
