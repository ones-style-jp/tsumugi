import { describe, it, expect } from 'vitest';
import { ghostShouldBlock, ghostLayerOf, ghostSig, GHOST_NEAR } from './ghostTap.js';

const tap = { hasLayer: true, sig: 'kibun-modal|fixed inset-0', x: 500, y: 400 };
const click = (o) => ({ x: 502, y: 399, detail: 1, layerGone: true, insideOld: false, sig: '', ...o });

describe('ghostShouldBlock(小窓を閉じたあとのタップ)', () => {
  it('小窓の中を押し、click のときに小窓が無く、後ろの画面に届く → 止める', () => { expect(ghostShouldBlock(tap, click())).toBe(true); });
  it('小窓が残っている(ふつうのボタン)→ 止めない', () => { expect(ghostShouldBlock(tap, click({ layerGone: false }))).toBe(false); });
  it('小窓の外(ふつうの画面)から始まったタップ → 止めない', () => { expect(ghostShouldBlock(null, click())).toBe(false); expect(ghostShouldBlock({ hasLayer: false, x: 1, y: 1 }, click())).toBe(false); });
  it('同じ作りの小窓に届いた(描き直し)→ 止めない', () => { expect(ghostShouldBlock(tap, click({ sig: tap.sig }))).toBe(false); });
  it('別の小窓に届いた → 止める', () => { expect(ghostShouldBlock(tap, click({ sig: 'other|fixed' }))).toBe(true); });
  it('キーボードの Enter・プログラムからの click → 止めない', () => { expect(ghostShouldBlock(tap, click({ detail: 0, x: 0, y: 0 }))).toBe(false); });
  it('離れた場所の click → 止めない', () => { expect(ghostShouldBlock(tap, click({ x: tap.x + GHOST_NEAR + 5 }))).toBe(false); });
});

describe('ghostLayerOf / ghostSig', () => {
  const mk = (o) => ({ nodeType: 1, id: '', parentNode: null, parentElement: null, className: '', _pos: 'static', getAttribute(k) { return (this._a || {})[k] || null; }, classList: { contains: (c) => String(o.className || '').split(' ').includes(c) }, ...o });
  const body = mk({ tagName: 'BODY' }); const html = mk({ tagName: 'HTML' }); const doc = { body, documentElement: html };
  const link = (child, parent) => { child.parentNode = parent; child.parentElement = parent; return child; };
  const styleOf = (n) => ({ position: n._pos });
  const root = link(mk({ id: 'root' }), body);
  it('body の直下に出した枠(#root 以外)', () => { const portal = link(mk({ className: 'fixed inset-0', _pos: 'fixed' }), body); const btn = link(mk({}), link(mk({}), portal)); expect(ghostLayerOf(btn, doc, styleOf)).toBe(portal); });
  it('ふつうの画面の中 → なし', () => { const btn = link(mk({}), link(mk({}), root)); expect(ghostLayerOf(btn, doc, styleOf)).toBe(null); });
  it('画面の中の position: fixed の枠', () => { const fx = link(mk({ _pos: 'fixed', className: 'fixed inset-0' }), root); const btn = link(mk({}), fx); expect(ghostLayerOf(btn, doc, styleOf)).toBe(fx); });
  it('サイドバー・下のタブは 枠とみなさない', () => { const side = link(mk({ _pos: 'fixed', _a: { 'data-testid': 'app-sidebar' } }), root); expect(ghostLayerOf(link(mk({}), side), doc, styleOf)).toBe(null);
    const tab = link(mk({ _pos: 'fixed', className: 'tsu-tabbar no-print' }), root); expect(ghostLayerOf(link(mk({}), tab), doc, styleOf)).toBe(null); });
  it('見分けの文字 = testid と class', () => { expect(ghostSig(mk({ className: 'a b', _a: { 'data-testid': 'x' } }))).toBe('x|a b'); expect(ghostSig(null)).toBe(''); });
});
