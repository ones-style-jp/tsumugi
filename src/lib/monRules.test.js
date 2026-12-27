import { describe, it, expect } from 'vitest';
import { monHqRules, monCheckList, monAiParse, MON_BP_STD } from './monRules';

describe('monHqRules(本部の 18 項目のルール)', () => {
  const t = monHqRules({ hasGoal: true });
  it('18 項目が番号どおりに入っている', () => { for (let i = 1; i <= 18; i++) expect(t).toContain(`\n${i}. `); expect(t).not.toContain('\n19. '); });
  it('本部の文が そのまま入っている(抜き取り)', () => {
    ['渡された記録にある事実だけを書く。推測や創作はしない。', '実施日より後の日付は「予定」とし、利用・欠席・体調を書かない。', '未到来の予定は欠席や未利用に含めない。',
      '利用終了の方には「継続」「再開」「次回」と書かない。', '参加しただけで「達成」としない。', 'なければ「意向の記録なし」と書き、体調から満足度を推測しない。',
      '理由が不明なら「理由の記録なし」とする。', '主治医・ケアマネジャー・家族への共有の要否を書く。', '各項目80〜120字。', '「見守っていきます」「活動意欲を大切に」などの決まり文句を繰り返さず'].forEach(s => expect(t).toContain(s));
  });
  it('血圧の基準に数字が入っている(空欄のまま渡さない)', () => { expect(t).toContain('上155以上/下90以上、上100未満'); expect(t).not.toContain('__'); expect(MON_BP_STD).toEqual({ hiSys: 155, hiDia: 90, lowSys: 100 }); });
  it('基準は替えられる', () => { expect(monHqRules({ bp: { hiSys: 150, lowSys: 90 } })).toContain('上150以上/下90以上、上90未満'); });
  it('要確認は 本文ではなく check に', () => { expect(t).toContain('JSON の "check"'); });
  it('目標が材料に無いときは「計画」「目標」を使わない言い方に', () => { const n = monHqRules({ hasGoal: false }); expect(n).toContain('「計画」「目標」という言葉は使わず'); expect(n).toContain('目標が無いことを理由に「評価困難」としない'); expect(t).toContain('目標に対する変化の評価が困難でした'); });
});

describe('monCheckList(AI の「要確認」を画面に出せる形に)', () => {
  it('文字だけ・頭の「要確認：」を外す・同じ文は 1 つ', () => {
    expect(monCheckList(['要確認：12月8日の血圧が高めの理由', '・12月8日の血圧が高めの理由', ' 運動を中止した理由 ', 3, null, ''])).toEqual(['12月8日の血圧が高めの理由', '運動を中止した理由']);
  });
  it('「なし」は出さない・5 件まで・120 字まで', () => {
    expect(monCheckList(['なし'])).toEqual([]); expect(monCheckList(['特になし。'])).toEqual([]);
    expect(monCheckList(['a', 'b', 'c', 'd', 'e', 'f'])).toHaveLength(5); expect(monCheckList(['あ'.repeat(300)])[0]).toHaveLength(120);
  });
  it('文字で返ってきても・無くても落ちない', () => { expect(monCheckList('要確認：1つめ\n2つめ')).toEqual(['1つめ', '2つめ']); expect(monCheckList(undefined)).toEqual([]); expect(monCheckList({})).toEqual([]); });
});

describe('monAiParse(AI の返事を読む・途中で切れたとき)', () => {
  const cell = (t) => `{"sel":"概ね実施できた","text":"${t}"}`;
  const full = `{"s1":${cell('a')},"goal":${cell('b')},"s2":${cell('c')},"s3":${cell('d')},"s4":${cell('e')},"check":["x","y"]}`;
  it('ふつうの返事・```json の囲みつき', () => {
    expect(monAiParse(full)).toEqual({ obj: JSON.parse(full), cut: false });
    expect(monAiParse('```json\n' + full + '\n```').obj.s4.text).toBe('e');
  });
  it('要確認の途中で切れた → 5 つの欄は使う・書き終わった要確認だけ', () => {
    const r = monAiParse(full.slice(0, full.indexOf('"y"') + 2)); expect(r.cut).toBe(true);
    expect(r.obj.s1.text).toBe('a'); expect(r.obj.s4.text).toBe('e'); expect(r.obj.check).toEqual(['x']);
  });
  it('5 つめの欄を書き終わったところで切れた → 使う(要確認は空)', () => { const r = monAiParse(full.slice(0, full.indexOf(',"check"'))); expect(r.cut).toBe(true); expect(r.obj.check).toEqual([]); });
  it('欄の途中で切れた・空・JSON でない → null', () => {
    expect(monAiParse(full.slice(0, full.indexOf('"s3"') + 20))).toBe(null); expect(monAiParse('')).toBe(null); expect(monAiParse('申し訳ありません')).toBe(null);
  });
  it('要確認の長さの決まりを指示に入れている', () => { expect(monHqRules({ hasGoal: true })).toContain('5件まで・1件60字以内'); });
});
