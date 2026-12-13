import { describe, it, expect } from 'vitest';
import { tsuGuardDiff, tsuGuardShort } from './unsavedGuard.js';
describe('tsuGuardDiff(変えたところの一覧)', () => {
  it('変わっていない欄は出さない', () => { expect(tsuGuardDiff([{ label: '電話', before: '03', after: '03' }])).toEqual([]); });
  it('項目名：前 → 後 の形', () => { expect(tsuGuardDiff([{ label: '電話', before: '03-1111', after: '03-2222' }])).toEqual(['電話：03-1111 → 03-2222']); });
  it('空は (空欄)', () => { expect(tsuGuardDiff([{ label: '備考', before: '', after: 'あ' }, { label: 'FAX', before: '03', after: '' }])).toEqual(['備考：(空欄) → あ', 'FAX：03 → (空欄)']); });
  it('長い文は頭だけ', () => { expect(tsuGuardShort('あ'.repeat(40))).toBe('あ'.repeat(22) + '…'); });
  it('長い文の終わりに足したときは、変わった所の手前から出す', () => { const b = 'あいうえおかきくけこさしすせそたちつてとなにぬねの'; expect(tsuGuardDiff([{ label: '既往歴', before: b, after: b + '追記' }])).toEqual(['既往歴：…となにぬねの → …となにぬねの追記']); });
  it('同じ行は 1 つに・項目名なしは 入力欄', () => { expect(tsuGuardDiff([{ before: 'a', after: 'b' }, { before: 'a', after: 'b' }])).toEqual(['入力欄：a → b']); });
  it('数字と文字の同じ値は同じとみる', () => { expect(tsuGuardDiff([{ label: 'x', before: 3, after: '3' }])).toEqual([]); });
});
