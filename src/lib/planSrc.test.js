import { describe, it, expect } from 'vitest';
import { srcSig, srcIsSeen, srcPend, srcIsChanged, srcSeenAdd, srcSeenAfter, srcSeenReset, srcSeenBase, srcBtn, srcLabelLine } from './planSrc.js';

describe('planSrc(取り込むボタンは 入れるものがあるときだけ)', () => {
  const a = { sid: 'sk:ryuiPoint', label: '留意事項', text: '【心身機能】痛み:あり', src: '【心身機能】痛み:あり\n【生活動作】入浴:一部介助' };
  const b = { sid: 'fs:byomei', label: '病名', text: '見本の病名' };
  it('印は 空白・改行・区切りの違いを見ない', () => {
    expect(srcSig('あ い\nう')).toBe(srcSig('あいう'));
    expect(srcSig('あ／い、う')).toBe(srcSig('あいう'));
    expect(srcSig('あいう')).not.toBe(srcSig('あいえ'));
    expect(srcSig('')).toBe(srcSig(null));
  });
  it('控えが無ければ 全部 残る', () => {
    expect(srcPend([a, b], undefined).length).toBe(2);
    expect(srcPend([a, null, b], {}).length).toBe(2);
    expect(srcPend(null, {})).toEqual([]);
  });
  it('見た行は 出さない(元の文 src で比べる・入れた文 text ではない)', () => {
    const seen = srcSeenAdd(null, [a]);
    expect(srcIsSeen(a, seen)).toBe(true);
    expect(srcIsSeen({ ...a, text: '短くした文' }, seen)).toBe(true);
    expect(srcPend([a, b], seen).map(x => x.sid)).toEqual(['fs:byomei']);
  });
  it('元の文が変わったら また出す(変わっています)', () => {
    const seen = srcSeenAdd({}, [a]);
    const a2 = { ...a, src: a.src + '\n【生活動作】階段:見守り' };
    expect(srcIsSeen(a2, seen)).toBe(false);
    expect(srcIsChanged(a2, seen)).toBe(true);
    expect(srcIsChanged(a, {})).toBe(false);
    expect(srcIsChanged({ ...b, replace: true }, {})).toBe(true);
  });
  it('sid の無い行は いつも残る・控えにも入らない', () => {
    const x = { label: 'x', text: 't' };
    const seen = srcSeenAdd({}, [x]);
    expect(Object.keys(seen)).toEqual([]);
    expect(srcPend([x], seen).length).toBe(1);
  });
  it('控えは 足していく(前の分は残す)', () => {
    const s1 = srcSeenAdd(null, [a]); const s2 = srcSeenAdd(s1, [b]);
    expect(Object.keys(s2).sort()).toEqual(['fs:byomei', 'sk:ryuiPoint']);
    expect(s1).not.toBe(s2); expect(Object.keys(s1)).toEqual(['sk:ryuiPoint']);
  });
  it('ボタン: 数・欄の名前(同じ名前は 1 回)・変わっている数・消した数', () => {
    const c = { sid: 'kk:svc', label: '病名', text: 'べつ' };
    const seen = srcSeenAdd({}, [b]);
    const r = srcBtn([a, b, c, { ...a, sid: 'tk:x', replace: true, label: '家族の希望' }], { ...seen, 'tk:x': 'old' });
    expect(r.n).toBe(3); expect(r.hid).toBe(1); expect(r.changed).toBe(1);
    expect(r.labels).toEqual(['留意事項', '病名', '家族の希望']);
    expect(srcBtn([], seen)).toEqual({ n: 0, items: [], labels: [], changed: 0, hid: 0 });
  });
  it('置きかえる形は 控えがあって 元が変わったときだけ(職員が書き直しただけでは 出さない)', () => {
    const t = { sid: 'tk:kazokuKibou', replace: true, label: '家族の希望', text: '元の文' };
    expect(srcPend([t], undefined)).toEqual([]);
    expect(srcPend([t], {})).toEqual([]);
    expect(srcBtn([t], {}).hid).toBe(0);
    const base = srcSeenBase(null, [t]);
    expect(srcPend([t], base)).toEqual([]);
    const t2 = { ...t, text: '元の文が変わった' };
    expect(srcPend([t2], base).length).toBe(1);
    expect(srcIsChanged(t2, base)).toBe(true);
  });
  it('保存のときの控えは 無い行だけ(消した知らせは 上書きしない)', () => {
    const s0 = { 'tk:a': 'x' };
    const s1 = srcSeenBase(s0, [{ sid: 'tk:a', text: 'あ' }, { sid: 'tk:b', text: 'い' }]);
    expect(s1['tk:a']).toBe('x'); expect(s1['tk:b']).toBe(srcSig('い'));
    expect(srcSeenBase({ 'tk:a': '' }, [{ sid: 'tk:a', text: 'あ' }])['tk:a']).toBe('');
  });
  it('入れたあと: 空欄に入れた行は 控えない・書き足した行と 入れなかった行は 控える', () => {
    const f1 = { sid: 'fs:byomei', text: '病名' }, f2 = { sid: 'fs:gappei', text: '合併' }, ap = { sid: 'sk:ryuiPoint', memo: true, text: '足す文' }, rp = { sid: 'tk:k', replace: true, text: '置きかえ' };
    const s = srcSeenAfter({}, [f1, f2, ap, rp], [f1, ap, rp]);
    expect(Object.keys(s).sort()).toEqual(['fs:gappei', 'sk:ryuiPoint', 'tk:k']);
    expect(srcPend([f1], s).length).toBe(1);   // 欄を空にしたら また出る
    expect(srcPend([f2, ap], s)).toEqual([]);
  });
  it('もう一度出す: 鍵は残して 印を空に(置きかえる形も また出る)', () => {
    const t = { sid: 'tk:k', replace: true, text: '元' };
    const s = srcSeenReset(srcSeenAdd({}, [a, t]));
    expect(Object.keys(s).sort()).toEqual(['sk:ryuiPoint', 'tk:k']);
    expect(srcPend([a, t], s).length).toBe(2);
    expect(srcBtn([a, t], s).hid).toBe(0);
    expect(srcSeenReset(null)).toEqual({});
  });
  it('欄の名前は 3 つまで', () => {
    expect(srcLabelLine(['あ', 'い'])).toBe('あ・い');
    expect(srcLabelLine(['あ', 'い', 'う', 'え', 'お'])).toBe('あ・い・う ほか 2 欄');
    expect(srcLabelLine(null)).toBe('');
  });
});
