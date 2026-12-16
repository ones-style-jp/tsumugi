import { describe, it, expect } from 'vitest';
import { pfSort, pfMove, pfHasManual, pfMonthRuns } from './pfOrder.js';

const f = (id, d, extra = {}) => ({ id, fileDate: d, uploadedAt: `${d}T09:00:00.000Z`, ...extra });

describe('個人ファイルの並び', () => {
  it('並べていなければ今までどおり日付の新しい順', () => {
    expect(pfSort([f('a', '2026-10-01'), f('b', '2026-12-01'), f('c', '2026-11-01')]).map(x => x.id)).toEqual(['b', 'c', 'a']);
  });
  it('同じ日付は後に入れた方が上', () => {
    expect(pfSort([f('a', '2026-12-01', { uploadedAt: '2026-12-01T09:00:00Z' }), f('b', '2026-12-01', { uploadedAt: '2026-12-01T10:00:00Z' })]).map(x => x.id)).toEqual(['b', 'a']);
  });
  it('上へ・下へで入れ所の全部に番号を振り直す', () => {
    const s = pfSort([f('a', '2026-12-03'), f('b', '2026-12-02'), f('c', '2026-12-01')]);
    expect(pfMove(s, 'a', +1)).toEqual({ b: 1, a: 2, c: 3 });
    expect(pfMove(s, 'c', -1)).toEqual({ a: 1, c: 2, b: 3 });
    expect(pfMove(s, 'a', -1)).toBeNull();
    expect(pfMove(s, 'c', +1)).toBeNull();
    expect(pfMove(s, 'x', +1)).toBeNull();
  });
  it('手で並べた順が日付より優先・あとから足した(番号なし)は上', () => {
    const s = pfSort([f('a', '2026-12-03', { pfOrd: 2 }), f('b', '2026-10-01', { pfOrd: 1 }), f('n', '2026-09-01')]);
    expect(s.map(x => x.id)).toEqual(['n', 'b', 'a']);
    expect(pfHasManual(s)).toBe(true);
    expect(pfHasManual([f('a', '2026-12-01')])).toBe(false);
  });
  it('月の見出しは続いている同じ月で 1 つ・日付なしは不明', () => {
    const runs = pfMonthRuns([f('a', '2026-12-03'), f('b', '2026-12-01'), f('c', '2026-11-01'), f('d', '2026-12-05'), { id: 'e' }]);
    expect(runs.map(r => [r.ym, r.files.map(x => x.id).join('')])).toEqual([['2026-12', 'ab'], ['2026-11', 'c'], ['2026-12', 'd'], ['不明', 'e']]);
  });
});
