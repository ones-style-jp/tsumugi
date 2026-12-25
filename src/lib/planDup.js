// ★ trial827(12/25 本部「人によって、つむぎの個別機能訓練計画書で 同じ日のが 2 つあったりする(7 月 1 日とか)。1 つにした方がいい」):
//   同じ利用者・同じ作成日の計画書を見つけて 1 つにまとめる。残す 1 件はその場で選ぶ。
//   残す方の空いている欄だけ、ほかの分(新しく保存した順)から写す。残す方に署名があるときは中身を変えない(署名は中身が変わると外れるため)
const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
export const PD_SKIP = new Set(['id', 'patientId', 'createdAt', 'createdDate', 'draft', '_savedAt', '_fieldTs', 'aiDraft', 'imported', '_mergedFrom']);
const _empty = (k, v) => {
  if (v == null) return true;
  if (Array.isArray(v)) return k === 'programs' ? !v.some((p) => p && str(p.content)) : v.length === 0;
  if (typeof v === 'object') return Object.keys(v).length === 0;
  return str(v) === '';
};
// 作成日の見分け(和暦・西暦どちらでも)。toIso = 日付を YYYY-MM-DD にする関数(App の dateIsoAny)
export const planDupKey = (rec, toIso) => { const d = str(rec && rec.createdDate); if (!d) return ''; const iso = toIso ? str(toIso(d)) : ''; return iso || d; };
// 同じ作成日が 2 件以上の組(新しい日付の順)。組の中は 新しく保存した順
export function planDupGroups(records, toIso) {
  const m = new Map();
  arr(records).forEach((r) => { if (!r) return; const k = planDupKey(r, toIso); if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.entries()].filter(([, rs]) => rs.length >= 2)
    .map(([key, recs]) => ({ key, recs: [...recs].sort((a, b) => (Number(b._savedAt) || Number(b.createdAt) || 0) - (Number(a._savedAt) || Number(a.createdAt) || 0)) }))
    .sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
}
// まとめる: keep に others の空いている欄を写す(signed = 残す方に署名がある → 写さない)。返り値 { rec, filled: [欄], removeIds: [消す id] }
export function planDupMerge(keep, others, o = {}) {
  const rec = { ...(keep || {}) }; const filled = [];
  const os = arr(others).filter((x) => x && x.id !== rec.id).sort((a, b) => (Number(b._savedAt) || Number(b.createdAt) || 0) - (Number(a._savedAt) || Number(a.createdAt) || 0));
  if (!o.signed) os.forEach((x) => { Object.keys(x).forEach((k) => { if (PD_SKIP.has(k)) return; if (_empty(k, rec[k]) && !_empty(k, x[k])) { rec[k] = x[k]; if (!filled.includes(k)) filled.push(k); } }); });
  rec._mergedFrom = [...arr(rec._mergedFrom), ...os.map((x) => String(x.id))];
  return { rec, filled, removeIds: os.map((x) => x.id) };
}
