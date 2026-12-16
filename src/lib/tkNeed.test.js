import { describe, it, expect } from 'vitest';
import { tkNeedList, tkNeedFields } from './tkNeed.js';

describe('tkNeed 入力が必要な欄', () => {
  it('空の欄だけ・空白だけも空・入ると消える', () => {
    const l = tkNeedList({ createdDate: '令和8年12月15日', author: '  ', honninKibou: '歩きたい' }, false);
    const keys = l.map((x) => x.key);
    expect(keys).toContain('author'); expect(keys).not.toContain('createdDate'); expect(keys).not.toContain('honninKibou');
    expect(keys).toContain('services.0');
    expect(tkNeedList({ services: [{ content: '歩行練習' }] }, false).map((x) => x.key)).not.toContain('services.0');
  });
  it('特記事項・総括・前回作成日は入れない', () => {
    const keys = tkNeedFields(false).map((x) => x[0]);
    ['tokki', 'soukatsu', 'saihyokaDate', 'prevDate', 'riyoubi', 'teikyoTime'].forEach((k) => expect(keys).not.toContain(k));
  });
  it('要支援は 概要 を見る・経緯 / 社会参加 / 居宅の環境 / 自立度 は見ない', () => {
    const keys = tkNeedFields(true).map((x) => x[0]);
    expect(keys).toContain('cpGaiyou'); ['keii', 'shakaiSanka', 'kyotakuKankyo', 'adlLevel', 'demLevel'].forEach((k) => expect(keys).not.toContain(k));
    const kk = tkNeedFields(false).map((x) => x[0]); expect(kk).toContain('keii'); expect(kk).not.toContain('cpGaiyou');
  });
  it('全部入ると 0 件', () => {
    const full = Object.fromEntries(tkNeedFields(false).map(([k]) => [k, 'x'])); full.services = [{ content: 'x' }];
    expect(tkNeedList(full, false)).toEqual([]);
  });
});
