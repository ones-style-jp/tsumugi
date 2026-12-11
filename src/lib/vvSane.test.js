import { describe, it, expect } from 'vitest';
import { tsuVvOk, tsuVvLim, tsuVv } from './vvSane.js';

describe('tsuVvOk(見えている範囲の数字が使えるか)', () => {
  it('ふつうの数字は使える', () => {
    expect(tsuVvOk({ width: 402, height: 812, offsetTop: 0 }, 874)).toBe(true);
  });
  it('キーボードを閉じたあとに残る ずれ(本部の SQL の 404 / 408)は使える', () => {
    expect(tsuVvOk({ width: 375, height: 408, offsetTop: 404 }, 812)).toBe(true);
    expect(tsuVvOk({ width: 440, height: 505, offsetTop: 79 }, 956)).toBe(true);
    expect(tsuVvOk({ width: 700, height: 993, offsetTop: 11 }, 1031)).toBe(true);
  });
  it('高さがマイナス(−62)は使えない', () => {
    expect(tsuVvOk({ width: 402, height: -62, offsetTop: 62 }, 874)).toBe(false);
    expect(tsuVvOk({ width: 402, height: -62, offsetTop: 208 }, 874)).toBe(false);
    expect(tsuVvOk({ width: 402, height: 0, offsetTop: 0 }, 874)).toBe(false);
  });
  it('ずれ + 高さ が画面の高さを超えるものは使えない', () => {
    expect(tsuVvOk({ width: 402, height: 812, offsetTop: 300 }, 874)).toBe(false);
  });
  it('幅が壊れている・無い・数字でないものは使えない', () => {
    expect(tsuVvOk({ width: 0, height: 812, offsetTop: 0 }, 874)).toBe(false);
    expect(tsuVvOk(null, 874)).toBe(false);
    expect(tsuVvOk({ width: 'x', height: NaN, offsetTop: 0 }, 874)).toBe(false);
    expect(tsuVvOk({ width: 402, height: 812, offsetTop: -5 }, 874)).toBe(false);
  });
  it('上限が分からないとき(0)は高さと幅だけで決める', () => {
    expect(tsuVvOk({ width: 402, height: 812, offsetTop: 900 }, 0)).toBe(true);
  });
});

describe('tsuVv / tsuVvLim', () => {
  const win = (vv) => ({ visualViewport: vv, innerHeight: 812, screen: { height: 874 }, document: { documentElement: { clientHeight: 812 } } });
  it('上限は 画面・窓・固定の枠 のいちばん大きいもの', () => {
    expect(tsuVvLim(win(null))).toBe(874);
  });
  it('壊れているときは null・ふつうはそのまま返す', () => {
    const bad = { width: 402, height: -62, offsetTop: 117 };
    const ok = { width: 402, height: 812, offsetTop: 0 };
    expect(tsuVv(win(bad))).toBe(null);
    expect(tsuVv(win(ok))).toBe(ok);
    expect(tsuVv(win(undefined))).toBe(null);
  });
});
