import { describe, it, expect } from 'vitest';
import { tsuDeviceSigOf, tsuSigIsPhone, tsuWhoHash, deviceNameSameGuess } from './deviceSame.js';

// 名乗り(見分けに使う語だけの短い見本)
const UA_SAFARI = 'X (iPhone; like Mac OS X) Version/26.1 Mobile Safari';
const UA_CHROME = 'X (iPhone; like Mac OS X) CriOS/142.0 Mobile Safari';
const UA_MACLIKE = 'X (Macintosh; Intel Mac OS X) Version/26.1 Safari';

describe('端末の見分けの手がかり', () => {
  it('同じ iPhone の Safari と Chrome は同じ値になる(向きが変わっても同じ)', () => {
    const a = tsuDeviceSigOf({ ua: UA_SAFARI, touch: 5, w: 393, h: 852, dpr: 3 });
    const b = tsuDeviceSigOf({ ua: UA_CHROME, touch: 5, w: 852, h: 393, dpr: 3 });
    expect(a).toBe('iphone:393x852@3'); expect(b).toBe(a); expect(tsuSigIsPhone(a)).toBe(true);
  });
  it('指で触れる Mac は iPad・触れない Mac はパソコン', () => {
    expect(tsuDeviceSigOf({ ua: UA_MACLIKE, touch: 5, w: 820, h: 1180, dpr: 2 })).toBe('ipad:820x1180@2');
    expect(tsuDeviceSigOf({ ua: UA_MACLIKE, touch: 0, w: 1512, h: 982, dpr: 2 })).toBe('mac:982x1512@2');
    expect(tsuSigIsPhone('ipad:820x1180@2')).toBe(false);
  });
  it('画面の大きさが取れないときは空(決めつけない)', () => { expect(tsuDeviceSigOf({ ua: UA_SAFARI, w: 0, h: 0 })).toBe(''); });
  it('職員 ID の印は同じ ID で同じ・ちがう ID でちがう', () => { expect(tsuWhoHash('kanri')).toBe(tsuWhoHash('kanri')); expect(tsuWhoHash('kanri')).not.toBe(tsuWhoHash('kanri2')); });
});

describe('同じ端末の別のブラウザとみるか', () => {
  const sig = 'iphone:393x852@3'; const sid = tsuWhoHash('shokuinA'); const who = { sig, sid };
  const row = (name, at, x) => ({ name, at, ver: 'v', sig, sid, ...(x || {}) });
  it('スマホで、同じ職員 ID・同じ機種の端末が 1 つだけ → その名前を聞かずに使う', () => {
    const d = { __names: { d1: '検査スマホ' }, d1: row('検査スマホ', 10), d2: row('事務所PC', 20, { sig: 'win:1080x1920@1' }) };
    expect(deviceNameSameGuess(d, 'dNew', who)).toEqual({ name: '検査スマホ', cands: ['検査スマホ'] });
  });
  it('同じ名前が 2 行(Safari と Chrome で前に決めた)でも 1 つと数える', () => {
    const d = { d1: row('検査スマホ', 10), d3: row('検査スマホ', 30) };
    expect(deviceNameSameGuess(d, 'dNew', who).name).toBe('検査スマホ');
  });
  it('名前が 2 つあるときは決めつけない(候補は新しい順)', () => {
    const d = { d1: row('スマホA', 10), d3: row('スマホB', 30) };
    expect(deviceNameSameGuess(d, 'dNew', who)).toEqual({ name: null, cands: ['スマホB', 'スマホA'] });
  });
  it('職員 ID がちがう・画面がちがう端末は数えない', () => {
    const d = { d1: row('別の人のスマホ', 10, { sid: tsuWhoHash('shokuinB') }), d2: row('別の機種', 20, { sig: 'iphone:430x932@3' }) };
    expect(deviceNameSameGuess(d, 'dNew', who)).toEqual({ name: null, cands: [] });
  });
  it('iPad・パソコンは 1 つだけでも決めつけない(候補に出すだけ)', () => {
    const w2 = { sig: 'ipad:820x1180@2', sid }; const d = { d1: { name: '送迎iPad', at: 5, sig: w2.sig, sid } };
    expect(deviceNameSameGuess(d, 'dNew', w2)).toEqual({ name: null, cands: ['送迎iPad'] });
  });
  it('自分の行・名前の無い行・手がかりの無い古い行は数えない', () => {
    const d = { dNew: row('自分', 99), d1: row('名称未設定の端末', 10), d2: { name: '古い版の端末', at: 20 }, __names: { x: 'y' } };
    expect(deviceNameSameGuess(d, 'dNew', who)).toEqual({ name: null, cands: [] });
    expect(deviceNameSameGuess(d, 'dNew', { sig: '', sid })).toEqual({ name: null, cands: [] });
  });
});
