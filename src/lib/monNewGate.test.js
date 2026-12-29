import { describe, it, expect } from 'vitest';
import { MON_NEW_STORES, monNewOn } from './monNewGate.js';

describe('monNewOn(モニタリングの新しい作りを 先に使う店舗)', () => {
  it('本番: 一覧の 2 店舗だけ', () => {
    expect(MON_NEW_STORES).toEqual(['store_test', 'store_ogibashi']);
    expect(monNewOn('store_ogibashi', false, false)).toBe(true); expect(monNewOn('store_test', false, false)).toBe(true);
  });
  it('本番: ほかの店舗・店舗が分からないときは 今までの部品', () => {
    ['store_minamimizumoto', 'store_nishimagome', 'store_ogibashi2', 'ogibashi', '', null, undefined].forEach((id) => expect(monNewOn(id, false, false)).toBe(false));
    expect(monNewOn('store_minamimizumoto', false, true)).toBe(false); // 見本用の印は 本番では効かない
  });
  it('見本: 印があるときだけ 新しい部品(店舗の名前は見ない)', () => {
    expect(monNewOn('', true, false)).toBe(false); expect(monNewOn('store_ogibashi', true, false)).toBe(false); expect(monNewOn('', true, true)).toBe(true);
  });
});
