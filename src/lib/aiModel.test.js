// ★ 2026-12-15 trial759: Sonnet / Haiku は同じ系統のいちばん新しいものに自動で替える(api/_aiModel.js)
import { describe, it, expect, beforeEach } from 'vitest';
import { aiFamilyOf, aiPickLatest, aiModelList, aiThinks, aiEffortLow, _aiModelReset } from '../../api/_aiModel.js';
const L = [
  { id: 'claude-haiku-4-5-20251001', created_at: '2025-10-01T00:00:00Z' },
  { id: 'claude-haiku-5-5', created_at: '2026-09-01T00:00:00Z', capabilities: { thinking: { supported: true }, effort: { low: { supported: true } } } },
  { id: 'claude-sonnet-5', created_at: '2026-05-01T00:00:00Z' },
  { id: 'claude-sonnet-5-5', created_at: '2026-10-01T00:00:00Z' },
  { id: 'claude-sonnet-6-preview', created_at: '2026-12-01T00:00:00Z' },
  { id: 'claude-opus-5-5', created_at: '2026-11-01T00:00:00Z' },
  { id: 'claude-fable-5-2', created_at: '2026-11-20T00:00:00Z' },
];
describe('aiPickLatest', () => {
  it('系統の見分け', () => { expect(aiFamilyOf('claude-haiku-4-5-20251001')).toBe('haiku'); expect(aiFamilyOf('claude-sonnet-5-5')).toBe('sonnet'); expect(aiFamilyOf('claude-opus-5-5')).toBe(''); });
  it('Haiku 4.5 → いちばん新しい Haiku', () => { expect(aiPickLatest(L, 'claude-haiku-4-5-20251001').id).toBe('claude-haiku-5-5'); });
  it('preview は使わない・Opus / Fable には替えない', () => { expect(aiPickLatest(L, 'claude-sonnet-5').id).toBe('claude-sonnet-5-5'); expect(aiPickLatest(L, 'claude-opus-5-5').id).toBe('claude-opus-5-5'); });
  it('今のものより古いものには替えない', () => { const l2 = [{ id: 'claude-sonnet-5-5', created_at: '2026-10-01T00:00:00Z' }, { id: 'claude-sonnet-5', created_at: '2026-05-01T00:00:00Z' }]; expect(aiPickLatest(l2, 'claude-sonnet-5-5').id).toBe('claude-sonnet-5-5'); });
  it('新しい版が出たら替わる', () => { const l3 = [...L, { id: 'claude-sonnet-6', created_at: '2027-02-01T00:00:00Z' }]; expect(aiPickLatest(l3, 'claude-sonnet-5-5').id).toBe('claude-sonnet-6'); });
  it('一覧が空なら今のまま', () => { expect(aiPickLatest([], 'claude-sonnet-5-5').id).toBe('claude-sonnet-5-5'); expect(aiPickLatest(null, 'claude-haiku-4-5-20251001').id).toBe('claude-haiku-4-5-20251001'); });
  it('考える段・effort low の見分け', () => { const p = aiPickLatest(L, 'claude-haiku-4-5-20251001'); expect(aiThinks(p.info)).toBe(true); expect(aiEffortLow(p.info)).toBe(true); expect(aiThinks(null)).toBe(false); });
});
describe('aiModelList', () => {
  beforeEach(() => _aiModelReset());
  it('ページを送って全部取る・6 時間ためる', async () => {
    let n = 0; const f = async (url) => { n++; const second = /after_id=/.test(url); return { ok: true, json: async () => second ? { data: L.slice(3), has_more: false } : { data: L.slice(0, 3), has_more: true, last_id: L[2].id } }; };
    const a = await aiModelList('k', f); expect(a.length).toBe(L.length); expect(n).toBe(2);
    await aiModelList('k', f); expect(n).toBe(2);
  });
  it('取れないときは空(今のモデルのまま使う)', async () => { const a = await aiModelList('k', async () => ({ ok: false, json: async () => ({}) })); expect(a).toEqual([]); });
});
