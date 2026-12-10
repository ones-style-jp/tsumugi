// 地図に渡す住所(2026-12-11)
//   Google マップ(ナビ・地図のリンク・経路の計算)は、建物名・階・部屋番号が付いていると
//   「該当する場所がありません」になることがある(例: 「…1-2-3 ◯◯ガーデン1階」)。
//   地図に渡すときだけ 番地(◯丁目◯番◯号 / 1-2-3)までに切る。画面や紙に出す住所は変えない。
const KNUM = '〇一二三四五六七八九十';
const z2h = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const SKIP_AFTER = /^\s*(条|線|番町|番街)/;   // 町の名前に入っている数字(北1条・5番町 など)

export function mapAddr(raw) {
  let s = z2h(String(raw == null ? '' : raw)).replace(/[　\t\r\n]+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^〒?\s*\d{3}\s*[-‐−–—―ーｰ－]?\s*\d{4}\s+/, '').replace(/^〒\s*\d{3}\s*[-‐−–—―ーｰ－]?\s*\d{4}\s*/, '');
  s = s.replace(/(\d)\s*[‐−–—―ーｰ－-]\s*(?=\d)/g, '$1-');
  // 番地の始まり: 「◯丁目」(漢数字も)か、町の名前の一部でない最初の数字
  const reStart = new RegExp(`(\\d+|[${KNUM}]+(?=\\s*丁目))`, 'g');
  let i = -1, m;
  while ((m = reStart.exec(s))) {
    const after = s.slice(m.index + m[0].length);
    if (/^\d/.test(m[0]) && SKIP_AFTER.test(after)) continue;
    i = m.index; break;
  }
  if (i < 0) return s;
  // 番地が無く、最初の数字が階・部屋番号のとき(「◯◯ガーデン1階」だけ)は、その印だけ外す
  if (/^\d+\s*(階|F|f|Ｆ|号室|号棟|棟)/.test(s.slice(i))) {
    return s.replace(/\s*(地下)?\d+\s*(階|F|f|Ｆ|号室)\s*$/, '').trim();
  }
  let j = i, comps = 0, lastSep = '', sepStart = i;
  for (;;) {
    const rest = s.slice(j);
    const d = (comps === 0 ? new RegExp(`^(\\d+|[${KNUM}]+(?=\\s*丁目))`) : /^(\d+)/).exec(rest);
    if (!d) { j = sepStart; break; }
    // 「1-2-301」の 3 つ目が 100 以上 → 部屋番号とみて外す(号が 100 を超える住所はまず無い)
    if (comps === 2 && lastSep === '-' && Number(d[1]) >= 100) { j = sepStart; break; }
    j += d[0].length; comps++;
    const c = /^(\s*)(丁目|番地の|番地|番の|番|号|-|の|ノ)\s*/.exec(s.slice(j));
    if (!c) break;
    const word = c[2];
    const wordEnd = j + c[1].length + word.length;
    if (word === '号') { j = wordEnd; break; }
    const hasNext = /^\d/.test(s.slice(j + c[0].length));
    if (!hasNext || comps >= 3) { if (word === '丁目' || word === '番地' || word === '番') j = wordEnd; break; }
    sepStart = j; lastSep = word; j += c[0].length;
  }
  return s.slice(0, j).trim();
}
