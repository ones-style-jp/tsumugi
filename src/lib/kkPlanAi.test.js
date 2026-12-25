import { describe, it, expect } from 'vitest';
import { kpBuildRequest, kpParseResponse, kpRows, kpApply, KP_SCHEMA } from './kkPlanAi.js';
const sk = { recordDate: '令和8年12月1日', adl: { 歩行: '見守り', 食事: '自立' }, iadl: { 買い物: '一部介助' }, kadai: '転倒の不安から外出が減った' };
const ky = { recordDate: '令和8年12月1日', items: { 買い物: { shitemitai: true }, 散歩: { shiteiru: true } }, bikou: '' };
const cp = { honninIkou: '自分で買い物に行きたい', kazokuIkou: '転ばないでほしい', hoshin: '', dayRows: [{ needs: '歩行が不安定', longGoal: '近所まで歩ける', shortGoal: '杖で 100m 歩く' }] };
describe('kkPlanAi(チェックシートから 個別機能訓練の案)', () => {
  it('依頼は文字だけ(ファイルなし)・チェックシートとケアプランの中身が入る・使いみちは kkplan', () => {
    const b = kpBuildRequest({ sk, ky, cp, tk: { longGoal: '屋外を杖で歩ける' }, cur: { byomei: '変形性膝関節症' }, caps: { longKinou: { c: 33, l: 1 } }, careLevel: '要介護1' });
    expect(b.kind).toBe('careplan'); expect(b.use).toBe('kkplan');
    const c = b.messages[0].content; expect(c.length).toBe(1); expect(c[0].type).toBe('text');
    const t = c[0].text;
    expect(t).toMatch(/歩行=見守り/); expect(t).toMatch(/介助・見守りがいる項目: 歩行\(見守り\)、買い物\(一部介助\)/);
    expect(t).toMatch(/してみたい: 買い物/); expect(t).toMatch(/している: 散歩/);
    expect(t).toMatch(/ケアプラン（読み取り済み・合わせる相手）/); expect(t).toMatch(/長期目標: 近所まで歩ける/);
    expect(t).toMatch(/通所介護計画書（合わせる相手）/); expect(t).toMatch(/長期目標（機能） 33字/);
    expect(b.output_config.format.schema).toBe(KP_SCHEMA);
  });
  it('チェックシートが無いときは「まだありません」', () => {
    const t = kpBuildRequest({}).messages[0].content[0].text; expect(t).toMatch(/生活機能チェックシート】まだありません/); expect(t).toMatch(/興味・関心チェックシート】まだありません/);
  });
  it('返事を読む → 行 → 当てはめる', () => {
    const j = { longKinou: ['下肢筋力を保つ'], longKatsudo: ['杖で近所のスーパーまで歩ける'], longSanka: ['週 1 回 買い物に行ける'], shortKinou: [], shortKatsudo: ['杖で 200m 歩ける', '屋外を 10 分歩ける'], shortSanka: [],
      programs: [{ content: '立ち座りで下肢の力をつける', point: '膝の痛みに留意', freqWeek: '週２回', time: '10回×2', why: '買い物で歩くため' }], ryuiPoint: '膝の痛みが出たら中止する', jikangaiJisshi: '自宅で立ち座り 10 回', reason: 'x', unsure: [] };
    const p = kpParseResponse({ content: [{ type: 'text', text: JSON.stringify(j) }], usage: { input_tokens: 1200, output_tokens: 400 } });
    expect(p.ok).toBe(true); expect(p.result.programs[0].freqWeek).toBe('2');
    const cur = { longKinou: '前の目標', ryuiPoint: '血圧を確認する', programs: [{ content: '' }] };
    const rows = kpRows(p.result, cur);
    expect(rows.map((r) => r.key)).toEqual(['longKinou', 'longKatsudo', 'longSanka', 'shortKatsudo', 'programs', 'ryuiPoint', 'jikangaiJisshi']);
    expect(rows.find((r) => r.key === 'longKinou').pick).toBe(-1); // 入っている欄は チェックなし
    expect(rows.find((r) => r.key === 'programs').pick).toBe(0); // 訓練項目が空なら入れる
    const r2 = rows.map((r) => r.key === 'shortKatsudo' ? { ...r, pick: 1 } : r);
    const { rec, keys } = kpApply(cur, r2);
    expect(rec.longKinou).toBe('前の目標'); expect(rec.shortKatsudo).toBe('屋外を 10 分歩ける');
    expect(rec.ryuiPoint).toBe('血圧を確認する。膝の痛みが出たら中止する');
    expect(rec.programs).toEqual([{ content: '立ち座りで下肢の力をつける', point: '膝の痛みに留意', freqWeek: '2', time: '10回×2', person: '機能訓練指導員' }]);
    expect(keys).toEqual(['longKatsudo', 'longSanka', 'shortKatsudo', 'programs', 'ryuiPoint', 'jikangaiJisshi']);
  });
  it('切れた返事・断り', () => {
    expect(kpParseResponse({ stop_reason: 'max_tokens' }).ok).toBe(false); expect(kpParseResponse({ stop_reason: 'refusal' }).ok).toBe(false); expect(kpParseResponse(null).ok).toBe(false);
  });
});
