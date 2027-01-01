import { describe, it, expect } from 'vitest';
import { dockAvail, dockRecW, dockRecMax, dockLayoutW, mediaWidthEval } from './dockMedia.js';

describe('分割の幅の決まり', () => {
  it('本体は 720px より狭くしない = 窓が 1000px より狭いと 分割しない', () => {
    expect(dockAvail(999)).toBe(false); expect(dockAvail(1000)).toBe(true); expect(dockAvail(820)).toBe(false); expect(dockAvail(1180)).toBe(true);
  });
  it('記録は 窓の半分まで(本体が 半分より狭くならない)', () => {
    expect(dockRecMax(1440)).toBe(720); expect(dockRecW(1440, 0.6)).toBe(720); expect(dockRecW(1440, 0.5)).toBe(720);
    expect(dockRecW(1440, 1 / 3)).toBe(480); expect(dockRecW(1920, 0.9)).toBe(960);
  });
  it('狭い窓では 本体の 720px を先に守る', () => {
    expect(dockRecMax(1180)).toBe(460); expect(dockRecW(1180, 0.5)).toBe(460); expect(dockRecW(1180, 1 / 3)).toBe(393);
    expect(dockRecW(1024, 1 / 3)).toBe(304); expect(dockRecW(1000, 0.5)).toBe(280); expect(dockRecW(1366, 0.1)).toBe(280);
  });
  it('並びの幅は 本体の幅・768px より狭い並びにはしない', () => {
    expect(dockLayoutW(1440, 720)).toBe(768); expect(dockLayoutW(1440, 480)).toBe(960); expect(dockLayoutW(1920, 640)).toBe(1280); expect(dockLayoutW(1024, 304)).toBe(768);
  });
});

describe('幅で決まる @media を 並びの幅で読む', () => {
  it('min / max', () => {
    expect(mediaWidthEval('(min-width: 1024px)', 768)).toBe(false); expect(mediaWidthEval('(min-width: 1024px)', 1024)).toBe(true);
    expect(mediaWidthEval('(max-width: 767px)', 768)).toBe(false); expect(mediaWidthEval('(max-width:767px)', 700)).toBe(true);
    expect(mediaWidthEval('(min-width: 768px) and (max-width: 1023px)', 800)).toBe(true); expect(mediaWidthEval('(min-width: 768px) and (max-width: 1023px)', 1100)).toBe(false);
    expect(mediaWidthEval('screen and (min-width: 1400px)', 960)).toBe(false); expect(mediaWidthEval('(min-width: 48rem)', 768)).toBe(true);
    expect(mediaWidthEval('(width >= 64rem)', 960)).toBe(false); expect(mediaWidthEval('(width < 40rem)', 600)).toBe(true);
  });
  it('コンマは どれか 1 つ', () => {
    expect(mediaWidthEval('(max-width: 639px), (min-width: 1280px)', 900)).toBe(false); expect(mediaWidthEval('(max-width: 639px), (min-width: 1280px)', 1300)).toBe(true);
  });
  it('幅が出てこない・印刷・向き・高さ・解像度が混ざるものは さわらない(null)', () => {
    expect(mediaWidthEval('print', 800)).toBe(null); expect(mediaWidthEval('screen', 800)).toBe(null); expect(mediaWidthEval('', 800)).toBe(null);
    expect(mediaWidthEval('(prefers-reduced-motion: reduce)', 800)).toBe(null); expect(mediaWidthEval('(max-height: 520px)', 800)).toBe(null);
    expect(mediaWidthEval('print and (min-width: 768px)', 800)).toBe(null); expect(mediaWidthEval('(orientation: landscape) and (min-width: 768px)', 800)).toBe(null);
    expect(mediaWidthEval('screen and (max-resolution: 1.49dppx) and (min-width: 1600px) and (pointer: fine)', 800, () => true)).toBe(null);
    expect(mediaWidthEval('not all', 800)).toBe(null);
  });
  it('指・マウスの別は 端末に聞く(聞けなければ さわらない)', () => {
    expect(mediaWidthEval('(min-width: 1600px) and (pointer: fine)', 1000)).toBe(null);
    expect(mediaWidthEval('(min-width: 1600px) and (pointer: fine)', 1000, () => true)).toBe(false);
    expect(mediaWidthEval('(pointer: coarse) and (min-width: 768px)', 800, () => true)).toBe(true);
    expect(mediaWidthEval('(pointer: coarse) and (min-width: 768px)', 800, () => false)).toBe(false);
    expect(mediaWidthEval('(pointer: coarse)', 800, () => true)).toBe(null);
  });
});
