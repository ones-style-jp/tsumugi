import { describe, it, expect } from 'vitest';
import { tkFlowFit, TK_FLOW_AVAIL } from './tkFlowFit.js';
const rows = (n, len) => Array.from({ length: n }, (_, i) => ({ time: `${9 + i}:00〜${9 + i}:30`, content: 'あ'.repeat(len) }));

describe('tkFlowFit(紙の 1 日の流れを 枠に入れる)', () => {
  it('少ない行は 今までの字の大きさ(7px)のまま', () => {
    expect(tkFlowFit(rows(8, 8), TK_FLOW_AVAIL.kaigo)).toEqual({ fs: 7, pad: 2, n: 8, cut: 0 });
    expect(tkFlowFit([], TK_FLOW_AVAIL.kaigo)).toEqual({ fs: 7, pad: 2, n: 0, cut: 0 });
    expect(tkFlowFit(rows(7, 8), TK_FLOW_AVAIL.shien).fs).toBe(7);
  });
  it('行が多いと まず余白を詰め、次に字を小さくして 全部入れる', () => {
    expect(tkFlowFit(rows(12, 8), TK_FLOW_AVAIL.kaigo)).toEqual({ fs: 7, pad: 1, n: 12, cut: 0 });
    expect(tkFlowFit(rows(7, 8), TK_FLOW_AVAIL.shien)).toEqual({ fs: 7, pad: 1, n: 7, cut: 0 });
    const a = tkFlowFit(rows(16, 8), TK_FLOW_AVAIL.kaigo); expect(a.cut).toBe(0); expect(a.n).toBe(16); expect(a.fs).toBeLessThan(7);
    const b = tkFlowFit(rows(10, 8), TK_FLOW_AVAIL.shien); expect(b.cut).toBe(0); expect(b.fs).toBeLessThan(7); expect(b.fs).toBeGreaterThanOrEqual(4.5);
  });
  it('長い文は 2 行ぶんで数える(字が小さいと 1 行に入る字が増える)', () => {
    const a = tkFlowFit(rows(8, 24), TK_FLOW_AVAIL.kaigo); expect(a.cut).toBe(0); expect(a.fs).toBeLessThan(7);
  });
  it('いちばん小さい字でも入らないときは 入る行まで・残りの数を返す', () => {
    const a = tkFlowFit(rows(30, 24), TK_FLOW_AVAIL.kaigo); expect(a.fs).toBe(4.5); expect(a.cut).toBeGreaterThan(0); expect(a.n + a.cut).toBe(30);
    const b = tkFlowFit(rows(30, 8), TK_FLOW_AVAIL.shien); expect(b.cut).toBeGreaterThan(0); expect(b.n).toBeGreaterThanOrEqual(9);
  });
});
