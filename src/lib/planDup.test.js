import { describe, it, expect } from 'vitest';
import { planDupGroups, planDupMerge, planDupKey } from './planDup.js';
const toIso = (d) => ({ '令和8年7月1日': '2026-07-01', '2026-07-01': '2026-07-01', '令和8年12月1日': '2026-12-01' }[d] || '');
describe('planDup(同じ作成日の計画書)', () => {
  it('和暦と西暦の同じ日も 1 組', () => {
    const rs = [{ id: 'a', createdDate: '令和8年7月1日', _savedAt: 10 }, { id: 'b', createdDate: '2026-07-01', _savedAt: 20 }, { id: 'c', createdDate: '令和8年12月1日' }, { id: 'd', createdDate: '' }];
    const g = planDupGroups(rs, toIso);
    expect(g.length).toBe(1); expect(g[0].key).toBe('2026-07-01'); expect(g[0].recs.map((r) => r.id)).toEqual(['b', 'a']);
    expect(planDupKey({ createdDate: 'よくわからない' }, toIso)).toBe('よくわからない');
  });
  it('空いている欄だけ写す・訓練項目は中身のある方', () => {
    const keep = { id: 'a', longKinou: '残す方の目標', kazokuKibou: '', programs: [{ content: '' }], aiDraft: null };
    const other = { id: 'b', longKinou: '消す方の目標', kazokuKibou: '家族の希望', programs: [{ content: '歩行訓練' }], aiDraft: { at: 1 }, _savedAt: 5 };
    const { rec, filled, removeIds } = planDupMerge(keep, [keep, other]);
    expect(rec.longKinou).toBe('残す方の目標'); expect(rec.kazokuKibou).toBe('家族の希望'); expect(rec.programs[0].content).toBe('歩行訓練');
    expect(rec.aiDraft).toBe(null); expect(filled).toEqual(['kazokuKibou', 'programs']); expect(removeIds).toEqual(['b']); expect(rec._mergedFrom).toEqual(['b']);
  });
  it('署名のある方を残すときは 中身を変えない', () => {
    const { rec, filled, removeIds } = planDupMerge({ id: 'a', kazokuKibou: '' }, [{ id: 'b', kazokuKibou: 'x' }], { signed: true });
    expect(rec.kazokuKibou).toBe(''); expect(filled).toEqual([]); expect(removeIds).toEqual(['b']);
  });
});
