// ★ 2027-01-01 trial864(本部「半分にした時に 文字が消える(かぶる)・記録でない画面が 半分より狭まらないように・見やすく」)
//   担当者会議記録の「分割」のあいだ、本体(左)を「その幅の端末」として並べるための道具。
//   いままでは 本体の幅だけ縮めて、並びの切り替え(@media と tsuViewW)は 窓ぜんたいの幅のままだった
//   = 1440px の窓の並びを 700px に押し込んでいた(サイドバーが残る・帯の文字が重なる・欄が縦に折れる)。
//   - 幅の決まり: 本体は 720px より狭くしない・記録は 窓の半分まで(dockAvail / dockRecW)
//   - 並びの幅: 本体の幅(ただし 768px より狭い並び = スマホ用の画面 には切り替えない)(dockLayoutW)
//   - CSS: 幅で決まる @media を 並びの幅で言い直す(dockMediaOn)。分割をやめたら 元に戻す(dockMediaOff)
export const TSU_DOCK_MAIN_MIN = 720;
export const TSU_DOCK_REC_MIN = 280;
export const TSU_DOCK_LAYOUT_MIN = 768;
export const TSU_DOCK_RATIO_MAX = 0.5;
export const dockAvail = (stageW) => Number(stageW) >= TSU_DOCK_MAIN_MIN + TSU_DOCK_REC_MIN;
export const dockRecMax = (stageW) => Math.max(TSU_DOCK_REC_MIN, Math.min(Math.round(stageW * TSU_DOCK_RATIO_MAX), Math.round(stageW - TSU_DOCK_MAIN_MIN)));
export const dockRecW = (stageW, ratio) => Math.max(TSU_DOCK_REC_MIN, Math.min(dockRecMax(stageW), Math.round(stageW * (Number(ratio) || 0))));
export const dockLayoutW = (stageW, recW) => Math.max(TSU_DOCK_LAYOUT_MIN, Math.round(stageW - recW));

const _px = (num, unit) => (unit === 'px' ? num : (unit === 'rem' || unit === 'em') ? num * 16 : NaN);
// 1 つの条件(「and」でつないだもの)。幅のほかは 画面の種類(screen / all)と 指・マウスの別(pointer / hover)だけ読む。ほか(print・向き・高さ・解像度 など)が混ざるものは null = さわらない
const _one = (q, w, other) => {
  const toks = q.split(/\s+and\s+/); let ok = true, sawW = false;
  for (let tk of toks) {
    tk = tk.trim(); if (!tk) return null;
    if (tk === 'screen' || tk === 'all') continue;
    let m = tk.match(/^\(\s*(min|max)-width\s*:\s*([\d.]+)(px|rem|em)\s*\)$/);
    if (m) { const v = _px(Number(m[2]), m[3]); if (!(v >= 0)) return null; sawW = true; if (m[1] === 'min' ? !(w >= v) : !(w <= v)) ok = false; continue; }
    m = tk.match(/^\(\s*width\s*(>=|<=|>|<)\s*([\d.]+)(px|rem|em)\s*\)$/);
    if (m) { const v = _px(Number(m[2]), m[3]); if (!(v >= 0)) return null; sawW = true; const op = m[1]; if (!(op === '>=' ? w >= v : op === '<=' ? w <= v : op === '>' ? w > v : w < v)) ok = false; continue; }
    if (/^\(\s*(any-)?(pointer|hover)\s*:\s*[a-z]+\s*\)$/.test(tk)) { const r = other ? other(tk) : null; if (r !== true && r !== false) return null; if (!r) ok = false; continue; }
    return null;
  }
  return sawW ? ok : null;
};
// 幅で決まる @media の条件を、幅 w の画面として 真 / 偽 に。読めないもの・幅が出てこないものは null
export const mediaWidthEval = (text, w, other) => {
  const t = String(text == null ? '' : text).trim().toLowerCase(); if (!t) return null;
  let any = false;
  for (const part of t.split(',')) { const r = _one(part.trim(), w, other); if (r === null) return null; if (r) any = true; }
  return any;
};

let _orig = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
let _touched = new Set();
let _obs = null;
let _w = 0;
const _other = (tk) => { try { return !!window.matchMedia(tk).matches; } catch { return null; } };
const _walk = (rules, fn) => {
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i]; if (!r) continue;
    if (r.type === 1) continue; // ふつうの決まり(中は見ない)
    if (r.type === 3) { try { if (r.styleSheet && r.styleSheet.cssRules) _walk(r.styleSheet.cssRules, fn); } catch {} continue; }
    if (r.type === 4 && r.media) fn(r);
    try { if (r.cssRules && r.cssRules.length) _walk(r.cssRules, fn); } catch {}
  }
};
const _apply = () => {
  if (!(_w > 0) || typeof document === 'undefined' || !_orig) return;
  const sheets = document.styleSheets;
  for (let i = 0; i < sheets.length; i++) {
    let rules = null; try { rules = sheets[i].cssRules; } catch { rules = null; } // ほかの場所から読むもの(字体)は 読めない = さわらない
    if (!rules) continue;
    _walk(rules, (r) => {
      try {
        let o = _orig.get(r); if (o === undefined) { o = r.media.mediaText; _orig.set(r, o); }
        const v = mediaWidthEval(o, _w, _other); if (v === null) return;
        if (!v && String(r.cssText || '').indexOf('tsu-meet-dock') >= 0) return; // 分割そのものの決まりは 切らない
        const want = v ? 'all' : 'not all';
        if (r.media.mediaText !== want) r.media.mediaText = want;
        _touched.add(r);
      } catch {}
    });
  }
};
const _onMut = (muts) => {
  for (const m of muts) {
    const t = m.target;
    if (t && (t.nodeName === 'STYLE' || (t.parentNode && t.parentNode.nodeName === 'STYLE'))) { _apply(); return; }
    const an = m.addedNodes || [];
    for (let i = 0; i < an.length; i++) { const n = an[i]; if (n && n.nodeType === 1 && (n.nodeName === 'STYLE' || n.nodeName === 'LINK' || (n.querySelector && n.querySelector('style')))) { _apply(); return; } }
  }
};
// 分割のあいだ: 幅 w の画面として @media を言い直す。あとから足された <style> も 同じに(描く前に)
export const dockMediaOn = (w) => {
  const nw = Math.round(Number(w) || 0); if (!(nw > 0)) { dockMediaOff(); return; }
  _w = nw; _apply();
  try { if (!_obs && typeof MutationObserver !== 'undefined') { _obs = new MutationObserver(_onMut); _obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true }); } } catch {}
  try { window.addEventListener('load', _apply); } catch {}
};
// 分割をやめた: 元の条件に戻す
export const dockMediaOff = () => {
  _w = 0;
  try { if (_obs) { _obs.disconnect(); _obs = null; } } catch {}
  try { window.removeEventListener('load', _apply); } catch {}
  _touched.forEach((r) => { try { const o = _orig.get(r); if (typeof o === 'string' && r.media.mediaText !== o) r.media.mediaText = o; } catch {} });
  _touched = new Set();
};
