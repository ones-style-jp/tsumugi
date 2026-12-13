import { describe, it, expect } from 'vitest';
import { tokkiPaper, tokkiOver, tokkiNlLen, TOKKI_MORE, TOKKI_MORE_NONE } from './tokkiPaper.js';

const rep = (ch, n) => ch.repeat(n);

describe('特記を紙に出す形(100 字まで・続きは支援経過表)', () => {
  it('100 字までは そのまま(1 字も変えない)', () => {
    for (const t of ['', '見本の特記です。', rep('あ', 100), 'いつもどおり\n元気に過ごされました', '終わりに空白 　']) {
      expect(tokkiPaper(t)).toEqual({ head: t, more: '' });
      expect(tokkiOver(t)).toBe(false);
    }
  });
  it('101 字は 切って「…（続きは支援経過表）」を付ける。合わせて 100 字に入る', () => {
    const r = tokkiPaper(rep('あ', 101));
    expect(r.more).toBe(TOKKI_MORE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(100);
    expect(r.head).toBe(rep('あ', 100 - [...TOKKI_MORE].length));
    expect(tokkiOver(rep('あ', 101))).toBe(true);
  });
  it('300 字・とても長い文でも 100 字に入る(頭から順に出す)', () => {
    const t = Array.from({ length: 300 }, (_, i) => String.fromCodePoint(0x3042 + (i % 80))).join('');
    const r = tokkiPaper(t);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(100);
    expect(t.startsWith(r.head)).toBe(true);
    const big = tokkiPaper(rep('長', 5000));
    expect(tokkiNlLen(big.head + big.more)).toBeLessThanOrEqual(100);
  });
  it('改行は その行の残りも数える(短い 3 行は 2 行ぶんに入らない)', () => {
    const t = '一行目\n二行目\n三行目';
    expect(tokkiOver(t)).toBe(true);
    const r = tokkiPaper(t);
    expect(r.more).toBe(TOKKI_MORE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(100);
    expect(r.head.startsWith('一行目\n二行目')).toBe(true);
  });
  it('終わりの空白・改行だけで超えるものは 切らない', () => {
    const t = rep('あ', 100) + '\n\n';
    expect(tokkiOver(t)).toBe(false);
    expect(tokkiPaper(t).more).toBe('');
  });
  it('切った所の終わりの「、」「。」は外す', () => {
    const t = rep('あ', 88) + '、' + rep('い', 40);
    const r = tokkiPaper(t);
    expect(r.head.endsWith('、')).toBe(false);
  });
  it('支援経過表に行が無いときの終わりの言葉も 100 字に入る', () => {
    const r = tokkiPaper(rep('あ', 150), TOKKI_MORE_NONE);
    expect(r.more).toBe(TOKKI_MORE_NONE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(100);
  });
  it('絵文字など 2 つで 1 字のものを 途中で割らない', () => {
    const r = tokkiPaper(rep('😀', 120));
    expect([...r.head].every(ch => ch === '😀')).toBe(true);
  });
});
