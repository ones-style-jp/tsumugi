import { describe, it, expect } from 'vitest';
import { msrItemId, msrParseId, msrRowsByPatient, msrMergeForView, msrInlineToRows, msrPresentIds, msrStripInline, msrAutoRows, msrNewerRetry } from './storeItems.js';

// 見本(架空)
const snap = (month, gen, n = 2) => ({ id: `monthly_${month}_x`, month, recordCount: n, records: Array.from({ length: n }, (_, i) => ({ id: `r${i}` })), generatedAt: gen });
const pats = () => [
  { id: 1, name: '見本 一', personalFile: { monthlyServiceRecords: [snap('2026-10', '2026-11-01T00:00:00Z'), snap('2026-11', '2026-12-01T00:00:00Z')] } },
  { id: 2, name: '見本 二', personalFile: { files: [] } },
];

describe('月ごとの控えを store_items へ(段 2)', () => {
  it('番号の作り方と読み方', () => {
    expect(msrItemId(12, '2026-11')).toBe('12_2026-11');
    expect(msrParseId('12_2026-11')).toEqual({ pid: '12', month: '2026-11' });
    expect(msrParseId('p_a_2026-11')).toEqual({ pid: 'p_a', month: '2026-11' });
    expect(msrParseId('bad')).toBeNull();
  });
  it('表示: 置き場の行が同じ月では正・消した印の月は出さない・置き場に無い月は店舗データの中', () => {
    const rows = msrRowsByPatient([
      { item_id: '1_2026-11', rev: 3, data: snap('2026-11', '2026-12-02T00:00:00Z', 5) },
      { item_id: '1_2026-09', rev: 2, deleted_at: '2026-12-01', data: snap('2026-09', 'x') },
      { item_id: '2_2026-11', rev: 1, data: snap('2026-11', 'y') },
    ]).get('1');
    const inline = [snap('2026-10', 'a'), snap('2026-11', 'b'), snap('2026-09', 'c')];
    const v = msrMergeForView(inline, rows);
    expect(v.map(x => x.month).sort()).toEqual(['2026-10', '2026-11']);
    expect(v.find(x => x.month === '2026-11').recordCount).toBe(5);
    expect(v.find(x => x.month === '2026-11')._msr.rev).toBe(3);
    expect(v.find(x => x.month === '2026-10')._msr).toBeUndefined();
  });
  it('店舗データの中の控えを行にする(新しく作る = base_rev 0)', () => {
    const r = msrInlineToRows(pats(), '端末A');
    expect(r.map(x => x.id)).toEqual(['1_2026-10', '1_2026-11']);
    expect(r.every(x => x.base_rev === 0 && x.kind === 'msr' && x.by === '端末A')).toBe(true);
  });
  it('置き場にあると分かった月: 書けた・すでにあった。名前/中身の誤り・読んだ版が無いは「無い」', () => {
    const ok = msrPresentIds([
      { kind: 'msr', id: '1_2026-10', ok: true, rev: 1 },
      { kind: 'msr', id: '1_2026-11', ok: false, rev: 4, data: {} },
      { kind: 'msr', id: '1_2026-09', ok: false, bad: 'too_big' },
      { kind: 'msr', id: '1_2026-08', ok: false, rev: 0, missing: true },
    ]);
    expect([...ok].sort()).toEqual(['1_2026-10', '1_2026-11']);
  });
  it('店舗データから外すのは置き場にある月だけ・変わらない利用者は同じもの', () => {
    const P = pats(); const next = msrStripInline(P, new Set(['1_2026-10']));
    expect(next[0].personalFile.monthlyServiceRecords.map(s => s.month)).toEqual(['2026-11']);
    expect(next[1]).toBe(P[1]);
    expect(msrStripInline(P, new Set())).toBe(P);
  });
  it('月初めの自動: 置き場にも店舗データにも無い方で、その月の記録がある方だけ(消した月も作らない)', () => {
    const P = [...pats(), { id: 3, name: '見本 三' }, { id: 4, name: '見本 四' }];
    const recs = { 1: [1], 2: [1, 2], 3: [], 4: [1] };
    const rows = msrAutoRows(P, '2026-11', p => recs[p.id] || [], new Set(['4_2026-11']), '2026-12-01T09:00:00Z', '端末A');
    expect(rows.map(r => r.id)).toEqual(['2_2026-11']);
    expect(rows[0].data).toMatchObject({ month: '2026-11', recordCount: 2, autoCreated: true });
  });
  it('すでにある月: 店舗データの方が新しく作ったものなら版を合わせて書き直す・消した月は戻さない', () => {
    const rows = msrInlineToRows(pats(), '');
    const res = [{ kind: 'msr', id: '1_2026-10', ok: false, rev: 2, data: { generatedAt: '2026-10-31T00:00:00Z' } }, { kind: 'msr', id: '1_2026-11', ok: false, rev: 5, deleted: true, data: { generatedAt: '2026-01-01' } }];
    const re = msrNewerRetry(rows, res);
    expect(re.map(r => [r.id, r.base_rev])).toEqual([['1_2026-10', 2]]);
  });
});
