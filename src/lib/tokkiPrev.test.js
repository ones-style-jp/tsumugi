import { describe, it, expect } from 'vitest';
import { tokkiPrevMap, tokkiGoalMap, tokkiHint, tokkiGapWeeks, tokkiRecIso } from './tokkiPrev.js';

const rec = (pid, date, status, tokki, year = 2026) => ({ id: `${pid}_${date}`, patientId: pid, date, year, status, tokki });
describe('tokkiPrevMap', () => {
  const recs = [rec(1, '12月1日', '出席', '歩行は安定'), rec(1, '12月8日', '出席', ''), rec(1, '12月15日', '欠席', '体調不良（発熱）'), rec(1, '12月22日', '出席', '右膝の痛みあり'),
    rec(1, '12月29日', '出席', '今日の特記'), rec(2, '12月3日', '出席', ''), rec(2, '12月10日', '振替', '12月12日へ振替（通院）'), rec(3, '12月5日', '臨時', '初回 見学のあと利用')];
  const m = tokkiPrevMap(recs, '2026-12-29', '2026-12-29');
  it('その日より前の 来た日の いちばん新しい特記', () => { expect(m['1']).toEqual({ iso: '2026-12-22', text: '右膝の痛みあり', firstIso: '2026-12-01' }); });
  it('欠席の理由・その日の特記は 入らない', () => { expect(m['1'].text).not.toMatch(/体調不良|今日の特記/); });
  it('特記が 1 回も無い方は はじめて来た日だけ', () => { expect(m['2']).toEqual({ iso: '', text: '', firstIso: '2026-12-03' }); });
  it('臨時の日の特記も 前回に', () => { expect(m['3'].text).toBe('初回 見学のあと利用'); });
  it('年をまたいでも 日付の順', () => { const r2 = [rec(9, '12月28日', '出席', '去年の特記', 2026), rec(9, '1月4日', '出席', '', 2027)]; expect(tokkiPrevMap(r2, '2027-01-11', '2027-01-11')['9'].iso).toBe('2026-12-28'); });
  it('日付が読めない記録は とばす', () => { expect(tokkiRecIso({ date: '', year: 2026 }, '2026-12-29')).toBe(''); expect(tokkiPrevMap([{ patientId: 1, status: '出席', tokki: 'x' }], '2026-12-29', '2026-12-29')).toEqual({}); });
});
describe('tokkiGoalMap', () => {
  const d = { tsushoKeikakuRecords: [{ id: 'a', patientId: 1, createdDate: '2026年6月1日', shortGoal: '前の目標' }, { id: 'b', patientId: 1, createdDate: '2026年12月1日', shortGoal: '一人で買い物に行く' }, { id: 'c', patientId: 1, createdDate: '2026年12月20日', shortGoal: '下書きの目標', draft: true }],
    kinouKeikakuRecords: [{ id: 'k', patientId: 1, createdDate: '2026年12月5日', shortKinou: '機能の目標' }, { id: 'k2', patientId: 2, createdDate: '2026年12月5日', shortKinou: '', shortKatsudo: '階段を上がる' }],
    undoukiRecords: [{ id: 'u', patientId: 3, createdDate: '2026年11月1日', longGoal: '転ばずに歩く' }] };
  const g = tokkiGoalMap(d);
  it('いちばん新しい 一時保存でない計画書の短期目標・通所介護計画書が先', () => { expect(g['1']).toBe('一人で買い物に行く'); });
  it('個別機能訓練は 入っている欄から・運動器は 長期目標でも', () => { expect(g['2']).toBe('階段を上がる'); expect(g['3']).toBe('転ばずに歩く'); });
  it('計画書が無ければ 入らない', () => { expect(tokkiGoalMap({})).toEqual({}); expect(g['4']).toBeUndefined(); });
});
describe('tokkiHint / tokkiGapWeeks', () => {
  it('前回が先・目標が後', () => { expect(tokkiHint({ goal: '一人で買い物に行く', prev: { iso: '2026-12-22', text: '右膝の痛みあり' } })).toBe('前回（12/22）: 右膝の痛みあり\n目標: 一人で買い物に行く'); });
  it('どちらも無ければ 空', () => { expect(tokkiHint({})).toBe(''); expect(tokkiHint({ prev: { iso: '', text: '', firstIso: '2026-12-01' } })).toBe(''); });
  it('長い文は 切る', () => { expect([...tokkiHint({ prev: { iso: '2026-12-22', text: 'あ'.repeat(200) } })].length).toBeLessThan(100); });
  it('14 日に満たなければ 0・過ぎたら 週の数', () => { expect(tokkiGapWeeks({ iso: '2026-12-22', firstIso: '2026-12-01' }, '2026-12-29')).toBe(0); expect(tokkiGapWeeks({ iso: '2026-12-08', firstIso: '2026-12-01' }, '2026-12-29')).toBe(3); expect(tokkiGapWeeks({ iso: '2026-12-15', firstIso: '' }, '2026-12-29')).toBe(2); });
  it('特記が 1 回も無い方は はじめて来た日から数える・来たばかりの方には 出さない', () => { expect(tokkiGapWeeks({ iso: '', text: '', firstIso: '2026-11-01' }, '2026-12-29')).toBe(8); expect(tokkiGapWeeks({ iso: '', text: '', firstIso: '2026-12-22' }, '2026-12-29')).toBe(0); expect(tokkiGapWeeks(undefined, '2026-12-29')).toBe(0); });
});
