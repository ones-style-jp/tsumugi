// ★ trial759(12/15 本部「Sonnet や Haiku に新しい版が出たら、自動でそちらに切り替わるように」)
//   Anthropic のモデルの一覧(GET /v1/models)から、同じ系統(sonnet / haiku)でいちばん新しいものを選ぶ。
//   ・Opus / Fable には替えない(費用が上がるため)。preview・beta は使わない
//   ・今のものより古いものには替えない。一覧が取れないときは今のまま
//   ・一覧は 6 時間ためておく(呼ぶたびに取りに行かない)
export const aiFamilyOf = (id) => { const m = /^claude-(sonnet|haiku)-/.exec(String(id || '')); return m ? m[1] : ''; };
export function aiPickLatest(list, model) {
  const fam = aiFamilyOf(model); const arr = Array.isArray(list) ? list.filter(m => m && m.id) : [];
  const cur = arr.find(m => m.id === model) || null;
  if (!fam) return { id: model, info: cur };
  const cands = arr.filter(m => aiFamilyOf(m.id) === fam && !/preview|beta|experimental/i.test(m.id));
  if (!cands.length) return { id: model, info: cur };
  cands.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const best = cands[0];
  if (cur && String(best.created_at || '') <= String(cur.created_at || '')) return { id: model, info: cur };
  return { id: best.id, info: best };
}
// 考える段(thinking)を持つモデルか(返事の上限に余裕を持たせるため)
export const aiThinks = (info) => !!(info && info.capabilities && info.capabilities.thinking && info.capabilities.thinking.supported);
export const aiEffortLow = (info) => !!(info && info.capabilities && info.capabilities.effort && info.capabilities.effort.low && info.capabilities.effort.low.supported);
const TTL = 6 * 3600 * 1000;
let _cache = { at: 0, list: null };
export async function aiModelList(key, fetchFn = fetch) {
  if (_cache.list && Date.now() - _cache.at < TTL) return _cache.list;
  try {
    const out = []; let after = '';
    for (let i = 0; i < 5; i++) {
      const r = await fetchFn(`https://api.anthropic.com/v1/models?limit=100${after ? `&after_id=${encodeURIComponent(after)}` : ''}`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
      if (!r.ok) break; const j = await r.json().catch(() => ({}));
      (j.data || []).forEach(m => out.push(m));
      if (!j.has_more || !j.last_id) break; after = j.last_id;
    }
    if (out.length) _cache = { at: Date.now(), list: out };
  } catch { /* 取れなければ今のまま */ }
  return _cache.list || [];
}
export const _aiModelReset = () => { _cache = { at: 0, list: null }; };
