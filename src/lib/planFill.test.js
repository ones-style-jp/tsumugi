import { describe, it, expect } from 'vitest';
import { pfDzNames, pfFit, pfFitAll, pfAppend } from './planFill.js';

// 欄の大きさ(全角 1 字 = 1・c 字 × l 行)。App.jsx の tsuBoxOk / tsuBoxFit と同じ考え方の かんたんな形
const lines = (t, box) => String(t).split('\n').reduce((n, ln) => n + Math.max(1, Math.ceil([...ln].length / box.c)), 0);
const ok = (t, box) => lines(t, box) <= box.l;
const cut = (t, box) => { let a = [...String(t)]; while (a.length && !ok(a.join(''), box)) a.pop(); return a.join(''); };
const fit = (t, box, o) => pfFit(t, (x) => ok(x, box), { ...(o || {}), cut: (x) => cut(x, box) });

describe('pfDzNames', () => {
  it('時期・かっこ・「から発症」を外して 名前だけ', () => {
    expect(pfDzNames('高血圧（令和8年から発症）、糖尿病 平成20年〜\n脳梗塞後遺症から発症')).toEqual(['高血圧', '糖尿病', '脳梗塞後遺症']);
  });
});

describe('pfFit', () => {
  it('入るなら そのまま', () => {
    expect(fit('高血圧（令和8年から）', { c: 30, l: 2 })).toEqual({ text: '高血圧（令和8年から）', how: 'full', dropped: [] });
    expect(fit('', { c: 30, l: 2 }).how).toBe('none');
  });
  it('1 行の欄は 改行を「／」に', () => {
    const r = fit('病名：高血圧\n服薬：降圧剤', { c: 54, l: 1 }, { oneLine: true });
    expect(r).toEqual({ text: '病名：高血圧／服薬：降圧剤', how: 'join', dropped: [] });
  });
  it('入らなければ 病名を 名前だけに', () => {
    const r = fit('病名：高血圧（令和8年から発症・内服で経過をみている）、糖尿病（平成20年から発症）\n服薬：降圧剤', { c: 30, l: 1 }, { oneLine: true });
    expect(r.how).toBe('names'); expect(r.text).toBe('病名：高血圧、糖尿病／服薬：降圧剤'); expect(r.dropped).toEqual([]);
  });
  it('既往歴が 何行かに分かれていても 病名の続きとして 名前だけに', () => {
    const r = fit('病名：高血圧（令和8年から発症・内服中）、糖尿病（平成20年から）\n脳梗塞後遺症 令和5年発症\n変形性膝関節症\n服薬：降圧剤を朝と夕に服用しています', { c: 30, l: 1 }, { oneLine: true });
    expect(r.text).toBe('病名：高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症'); expect(r.how).toBe('drop'); expect(r.dropped).toEqual(['服薬：降圧剤を朝と夕に服用しています']);
    const q = fit('病名：高血圧（令和8年から発症・内服中）、糖尿病（平成20年から）\n脳梗塞後遺症 令和5年発症\n変形性膝関節症\n服薬：降圧剤', { c: 39, l: 2 });
    expect(q.text).toBe('病名：高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症\n服薬：降圧剤'); expect(q.how).toBe('names');
  });
  it('それでも入らなければ 後ろから外して 外した言葉を返す', () => {
    const r = fit('病名：高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症\n服薬：降圧剤・血糖降下薬', { c: 20, l: 1 }, { oneLine: true });
    expect(r.how).toBe('drop'); expect(r.text).toBe('病名：高血圧、糖尿病、脳梗塞後遺症'); expect(r.dropped).toEqual(['変形性膝関節症', '服薬：降圧剤・血糖降下薬']);
    expect(ok(r.text, { c: 20, l: 1 })).toBe(true);
  });
  it('病名の欄(dzAll・namesAlways)は 入るときも 名前だけ', () => {
    const r = fit('高血圧（令和8年から発症）\n糖尿病 平成20年〜', { c: 30, l: 2 }, { dzAll: true, namesAlways: true });
    expect(r.text).toBe('高血圧、糖尿病'); expect(r.how).toBe('names');
  });
  it('病名の欄で 名前が多いときは 後ろから外す', () => {
    const r = fit('高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症、骨粗鬆症', { c: 10, l: 2 }, { dzAll: true, namesAlways: true });
    expect(r.how).toBe('drop'); expect(ok(r.text, { c: 10, l: 2 })).toBe(true); expect(r.text.startsWith('高血圧、糖尿病')).toBe(true); expect(r.dropped[r.dropped.length - 1]).toBe('骨粗鬆症');
  });
  it('名前が取れない文(1 字の病名など)は 文のまま', () => {
    const r = fit('癌', { c: 30, l: 2 }, { dzAll: true, namesAlways: true });
    expect(r.text).toBe('癌');
  });
  it('ふつうの欄は 行ごとに 後ろから外す', () => {
    const r = fit('趣味・楽しみ：園芸\n性格・人柄：おだやか\n他サービスの利用：訪問介護を週 2 回', { c: 22, l: 2 });
    expect(r.how).toBe('drop'); expect(r.text).toBe('趣味・楽しみ：園芸\n性格・人柄：おだやか'); expect(r.dropped).toEqual(['他サービスの利用：訪問介護を週 2 回']);
  });
  it('長い 1 文は 字で切る', () => {
    const r = fit('あ'.repeat(50), { c: 10, l: 2 });
    expect(r.how).toBe('cut'); expect(r.text).toBe('あ'.repeat(20)); expect(r.dropped).toEqual(['（文の途中まで）']);
  });
});

describe('pfFitAll', () => {
  it('欄ごとに整えて、形を変えた欄だけ 知らせに入れる', () => {
    const caps = { byomei: { c: 30, l: 2 }, gappei: { c: 20, l: 1 }, honninKibou: { c: 22, l: 3 } };
    const r = pfFitAll({ byomei: '高血圧（令和8年から発症）', gappei: '病名：高血圧、糖尿病、脳梗塞後遺症、変形性膝関節症\n服薬：降圧剤', honninKibou: '歩きたい', jiritsuBody: 'J2' }, caps, ok, cut, { byomei: { dzAll: true, namesAlways: true } });
    expect(r.vals.byomei).toBe('高血圧'); expect(r.vals.honninKibou).toBe('歩きたい'); expect(r.vals.jiritsuBody).toBe('J2');
    expect(ok(r.vals.gappei, caps.gappei)).toBe(true); expect(r.notes.map(n => n.key)).toEqual(['gappei']); expect(r.notes[0].dropped.length).toBeGreaterThan(0);
  });
});

// ★ trial861: 入っている文の下に 書き足す
describe('pfAppend', () => {
  const okN = (n) => (t) => Array.from(t).length <= n;
  it('空の欄には そのまま入る', () => { expect(pfAppend('', 'してみたい：買い物、散歩', okN(40))).toMatchObject({ text: 'してみたい：買い物、散歩', added: 'してみたい：買い物、散歩', how: 'full', dropped: [] }); });
  it('入っている文は残して 下に足す', () => { const r = pfAppend('歩いて買い物に行きたい', 'してみたい：散歩', okN(40)); expect(r.text).toBe('歩いて買い物に行きたい\nしてみたい：散歩'); expect(r.how).toBe('full'); });
  it('1 行の欄は「／」でつなぐ', () => { const r = pfAppend('転倒に注意', '【心身機能】筋力低下:あり\n【生活動作】入浴:一部介助', okN(60), { oneLine: true }); expect(r.text).toBe('転倒に注意／【心身機能】筋力低下:あり／【生活動作】入浴:一部介助'); });
  it('同じ文が もう入っていれば 足さない', () => { expect(pfAppend('転倒に注意／【心身機能】筋力低下:あり', '【心身機能】筋力低下:あり', okN(60), { oneLine: true }).how).toBe('same'); expect(pfAppend('A\nしてみたい：散歩', 'してみたい：散歩', okN(60)).how).toBe('same'); });
  it('入りきらない分は 後ろから外して 知らせる', () => { const r = pfAppend('', 'してみたい：買い物、散歩、園芸、旅行', okN(14)); expect(r.how).toBe('drop'); expect(r.text).toBe('してみたい：買い物、散歩'); expect(r.dropped).toEqual(['園芸', '旅行']); });
  it('入っている文は 削らない(足す方だけ外す)', () => { const r = pfAppend('歩いて買い物に行きたい', 'してみたい：買い物、散歩、園芸', okN(26)); expect(r.text.startsWith('歩いて買い物に行きたい\n')).toBe(true); expect(r.dropped).toEqual(['園芸']); });
  it('欄がいっぱいなら 何も足さない', () => { const r = pfAppend('あいうえおかきくけこ', 'してみたい：買い物', okN(12)); expect(r).toMatchObject({ text: 'あいうえおかきくけこ', added: '', how: 'nofit' }); });
  it('空の欄に 長い 1 文は 字で切る', () => { const r = pfAppend('', 'あいうえおかきくけこさしすせそ', okN(10), { cut: (t) => Array.from(t).slice(0, 10).join('') }); expect(r.how).toBe('cut'); expect(r.text).toBe('あいうえおかきくけこ'); expect(r.dropped).toContain('（文の途中まで）'); });
  it('入るところまで入れたあと もう一度押しても 重ねない', () => { const one = pfAppend('', 'してみたい：買い物、散歩、園芸、旅行', okN(14)); expect(pfAppend(one.text, 'してみたい：買い物、散歩、園芸、旅行', okN(14)).how).toBe('same'); const two = pfAppend('歩きたい', 'してみたい：買い物、散歩、園芸', okN(18)); expect(two.how).toBe('drop'); expect(pfAppend(two.text, 'してみたい：買い物、散歩、園芸', okN(18)).how).toBe('same'); });
  it('足す文が無ければ 何もしない', () => { expect(pfAppend('A', '  ', okN(10)).how).toBe('none'); });
});
