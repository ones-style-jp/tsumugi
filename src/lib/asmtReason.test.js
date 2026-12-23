import { describe, it, expect } from 'vitest';
import { asmtReasonOfMeet, asmtReasonCands, ASMT_REASON_OPTS } from './asmtReason.js';
describe('asmtReasonOfMeet(担当者会議の開催理由 → アセスメントの理由)', () => {
  it('種類ごとの行き先', () => {
    expect(asmtReasonOfMeet('初回（契約・通所開始前）')).toBe('新規');
    expect(asmtReasonOfMeet('介護認定の更新')).toBe('更新（定期）');
    expect(asmtReasonOfMeet('区分変更（介護度の変更）')).toBe('区分変更');
    expect(asmtReasonOfMeet('短期目標の更新')).toBe('更新（定期）'); expect(asmtReasonOfMeet('長期目標の更新')).toBe('更新（定期）'); expect(asmtReasonOfMeet('定期的な見直し')).toBe('更新（定期）');
    expect(asmtReasonOfMeet('退院・退所に伴う調整')).toBe('退院・退所');
    expect(asmtReasonOfMeet('心身の状態の変化')).toBe('状態の変化');
    expect(asmtReasonOfMeet('ご家族の状況の変化')).toBe('その他'); // ご本人の状態ではない
    ['ケアプランの変更（サービス内容・回数）', '新しいサービスの導入', '福祉用具の導入・変更', '住宅改修', 'ケアマネジャーの変更', '事業所の変更', 'ご本人・ご家族の希望', 'その他', '自由に書いた理由'].forEach(t => expect(asmtReasonOfMeet(t)).toBe('その他'));
    expect(asmtReasonOfMeet('')).toBe('');
    ['新規', '更新（定期）', '区分変更', '状態の変化', '退院・退所', 'その他'].forEach(v => expect(ASMT_REASON_OPTS).toContain(v));
  });
});
describe('asmtReasonCands(候補)', () => {
  const L = [
    { kind: 'record', date: '2026-12-20', reasonType: '区分変更（介護度の変更）', text: '区分変更（介護度の変更）（要介護1→要介護2） 歩行が不安定になった' },
    { kind: 'event', date: '2026-12-20', reasonType: '区分変更（介護度の変更）', text: '区分変更（介護度の変更）' }, // 同じ日 = 記録だけ
    { kind: 'event', date: '2027-01-15', reasonType: '短期目標の更新', text: '短期目標の更新' },
    { kind: 'record', date: '2026-03-01', reasonType: '初回（契約・通所開始前）', text: '初回（契約・通所開始前）' }, // 180 日より前
    { kind: 'record', date: '2026-11-01', reasonType: '', text: '' }, // 開催理由が空
  ];
  it('実施日に近い順・同じ日は記録・古いものと空のものは出さない', () => {
    const c = asmtReasonCands(L, '2026-12-24');
    expect(c.map(x => [x.kind, x.date, x.v])).toEqual([['record', '2026-12-20', '区分変更'], ['event', '2027-01-15', '更新（定期）']]);
    expect(c[0].note).toBe('12/20 担当者会議: 区分変更（介護度の変更）（要介護1→要介護2） 歩行が不安定になった');
    expect(c[1].note).toBe('1/15 担当者会議（予定）: 短期目標の更新');
  });
  it('備考は 100 字まで・実施日が読めないときは なし・3 つまで', () => {
    const long = asmtReasonCands([{ kind: 'record', date: '2026-12-01', reasonType: 'その他', text: 'あ'.repeat(200) }], '2026-12-24');
    expect(long[0].note.length).toBe(100); expect(long[0].v).toBe('その他');
    expect(asmtReasonCands(L, '')).toEqual([]);
    const many = Array.from({ length: 6 }, (_, i) => ({ kind: 'record', date: `2026-12-0${i + 1}`, reasonType: '定期的な見直し', text: '定期的な見直し' }));
    expect(asmtReasonCands(many, '2026-12-24').map(x => x.date)).toEqual(['2026-12-06', '2026-12-05', '2026-12-04']);
  });
});
