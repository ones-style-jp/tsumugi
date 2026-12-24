// ★ 2026-12-24 trial815(紙のあふれの確かめで見つかった): 通所介護計画書の紙の「プログラム（1日の流れ）」は 行の数に決まりが無く、
//   字の大きさ 7px のままだと 要介護で 11 行・要支援で 7 行を超えると サービス提供内容の枠を下へ押し広げて、下の欄(特記事項・署名欄)が紙からはみ出した。
//   → 枠に入るところまで 字を小さくする(7 → 4.5px)。それでも入らない行は 出さずに「ほか N 行」と書く(入力の画面でも知らせる)。
//   高さは 紙の幅 794px のときの px。1 行 = 字の大きさ × 1.3 × 行数 + 上下の余白 + 線 1px(実測: 7px で 1 行 14.1 / 2 行 23.2)
//   まず 行の上下の余白を詰め(2 → 1px)、それでも入らないときに 字を小さくする(読みやすさを先に)。
export const TK_FLOW_AVAIL = { kaigo: 160, shien: 95 }; // 枠の高さ(要介護 197 / 要支援 130)− 見出し 2 行(32)− いちばん下の空き行(要介護 5 / 要支援 1〜3)
const cw = (s) => { let n = 0; for (const ch of String(s ?? '')) n += /[ -~｡-ﾟ]/.test(ch) ? 0.6 : 1; return n; };
const rowH = (r, f, pad, o) => { const ln = Math.max(1, Math.ceil(cw(r && r.content) * f / o.contentW - 1e-9), Math.ceil(cw(r && r.time) * f / o.timeW - 1e-9)); return ln * f * 1.3 + pad * 2 + 1; };
export function tkFlowFit(rows, availPx, opt) {
  const o = { contentW: 100, timeW: 64, max: 7, min: 4.5, ...(opt || {}) }; const L = Array.isArray(rows) ? rows : [];
  const steps = [[o.max, 2]]; for (let f = o.max; f >= o.min - 1e-9; f = Math.round((f - 0.5) * 10) / 10) steps.push([f, 1]);
  for (const [f, pad] of steps) { if (L.reduce((h, r) => h + rowH(r, f, pad, o), 0) <= availPx) return { fs: f, pad, n: L.length, cut: 0 }; }
  const f = o.min, pad = 1; let h = f * 1.3 + pad * 2 + 1, n = 0; // 「ほか N 行」の 1 行ぶんを先に取る
  for (const r of L) { const rh = rowH(r, f, pad, o); if (h + rh > availPx) break; h += rh; n++; }
  return { fs: f, pad, n, cut: L.length - n };
}
