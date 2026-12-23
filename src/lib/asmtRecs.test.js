import { describe, it, expect } from 'vitest';
import { asmtRecords, asmtSave, asmtRemove, mergeAsmtRecs, asmtMirror } from './asmtRecs.js';

const T1 = Date.parse('2026-12-01T01:00:00Z'), T2 = Date.parse('2026-12-10T01:00:00Z'), T3 = Date.parse('2026-12-19T01:00:00Z');
describe('アセスメントの保存した回', () => {
  it('前の作り(assessment 1 つだけ)は 1 件目として出す・空なら 0 件', () => {
    expect(asmtRecords({})).toEqual([]);
    expect(asmtRecords({ assessment: { text: '', files: [] } })).toEqual([]);
    const r = asmtRecords({ assessment: { text: '見本のまとめ', date: '2026-11-20', updatedAt: new Date(T1).toISOString(), updatedBy: '職員A' } });
    expect(r.length).toBe(1); expect(r[0].id).toBe('asmt_legacy'); expect(r[0].date).toBe('2026-11-20'); expect(r[0].legacy).toBe(true);
  });
  it('前の作りに新しい回を足すと 2 件・写しは新しい日付の回', () => {
    const pf = { assessment: { text: '前のまとめ', date: '2026-11-20', updatedAt: new Date(T1).toISOString() } };
    const out = asmtSave(pf, { id: 'a2', date: '2026-12-19', items: { adl: { v: '見守り', note: '' } }, text: '新しいまとめ', files: [] }, T3);
    expect(out.assessments.map(r => r.id)).toEqual(['asmt_legacy', 'a2']);
    expect(out.assessments[0].legacy).toBeUndefined();
    expect(out.assessment.id).toBe('a2'); expect(out.assessment.text).toBe('新しいまとめ');
    const recs = asmtRecords({ ...pf, ...out });
    expect(recs.map(r => r.id)).toEqual(['a2', 'asmt_legacy']);
    expect(recs[1].text).toBe('前のまとめ');
  });
  it('同じ回を直すと置きかえ(増えない)・前の日付の回を直しても写しは新しい日付の回のまま', () => {
    let pf = {}; pf = { ...pf, ...asmtSave(pf, { id: 'a1', date: '2026-12-01', text: '1回目' }, T1) };
    pf = { ...pf, ...asmtSave(pf, { id: 'a2', date: '2026-12-10', text: '2回目' }, T2) };
    pf = { ...pf, ...asmtSave(pf, { id: 'a1', date: '2026-12-01', text: '1回目を直した' }, T3) };
    expect(pf.assessments.length).toBe(2);
    expect(pf.assessment.id).toBe('a2'); expect(pf.assessment.text).toBe('2回目');
    expect(asmtRecords(pf).find(r => r.id === 'a1').text).toBe('1回目を直した');
  });
  it('ケアマネの画面で写しのまとめを直す・添付を足すと、その回に重なる(ほかの回の添付は入らない)', () => {
    let pf = {}; pf = { ...pf, ...asmtSave(pf, { id: 'a1', date: '2026-12-01', text: '1', files: [{ id: 'f1' }] }, T1) };
    pf = { ...pf, ...asmtSave(pf, { id: 'a2', date: '2026-12-10', text: '2', files: [] }, T2) };
    // 付き合わせで前の回の添付(f1)が写しに混じった + ケアマネが f9 を足してまとめを直した
    pf = { ...pf, assessment: { ...pf.assessment, text: 'ケアマネが直した', files: [{ id: 'f1' }, { id: 'f9' }], updatedAt: new Date(T3).toISOString() } };
    const a2 = asmtRecords(pf).find(r => r.id === 'a2');
    expect(a2.text).toBe('ケアマネが直した'); expect(a2.files.map(f => f.id)).toEqual(['f9']);
    expect(asmtRecords(pf).find(r => r.id === 'a1').files.map(f => f.id)).toEqual(['f1']);
  });
  it('消すと一覧から外れ、写しは残った中でいちばん新しい回・全部消すと写しは空', () => {
    let pf = {}; pf = { ...pf, ...asmtSave(pf, { id: 'a1', date: '2026-12-01', text: '1' }, T1) };
    pf = { ...pf, ...asmtSave(pf, { id: 'a2', date: '2026-12-10', text: '2' }, T2) };
    pf = { ...pf, ...asmtRemove(pf, 'a2', T3) };
    expect(asmtRecords(pf).map(r => r.id)).toEqual(['a1']); expect(pf.assessment.id).toBe('a1');
    pf = { ...pf, ...asmtRemove(pf, 'a1', T3 + 1) };
    expect(asmtRecords(pf)).toEqual([]); expect(pf.assessment.text).toBe(''); expect(pf.assessment.id).toBe(null);
    expect(pf.assessments.every(r => r.deleted)).toBe(true);
  });
  it('2 台の付き合わせは回ごと(両方で足した回はどちらも残る・同じ回は新しい方・消した印は生き返らない)', () => {
    const iso = (t) => new Date(t).toISOString();
    const l = [{ id: 'a1', text: '端末で直した', updatedAt: iso(T3) }, { id: 'a2', text: '端末で足した', updatedAt: iso(T2) }];
    const c = [{ id: 'a1', text: '前', updatedAt: iso(T1) }, { id: 'a3', text: '別の端末で足した', updatedAt: iso(T2) }, { id: 'a4', deleted: true, updatedAt: iso(T3) }];
    const m = mergeAsmtRecs(l, c);
    expect(m.map(r => r.id).sort()).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(m.find(r => r.id === 'a1').text).toBe('端末で直した');
    expect(m.find(r => r.id === 'a4').deleted).toBe(true);
    expect(mergeAsmtRecs(undefined, undefined)).toBe(undefined);
    expect(mergeAsmtRecs(undefined, c).length).toBe(3);
  });
  it('写しは前の項目(ケアマネ側の印など)を残す', () => {
    const m = asmtMirror({ extra: 1 }, [{ id: 'x', date: '2026-12-01', text: 't' }], 'now');
    expect(m.extra).toBe(1); expect(m.id).toBe('x'); expect(m.updatedAt).toBe('now');
  });
});
