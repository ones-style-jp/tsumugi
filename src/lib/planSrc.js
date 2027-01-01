// ★ 2026-12-31 trial862(本部「取り込むボタンが ずっとあると 曖昧で分からない。まだ取り込まれていない / 変わっている ときだけ出す。押すと どこを変えるかが出る」):
//   計画書の「ほかの様式から取り込む」のボタンを、入れるものがあるときだけ出すための部品。
//   ・入れるもの = 元の様式にあって、計画書の欄に まだ入っていない文(欄が空 / 下に書き足せる / 元の文と違う)
//   ・小窓で「入れる」か「入れずに 知らせを消す」を選んだ文は、元の文の印を 計画書に控える(_srcSeen)。元の文が変わるまで 同じ知らせは出さない
//     (取り込んだあと 職員が文を整えたときに、同じ知らせが 何度も出ないように)
//   ・入力済みの欄を 置きかえる形(replace)は、控えがあって 元の文が そのときから変わったときだけ 知らせる
//     (職員が書き直しただけで「変わっています」と出さない。控えは 保存のときに 今の元の文で作る = srcSeenBase)
//   ・空欄に入れる形で 入れた行は 控えない(あとで 欄を空にしたら また出る)。下に書き足す形・置きかえる形(memo)と、入れなかった行は 控える
//   ・「もう一度出す」は 控えを 空の印にする(鍵は残す = 置きかえる形の行も また出る)
//   ・控えは _ で始まる鍵 = 署名の中身の印(planSignHash)には入らない
const _flat = (t) => String(t ?? '').replace(/[\s／、]+/g, '');
// 元の文の印(短い文字列)。空白・改行・区切りの違いは見ない
export const srcSig = (t) => { const s = _flat(t); let h1 = 5381, h2 = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = ((h1 << 5) + h1 + c) | 0; h2 = ((h2 << 5) + h2 ^ c) | 0; } return (h1 >>> 0).toString(36) + '.' + (h2 >>> 0).toString(36) + '.' + s.length.toString(36); };
const _src = (it) => (it && it.src != null) ? it.src : (it ? it.text : '');
// 前に 見た(入れた / 知らせを消した)文と 同じか
export const srcIsSeen = (it, seen) => !!(it && it.sid && seen && seen[it.sid] && seen[it.sid] === srcSig(_src(it)));
// まだ知らせていない行だけ
const _has = (it, seen) => !!(it && it.sid && seen && Object.prototype.hasOwnProperty.call(seen, it.sid));
export const srcPend = (items, seen) => (Array.isArray(items) ? items : []).filter(it => it && !srcIsSeen(it, seen) && !(it.replace && !_has(it, seen)));
// 「内容が変わっています」の行か(前に見た文と違う / 入力済みの欄を 置きかえる形)。それ以外は「まだ入っていません」
export const srcIsChanged = (it, seen) => !!(it && (it.replace || (it.sid && seen && seen[it.sid] && seen[it.sid] !== srcSig(_src(it)))));
// 小窓を「入れる」で閉じたとき: 入れなかった行と、入れた行のうち 書き足す形・置きかえる形(memo)を 控える
export const srcSeenAfter = (seen, all, sel) => { const S = new Set((Array.isArray(sel) ? sel : []).map(it => it && it.sid).filter(Boolean)); return srcSeenAdd(seen, (Array.isArray(all) ? all : []).filter(it => it && it.sid && (!S.has(it.sid) || it.memo || it.replace))); };
// 「もう一度出す」: 鍵は残して 印を空に
export const srcSeenReset = (seen) => Object.fromEntries(Object.keys(seen && typeof seen === 'object' ? seen : {}).map(k => [k, '']));
// 保存のとき: 控えの無い行だけ 今の元の文で控える(置きかえる形の 始まりの控え)
export const srcSeenBase = (seen, items) => { const o = { ...(seen && typeof seen === 'object' ? seen : {}) }; (Array.isArray(items) ? items : []).forEach(it => { if (it && it.sid && !Object.prototype.hasOwnProperty.call(o, it.sid)) o[it.sid] = srcSig(_src(it)); }); return o; };
// 小窓に出した行を 見たことにする(入れた行も 入れなかった行も)
export const srcSeenAdd = (seen, items) => { const o = { ...(seen && typeof seen === 'object' ? seen : {}) }; (Array.isArray(items) ? items : []).forEach(it => { if (it && it.sid) o[it.sid] = srcSig(_src(it)); }); return o; };
// ボタン 1 つぶん: 残っている行・欄の名前・変わっている数・消した知らせの数
export const srcBtn = (items, seen) => { const all = (Array.isArray(items) ? items : []).filter(Boolean); const p = srcPend(all, seen);
  const labels = []; p.forEach(it => { (Array.isArray(it.labels) && it.labels.length ? it.labels : [it.short || it.label]).forEach(x => { const l = String(x || '').trim(); if (l && !labels.includes(l)) labels.push(l); }); });
  return { n: p.length, items: p, labels, changed: p.filter(it => srcIsChanged(it, seen)).length, hid: all.filter(it => srcIsSeen(it, seen)).length }; };
// 欄の名前を 短く並べる(3 つまで・あとは「ほか N 欄」)
export const srcLabelLine = (labels, max = 3) => { const L = Array.isArray(labels) ? labels : []; return L.length <= max ? L.join('・') : `${L.slice(0, max).join('・')} ほか ${L.length - max} 欄`; };
