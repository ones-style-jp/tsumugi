import { describe, it, expect } from 'vitest';
import { tokkiPaper, tokkiOver, tokkiNlLen, TOKKI_MORE, TOKKI_MORE_NONE, TOKKI_PAPER_MAX, TOKKI_PAPER_COLS, TOKKI_DIARY_MAX, TOKKI_DIARY_COLS } from './tokkiPaper.js';

const rep = (ch, n) => ch.repeat(n);

describe('特記を紙に出す形(130 字まで・続きは支援経過表)', () => {
  it('130 字までは そのまま(1 字も変えない)', () => {
    for (const t of ['', '見本の特記です。', rep('あ', 100), rep('あ', 130), 'いつもどおり\n元気に過ごされました', '終わりに空白 　']) {
      expect(tokkiPaper(t)).toEqual({ head: t, more: '' });
      expect(tokkiOver(t)).toBe(false);
    }
  });
  it('131 字は 切って「…（続きは支援経過表）」を付ける。合わせて 130 字に入る(本文は 119 字)', () => {
    const r = tokkiPaper(rep('あ', 131));
    expect(r.more).toBe(TOKKI_MORE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(130);
    expect(r.head).toBe(rep('あ', 130 - [...TOKKI_MORE].length));
    expect([...r.head].length).toBe(119);
    expect(tokkiOver(rep('あ', 131))).toBe(true);
    expect(tokkiOver(rep('あ', 130))).toBe(false);
  });
  it('300 字・とても長い文でも 130 字に入る(頭から順に出す)', () => {
    const t = Array.from({ length: 300 }, (_, i) => String.fromCodePoint(0x3042 + (i % 80))).join('');
    const r = tokkiPaper(t);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(130);
    expect(t.startsWith(r.head)).toBe(true);
    const big = tokkiPaper(rep('長', 5000));
    expect(tokkiNlLen(big.head + big.more)).toBeLessThanOrEqual(130);
  });
  it('改行は その行の残りも数える(短い 3 行は 2 行ぶんに入らない)', () => {
    const t = '一行目\n二行目\n三行目';
    expect(tokkiOver(t)).toBe(true);
    const r = tokkiPaper(t);
    expect(r.more).toBe(TOKKI_MORE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(130);
    expect(r.head.startsWith('一行目\n二行目')).toBe(true);
  });
  it('終わりの空白・改行だけで超えるものは 切らない', () => {
    const t = rep('あ', 130) + '\n\n';
    expect(tokkiOver(t)).toBe(false);
    expect(tokkiPaper(t).more).toBe('');
  });
  it('切った所の終わりの「、」「。」は外す', () => {
    const t = rep('あ', 118) + '、' + rep('い', 40);
    const r = tokkiPaper(t);
    expect(r.head.endsWith('、')).toBe(false);
  });
  it('支援経過表に行が無いときの終わりの言葉も 130 字に入る', () => {
    const r = tokkiPaper(rep('あ', 150), TOKKI_MORE_NONE);
    expect(r.more).toBe(TOKKI_MORE_NONE);
    expect(tokkiNlLen(r.head + r.more)).toBeLessThanOrEqual(130);
  });
  it('絵文字など 2 つで 1 字のものを 途中で割らない', () => {
    const r = tokkiPaper(rep('😀', 120));
    expect([...r.head].every(ch => ch === '😀')).toBe(true);
  });
  it('決まりの数字: 紙は 130 字(1 行 65 字 × 2 行)・日誌は 今までどおり 100 字(1 行 50 字)', () => {
    expect([TOKKI_PAPER_MAX, TOKKI_PAPER_COLS, TOKKI_DIARY_MAX, TOKKI_DIARY_COLS]).toEqual([130, 65, 100, 50]);
    const t = rep('あ', 110);
    expect(tokkiOver(t)).toBe(false); // サービス提供記録の紙には そのまま入る
    expect(tokkiOver(t, TOKKI_DIARY_MAX, TOKKI_DIARY_COLS)).toBe(true); // 日誌は 100 字まで
    const d = tokkiPaper(t, TOKKI_MORE, TOKKI_DIARY_MAX, TOKKI_DIARY_COLS);
    expect(tokkiNlLen(d.head + d.more, TOKKI_DIARY_COLS)).toBeLessThanOrEqual(100);
  });
});
