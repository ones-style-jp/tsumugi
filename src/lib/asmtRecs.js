// ★ 2026-12-19 trial778(本部「アセスメントシートは保存したらその時のデータが残る、計画書と同じ感じに」):
//   アセスメントシートを「保存した回」ごとに personalFile.assessments へ残す。
//   personalFile.assessment(1 つだけ)はいちばん新しい回の写し(ケアマネの画面・作成の流れの済み・前からの読み手がそのまま読む)。
//   前の作り(assessment 1 つだけ・assessments なし)は 1 件目の回として見せる(最初に保存したときに assessments へ移る)。
//   消すのは deleted の印(2 台の付き合わせで生き返らないように)。付き合わせは回(id)ごとに updatedAt の新しい方。
const ms = (v) => { if (v == null || v === '') return 0; if (typeof v === 'number') return v; const t = Date.parse(v); return isNaN(t) ? 0 : t; };
export const asmtLocalYmd = (v) => { const t = ms(v); if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const itemsOf = (a) => (a && a.items && typeof a.items === 'object') ? a.items : {};
export const asmtHasContent = (a) => !!(a && (String(a.text || '').trim() || (Array.isArray(a.files) && a.files.length) || Object.values(itemsOf(a)).some(x => x && (x.v || String(x.note || '').trim()))));
// 新しい実施日が先・同じ日は後から作った方が先
export const asmtSort = (a, b) => String((b && b.date) || '').localeCompare(String((a && a.date) || '')) || (ms(b && b.createdAt) - ms(a && a.createdAt));
// 保存した回の一覧(消した回は除く)
export function asmtRecords(pf) {
  const p = pf || {}; const a = p.assessment || null;
  const all = Array.isArray(p.assessments) ? p.assessments.filter(r => r && r.id != null) : [];
  let recs = all.filter(r => !r.deleted).map(r => ({ ...r }));
  if (a && asmtHasContent(a)) {
    if (!all.length) {
      recs = [{ id: a.id || 'asmt_legacy', date: a.date || asmtLocalYmd(a.updatedAt), items: itemsOf(a), text: a.text || '', files: Array.isArray(a.files) ? a.files : [], by: a.updatedBy || '', createdAt: a.updatedAt || '', updatedAt: a.updatedAt || '', basic: null, legacy: true }];
    } else if (a.id != null) {
      // ケアマネの画面で直したまとめ・足した添付は、写しの元の回へ重ねる(ほかの回の添付は入れない)
      const i = recs.findIndex(r => String(r.id) === String(a.id));
      if (i >= 0) {
        const r = recs[i];
        const other = new Set(); all.forEach(x => { if (String(x.id) !== String(r.id)) (x.files || []).forEach(f => f && other.add(String(f.id))); });
        const own = new Set((r.files || []).map(f => f && String(f.id)));
        const extra = (Array.isArray(a.files) ? a.files : []).filter(f => f && f.id != null && !own.has(String(f.id)) && !other.has(String(f.id)));
        const newer = ms(a.updatedAt) > ms(r.updatedAt);
        recs[i] = { ...r, ...(newer && a.text != null ? { text: String(a.text) } : {}), files: [...(r.files || []), ...extra] };
      }
    }
  }
  return recs.sort(asmtSort);
}
// いちばん新しい回の写し(personalFile.assessment)
export function asmtMirror(prev, all, iso) {
  const top = (all || []).filter(r => r && !r.deleted).sort(asmtSort)[0];
  if (!top) return { ...(prev || {}), id: null, text: '', files: [], items: {}, date: '', updatedAt: iso };
  return { ...(prev || {}), id: top.id, text: top.text || '', files: Array.isArray(top.files) ? top.files : [], items: top.items || {}, date: top.date || '', updatedAt: iso, updatedBy: top.by || '' };
}
const baseOf = (p) => (Array.isArray(p.assessments) && p.assessments.length) ? p.assessments.filter(r => r && r.id != null) : asmtRecords(p).map(r => { const { legacy, ...x } = r; return x; });
// 1 回分を保存(同じ id は置きかえ・無ければ足す) → personalFile に重ねる { assessments, assessment }
export function asmtSave(pf, rec, now = Date.now()) {
  const p = pf || {}; const iso = new Date(now).toISOString();
  const base = baseOf(p);
  const nr = { ...rec, updatedAt: iso, createdAt: rec.createdAt || iso }; delete nr.legacy;
  const i = base.findIndex(r => String(r.id) === String(nr.id));
  const all = i >= 0 ? base.map((r, j) => (j === i ? nr : r)) : [...base, nr];
  return { assessments: all, assessment: asmtMirror(p.assessment, all, iso) };
}
// 1 回分を消す(印だけ・中身は空に)
export function asmtRemove(pf, id, now = Date.now()) {
  const p = pf || {}; const iso = new Date(now).toISOString();
  const all = baseOf(p).map(r => (String(r.id) === String(id) ? { id: r.id, date: r.date || '', deleted: true, createdAt: r.createdAt || '', updatedAt: iso } : r));
  return { assessments: all, assessment: asmtMirror(p.assessment, all, iso) };
}
// 2 台の付き合わせ: 回(id)ごとに updatedAt の新しい方(同じならこの端末)
export function mergeAsmtRecs(la, ca) {
  const l = Array.isArray(la) ? la : null, c = Array.isArray(ca) ? ca : null;
  if (!l && !c) return la;
  const m = new Map();
  (c || []).forEach(r => { if (r && r.id != null) m.set(String(r.id), r); });
  (l || []).forEach(r => { if (!r || r.id == null) return; const k = String(r.id); const x = m.get(k); if (!x || ms(r.updatedAt) >= ms(x.updatedAt)) m.set(k, r); });
  return [...m.values()];
}
