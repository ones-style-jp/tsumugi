// ★ 2026-12-23(本部「タブレットで体調を入力すると、入力したあと また体調の画面になっている」「ほかでも 小窓で後ろが反応するところがないか 調べて直して」)
//   小窓(画面の上に重ねて出す枠)を、タップ(click)より前の合図(指を置いた・離した瞬間)で閉じると、
//   そのあとにブラウザーが出す click が、閉じたあとに見えている 後ろの画面の 同じ位置に届く。
//   全体の守り: 指を置いた場所が「重ねて出している枠」の中で、click が来たときに その枠が もう無く、click の先が 別の場所なら、その click は捨てる。
//   ・枠が残っている(ふつうのボタン)・同じ作りの枠に届いた(描き直し)・キーボードの Enter・離れた場所の click は 止めない
export const GHOST_NEAR = 60; // 同じタップとみなす距離(px)

// 重ねて出している枠 = body の直下に出したもの(#root 以外)か、position: fixed の枠(サイドバー・下のタブは除く)
export function ghostLayerOf(el, doc, styleOf) {
  let n = el && el.nodeType === 1 ? el : (el && el.parentElement);
  while (n && n !== doc.body && n !== doc.documentElement) {
    if (n.parentNode === doc.body && n.id !== 'root') return n;
    let fixed = false; try { fixed = styleOf(n).position === 'fixed'; } catch {}
    if (fixed && !(n.getAttribute && n.getAttribute('data-testid') === 'app-sidebar') && !(n.classList && n.classList.contains('tsu-tabbar'))) return n;
    n = n.parentElement;
  }
  return null;
}
export function ghostSig(layer) { if (!layer) return ''; const c = layer.className; return `${(layer.getAttribute && layer.getAttribute('data-testid')) || ''}|${typeof c === 'string' ? c : ''}`; }

// tap = { hasLayer, sig, x, y } ／ click = { x, y, detail, layerGone, insideOld, sig }
export function ghostShouldBlock(tap, click) {
  if (!tap || !tap.hasLayer || !click) return false;
  if (click.detail === 0 && !click.x && !click.y) return false;          // キーボードの Enter・プログラムからの click
  if (Math.hypot(click.x - tap.x, click.y - tap.y) > GHOST_NEAR) return false;
  if (!click.layerGone) return false;                                     // 枠が残っている = ふつうのタップ
  if (click.insideOld) return false;
  if (click.sig && click.sig === tap.sig) return false;                   // 同じ作りの枠(描き直し)に届いた
  return true;
}

export function installGhostTapGuard(win) {
  try {
    const doc = win && win.document; if (!doc || win.__tsuGhostGuardOn) return false; win.__tsuGhostGuardOn = true;
    const styleOf = (n) => win.getComputedStyle(n);
    let tap = null;
    doc.addEventListener('pointerdown', (e) => { try { const L = ghostLayerOf(e.target, doc, styleOf); tap = L ? { hasLayer: true, layer: L, sig: ghostSig(L), x: e.clientX, y: e.clientY } : null; } catch { tap = null; } }, true);
    doc.addEventListener('click', (e) => { const t = tap; if (!t) return; if (!(e.detail === 0 && !e.clientX && !e.clientY)) tap = null;
      try { const L = t.layer; const gone = !L.isConnected || (typeof L.getClientRects === 'function' && L.getClientRects().length === 0);
        const L2 = gone ? ghostLayerOf(e.target, doc, styleOf) : null;
        if (ghostShouldBlock(t, { x: e.clientX, y: e.clientY, detail: e.detail, layerGone: gone, insideOld: !!(L.contains && L.contains(e.target)), sig: ghostSig(L2) })) {
          e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); win.__tsuGhostN = (win.__tsuGhostN || 0) + 1; }
      } catch {} }, true);
    return true;
  } catch { return false; }
}
