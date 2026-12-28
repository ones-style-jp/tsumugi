import { describe, it, expect } from 'vitest';
import { monKiouText, monKiouDiff, monKiouAdded } from './monFace';

describe('trial842: モニタリングの AI に渡す 既往歴と、その月に足された病名', () => {
  it('monKiouText: 利用者の既往歴が先・空なら フェイスシートの控え・改行は「、」に', () => {
    expect(monKiouText({ kiou: '高血圧\n脊柱管狭窄症' })).toBe('高血圧、脊柱管狭窄症');
    expect(monKiouText({ kiou: '', personalFile: { faceSheet: { kiou: '糖尿病' } } })).toBe('糖尿病');
    expect(monKiouText({})).toBe(''); expect(monKiouText({ kiou: 'あ'.repeat(400) })).toHaveLength(300);
  });
  it('monKiouDiff: 後にだけある言葉', () => {
    expect(monKiouDiff('高血圧', '高血圧、脊柱管狭窄症')).toEqual(['脊柱管狭窄症']);
    expect(monKiouDiff('未設定', '高血圧・糖尿病')).toEqual(['高血圧', '糖尿病']);
    expect(monKiouDiff('高血圧、 糖尿病', '糖尿病\n高血圧')).toEqual([]);
    expect(monKiouDiff('高血圧、糖尿病', '高血圧')).toEqual([]);
  });
  const pt = { kiou: '高血圧、脊柱管狭窄症、白内障', changeLog: [
    { date: '2026-10-20', field: 'kiou', label: '既往歴', oldValue: '未設定', newValue: '高血圧' },
    { date: '2026-11-05', field: 'kiou', label: '既往歴', oldValue: '高血圧', newValue: '高血圧、脊柱管狭窄症' },
    { date: '2026-11-08', field: 'ryui', label: '留意点', oldValue: '', newValue: '見守り' },
    { date: '2026-11-25', field: 'kiou', label: '既往歴', oldValue: '高血圧、脊柱管狭窄症', newValue: '高血圧、脊柱管狭窄症、白内障、骨折' }, // 骨折は あとで消した
  ], docUpdates: [{ at: '2026-11-12T01:00:00.000Z', changes: [{ label: '既往歴・現病歴', before: '高血圧、脊柱管狭窄症', after: '高血圧、脊柱管狭窄症、白内障' }, { label: '服薬状況', before: '', after: '降圧薬' }] }] };
  it('monKiouAdded: その月に足された言葉だけ(留意点・ほかの月・消した言葉は出さない・同じ言葉は 1 回)', () => {
    expect(monKiouAdded(pt, 2026, 11)).toEqual([{ iso: '2026-11-05', day: 5, items: ['脊柱管狭窄症'] }, { iso: '2026-11-12', day: 12, items: ['白内障'] }]);
    expect(monKiouAdded(pt, 2026, 10)).toEqual([{ iso: '2026-10-20', day: 20, items: ['高血圧'] }]);
    expect(monKiouAdded(pt, 2026, 12)).toEqual([]);
  });
  it('monKiouAdded: 月の途中は その日まで', () => { expect(monKiouAdded(pt, 2026, 11, '2026-11-10')).toEqual([{ iso: '2026-11-05', day: 5, items: ['脊柱管狭窄症'] }]); });
  it('控えが無い方は 空', () => { expect(monKiouAdded({ kiou: '高血圧' }, 2026, 11)).toEqual([]); expect(monKiouAdded(null, 2026, 11)).toEqual([]); });
});
