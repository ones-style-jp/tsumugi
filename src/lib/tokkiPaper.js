// ★ 2026-12-13 trial743(本部「特記の欄は文字数の制限なしに。サービス提供記録の紙には 100 字まで入る、と書いておけばいい」):
//   特記の入力に上限は付けない。紙(サービス提供記録・日誌)は 様式も字の大きさも変えず、入る所までを出して 終わりを「…（続きは支援経過表）」にする。
//   数え方は入力欄と同じ(改行すると、その行の残りも使う。1 行 50 字 × 2 行 = 100 字)。
// ★ 2026-12-14 trial746(本部「紙は 130 字くらい入りそう。『続きは支援経過表』を入れると 120 字くらい」): サービス提供記録の紙の特記は 10px の字で 1 行 およそ 63〜66 字 × 2 行。
//   紙に入る量を 100 → 130 字(1 行 65 字 × 2 行)に。入りきらないときは 本文 約 119 字 +「…（続きは支援経過表）」。日誌の紙は行が低いので 今までどおり 100 字(TOKKI_DIARY_*)
export const TOKKI_PAPER_MAX = 130;
export const TOKKI_PAPER_COLS = 65;
export const TOKKI_DIARY_MAX = 100;
export const TOKKI_DIARY_COLS = 50;
export const TOKKI_MORE = '…（続きは支援経過表）';
export const TOKKI_MORE_NONE = '…（以下略）';

// 改行は「その行の残り」も数える(App.jsx の tsuNlLen と同じ式)
export const tokkiNlLen = (text, c = TOKKI_PAPER_COLS) => {
  const t = String(text ?? '');
  if (!c) return [...t].length;
  const ls = t.split('\n');
  let used = 0;
  ls.forEach((ln, i) => { const w = [...ln].length; used += i < ls.length - 1 ? Math.max(1, Math.ceil(w / c)) * c : w; });
  return used;
};

const rtrim = (s) => String(s ?? '').replace(/[\s　]+$/, '');

// 紙に入りきらない長さか(終わりの空白・改行は数えない)
export const tokkiOver = (text, max = TOKKI_PAPER_MAX, c = TOKKI_PAPER_COLS) => tokkiNlLen(rtrim(text), c) > max;

// 紙に出す形。入る長さなら そのまま(head = 元の文字・more = '')。入りきらないときは head + more が max に入る所で切る
export const tokkiPaper = (text, more = TOKKI_MORE, max = TOKKI_PAPER_MAX, c = TOKKI_PAPER_COLS) => {
  const raw = String(text ?? '');
  if (!tokkiOver(raw, max, c)) return { head: raw, more: '' };
  const a = [...rtrim(raw)].slice(0, max); // 字数は 行の数え方より多くならないので、先に max 字まで落としてから詰める
  while (a.length && tokkiNlLen(a.join('') + more, c) > max) a.pop();
  return { head: a.join('').replace(/[\s　、。・，,．.]+$/, ''), more };
};
