import { describe, it, expect } from 'vitest';
import { monKiouText, monKiouDiff, monKiouAdded, monKiouEnsure } from './monFace';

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

describe('trial844: その月に足された病名が 文に出ていないときの守り(monKiouEnsure)', () => {
  it('どの欄にも出ていなければ ④ の先頭に足す', () => {
    expect(monKiouEnsure(['あ', 'い', '', '体調は良いとのことでした。', 'う'], ['脊柱管狭窄症'], '体調は良いとのことでした。', 200)).toEqual({ text: '当月、既往歴に脊柱管狭窄症が加わりました。体調は良いとのことでした。', added: true, miss: ['脊柱管狭窄症'] });
  });
  it('どこかの欄に出ていれば 触らない(⑤ に書かれていても)', () => {
    expect(monKiouEnsure(['あ', 'い', '', 'え', '脊柱管狭窄症をふまえ、負荷を確かめます。'], ['脊柱管狭窄症'], 'え', 200)).toEqual({ text: 'え', added: false, miss: [] });
    expect(monKiouEnsure(['あ'], [], 'え', 200).added).toBe(false);
  });
  it('入りきらないときは 文を変えず、抜けている病名を返す(要確認へ)', () => {
    const long = 'あ'.repeat(190) + '。'; const r = monKiouEnsure([long], ['脊柱管狭窄症'], long, 200);
    expect(r.added).toBe(false); expect(r.text).toBe(long); expect(r.miss).toEqual(['脊柱管狭窄症']);
  });
});
