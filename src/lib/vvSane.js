// ★ 2026-12-11(本部の SQL の結果・下のタブが下へ消えていく件): 一部の iPhone は「見えている範囲」(visualViewport)を壊れた数字で返す。
//   高さが −62(マイナス)・ずれ(offsetTop)がスクロールした量と同じ値。つむぎがそれを信じて、スクロールした分だけ下のタブを下へ動かしていた。
//   ここで数字を確かめ、壊れているときは「無いもの」として扱う(呼ぶ側は window.innerWidth / innerHeight を使う・ずれは 0)。
//   決まり: 高さ・幅は 50px より大きい / ずれは 0 以上 / ずれ + 高さは 画面の高さ(lim)を超えない(見えている範囲は固定の枠の中にあるはず)
export const tsuVvOk = (vv, lim) => {
  try {
    if (!vv) return false;
    const h = Number(vv.height), w = Number(vv.width), o = Number(vv.offsetTop) || 0;
    if (!(h > 50) || !(w > 50) || o < 0) return false;
    if (Number(lim) > 0 && o + h > Number(lim) + 4) return false;
    return true;
  } catch { return false; }
};
// 画面の高さの上限(固定の枠・窓・端末の画面のうち いちばん大きいもの)
export const tsuVvLim = (win) => {
  try { const w = win || window; const d = w.document && w.document.documentElement; return Math.max(Number(w.screen && w.screen.height) || 0, Number(w.innerHeight) || 0, Number(d && d.clientHeight) || 0); } catch { return 0; }
};
// 使える visualViewport(壊れている・無いときは null)
export const tsuVv = (win) => {
  try { const w = win || (typeof window !== 'undefined' ? window : null); if (!w) return null; const vv = w.visualViewport; return tsuVvOk(vv, tsuVvLim(w)) ? vv : null; } catch { return null; }
};
