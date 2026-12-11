// ★ 2026-12-11 trial727(総点検「保存せずに閉じると、知らせなしに消える画面がある」・本部「何をどう変えたかも箇条書きで出ると、誤タップかどうか判断しやすい」)
//   小窓や入力画面の枠に data-tsu-guard="名前" を付けておくと、その中の入力欄(input / textarea / select)に
//   さわった時点の値を覚える。× やキャンセルで閉じるときに今の値と比べ、変わっていれば
//   「保存していません」の小窓に 変えたところ(項目名：前 → 後)を並べて、保存する / 保存せずに閉じる / 編集に戻る を選んでもらう。
//   ・覚えるのは画面の中だけ(保存もしない・送らない)。枠が画面から消えれば一緒に消える
//   ・押して選ぶ札(入力欄でないもの)は拾えない → 呼ぶ側が dirty: true を渡せば「そのほかの変更」として出す
const _touched = new WeakMap(); // 枠 → Map(欄 → { label, before })
let _installed = false;
const _isField = (el) => !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '') && !['button', 'submit', 'file', 'hidden', 'image', 'reset'].includes(String(el.type || '').toLowerCase());
const _clean = (t) => String(t || '').replace(/\s+/g, ' ').replace(/[＊*※]|必須|任意/g, '').replace(/[：:]\s*$/, '').trim();
export const tsuGuardValue = (el) => {
  try {
    const type = String(el.type || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio') return el.checked ? 'あり' : 'なし';
    if ((el.tagName || '') === 'SELECT') { const o = el.options && el.options[el.selectedIndex]; return o ? _clean(o.text) : ''; }
    return String(el.value == null ? '' : el.value);
  } catch { return ''; }
};
export const tsuGuardLabel = (el) => {
  try {
    const a = el.getAttribute('aria-label') || el.getAttribute('data-label'); if (a && _clean(a)) return _clean(a).slice(0, 24);
    if (el.id) { const l = document.querySelector(`label[for="${(window.CSS && CSS.escape) ? CSS.escape(el.id) : el.id}"]`); if (l && _clean(l.innerText)) return _clean(l.innerText).slice(0, 24); }
    const type = String(el.type || '').toLowerCase();
    const wrap = el.closest('label');
    if (wrap) { const t = _clean(wrap.innerText); if (t && (type === 'checkbox' || type === 'radio' || t.length <= 24)) return t.slice(0, 24); }
    // 欄より前にある、いちばん近い見出し。まず label / 表の見出し を探し、無ければ小さい文字の見出し(ボタンの中の文字は見出しにしない)
    const _before = (x) => !x.contains(el) && !x.querySelector('input, textarea, select') && !x.closest('button, a, [role="button"]') && (x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (const sel of ['label, th, legend, [data-tsu-label]', 'h3, h4, .text-xs, .text-\\[11px\\], .text-\\[12px\\], .text-\\[13px\\], .text-sm']) {
      let p = el.parentElement;
      for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
        const c = [...p.querySelectorAll(sel)].filter(_before);
        const hit = c.length ? c[c.length - 1] : null;
        if (hit) { const t = _clean((hit.innerText || '').split('\n')[0]); if (t && t.length <= 30) return t.slice(0, 24); }
      }
    }
    const ph = _clean(String(el.getAttribute('placeholder') || '').replace(/[（(]\s*例[^）)]*[）)]/g, '')); if (ph && !/^例/.test(ph)) return ph.slice(0, 24);
  } catch {}
  return '入力欄';
};
const _note = (el) => {
  try {
    if (!_isField(el)) return; const box = el.closest('[data-tsu-guard]'); if (!box) return;
    let m = _touched.get(box); if (!m) { m = new Map(); _touched.set(box, m); }
    if (!m.has(el)) m.set(el, { label: tsuGuardLabel(el), before: tsuGuardValue(el) });
  } catch {}
};
export const tsuGuardInstall = () => {
  if (_installed || typeof document === 'undefined') return; _installed = true;
  document.addEventListener('focusin', (e) => _note(e.target), true);
  document.addEventListener('pointerdown', (e) => { const t = e.target; if (!t || !t.closest) return; const f = _isField(t) ? t : (t.closest('label') ? t.closest('label').querySelector('input, select, textarea') : null); if (f) _note(f); }, true);
};
// 前と後を短く(長い文は頭だけ・空は「(空欄)」)
export const tsuGuardShort = (v, n = 22) => { const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); if (!s) return '(空欄)'; return s.length > n ? s.slice(0, n) + '…' : s; };
// 変わった欄だけを並べる(同じ項目名が続いたら 1 つに)
export const tsuGuardDiff = (entries) => {
  const out = []; const seen = new Set();
  for (const e of (entries || [])) { if (!e || String(e.before) === String(e.after)) continue;
    // 長い文は、頭が同じなら変わった所の少し手前から出す(頭だけ出すと 前 と 後 が同じに見える)
    let bf = String(e.before == null ? '' : e.before).replace(/\s+/g, ' ').trim(), af = String(e.after == null ? '' : e.after).replace(/\s+/g, ' ').trim();
    if (bf.length > 22 || af.length > 22) { let k = 0; const mx = Math.min(bf.length, af.length); while (k < mx && bf[k] === af[k]) k++; if (k > 10) { const cut = k - 6; bf = bf.length > cut ? '…' + bf.slice(cut) : bf; af = '…' + af.slice(cut); } }
    const line = `${e.label || '入力欄'}：${tsuGuardShort(bf)} → ${tsuGuardShort(af)}`; if (seen.has(line)) continue; seen.add(line); out.push(line); }
  return out;
};
const _box = (name) => { try { return typeof name === 'string' ? document.querySelector(`[data-tsu-guard="${name}"]`) : name; } catch { return null; } };
export const tsuGuardChanges = (name) => {
  const box = _box(name); const m = box && _touched.get(box); if (!m) return [];
  const ent = []; m.forEach((v, el) => { if (el.isConnected) ent.push({ label: v.label, before: v.before, after: tsuGuardValue(el) }); });
  return tsuGuardDiff(ent);
};
// 下書きの欄(data-tsu-draft="項目名")に文字が残っているものを並べる(送ったら空に戻る欄 = 残っていれば まだ送っていない下書き)
export const tsuGuardDrafts = (name) => {
  const box = _box(name); if (!box) return []; const ent = [];
  try { box.querySelectorAll('[data-tsu-draft]').forEach(el => { if (!_isField(el)) return; const v = tsuGuardValue(el); if (String(v).trim()) ent.push({ label: el.getAttribute('data-tsu-draft') || tsuGuardLabel(el), before: '', after: v }); }); } catch {}
  return tsuGuardDiff(ent);
};
export const tsuGuardReset = (name) => { const box = _box(name); if (box) _touched.delete(box); };
// 小窓。返り値: 'save' | 'discard' | 'back'
export const tsuGuardAsk = ({ lines = [], canSave = false, what = '閉じる', title = '', lead = '', saveLabel = '', discardLabel = '' } = {}) => new Promise((resolve) => {
  try {
    const ov = document.createElement('div'); ov.setAttribute('data-testid', 'tsu-guard-ask'); ov.setAttribute('data-tsu-nolock', '1');
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:center;padding:16px;';
    const card = document.createElement('div'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
    card.style.cssText = 'background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,0.3);width:100%;max-width:420px;max-height:86vh;overflow:auto;padding:20px 18px 16px;box-sizing:border-box;color:#1e293b;font-size:16px;line-height:1.6;';
    const h = document.createElement('div'); h.textContent = title || '保存していません'; h.style.cssText = 'font-weight:700;font-size:18px;margin-bottom:6px;';
    const p = document.createElement('div'); p.textContent = lead || (lines.length ? '変えたところ' : 'このまま閉じると、入れた内容は消えます。'); p.style.cssText = 'font-size:14px;color:#475569;margin-bottom:6px;';
    card.appendChild(h); card.appendChild(p);
    if (lines.length) {
      const ul = document.createElement('ul'); ul.setAttribute('data-testid', 'tsu-guard-list'); ul.style.cssText = 'margin:0 0 12px;padding:10px 12px 10px 28px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;font-size:15px;';
      lines.slice(0, 8).forEach(t => { const li = document.createElement('li'); li.textContent = t; li.style.cssText = 'margin:2px 0;word-break:break-all;'; ul.appendChild(li); });
      if (lines.length > 8) { const li = document.createElement('li'); li.textContent = `ほか ${lines.length - 8} 件`; li.style.cssText = 'margin:2px 0;color:#9a3412;list-style:none;'; ul.appendChild(li); }
      card.appendChild(ul);
    }
    const done = (r) => { try { document.removeEventListener('keydown', onKey, true); ov.remove(); } catch {} resolve(r); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done('back'); } };
    const btn = (label, id, css, r) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('data-testid', id); b.style.cssText = 'display:block;width:100%;min-height:46px;border-radius:12px;font-size:16px;font-weight:700;margin-top:8px;cursor:pointer;' + css; b.addEventListener('click', (e) => { e.stopPropagation(); done(r); }); card.appendChild(b); return b; };
    if (canSave) btn(saveLabel || '保存する', 'tsu-guard-save', 'background:#2f7a3d;color:#fff;border:1px solid #2f7a3d;', 'save');
    btn(discardLabel || `保存せずに${what}`, 'tsu-guard-discard', 'background:#fff;color:#c2410c;border:2px solid #fdba74;', 'discard');
    btn('編集に戻る', 'tsu-guard-back', 'background:#f1f5f9;color:#334155;border:1px solid #e2e8f0;', 'back');
    ov.addEventListener('click', (e) => { if (e.target === ov) done('back'); });
    ov.appendChild(card); document.body.appendChild(ov); document.addEventListener('keydown', onKey, true);
  } catch { resolve('discard'); }
});
// 「追加」を押していない入力: data-tsu-add-in="項目名" の欄に文字が残っているもの。btn = その欄のすぐ後ろにある「追加」のボタン
export const tsuPendingAdds = (root) => {
  const out = [];
  try { (root || document).querySelectorAll('[data-tsu-add-in]').forEach(el => {
    const v = String(el.value || '').trim(); if (!v || !el.isConnected) return; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return;
    let box = el.parentElement, btn = null;
    for (let i = 0; i < 3 && box && !btn; i++, box = box.parentElement) btn = [...box.querySelectorAll('button')].find(b => /追加/.test(b.innerText || '') && (el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) || null;
    out.push({ el, btn, label: el.getAttribute('data-tsu-add-in') || '追加', value: v });
  }); } catch {}
  return out;
};
// 閉じる処理を包む: 変わっていなければそのまま閉じる。変わっていれば小窓で聞く
//   opts.dirty: 入力欄では拾えない変更があるか(札を押した など)／ opts.save: 「保存する」を押したときの処理(無ければボタンを出さない)／ opts.what: 「閉じる」「移る」
export const tsuGuardClose = (name, close, opts = {}) => {
  let lines = []; try { lines = tsuGuardChanges(name); } catch {}
  const dirty = typeof opts.dirty === 'function' ? !!opts.dirty() : !!opts.dirty;
  if (!lines.length && !dirty) { close(); return; }
  if (!lines.length && dirty) lines = ['入力欄のほかの変更(押して選ぶ項目など)'];
  tsuGuardAsk({ lines, canSave: typeof opts.save === 'function', what: opts.what || '閉じる' }).then((r) => {
    if (r === 'discard') { tsuGuardReset(name); close(); }
    else if (r === 'save') { try { tsuGuardReset(name); opts.save(); } catch {} }
  });
};
if (typeof window !== 'undefined') tsuGuardInstall();
