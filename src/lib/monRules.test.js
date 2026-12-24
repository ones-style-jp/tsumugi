import { describe, it, expect } from 'vitest';
import { monHqRules, monCheckList, MON_BP_STD } from './monRules';

describe('monHqRules(本部の 18 項目のルール)', () => {
  const t = monHqRules({ hasGoal: true });
  it('18 項目が番号どおりに入っている', () => { for (let i = 1; i <= 18; i++) expect(t).toContain(`\n${i}. `); expect(t).not.toContain('\n19. '); });
  it('本部の文が そのまま入っている(抜き取り)', () => {
    ['渡された記録にある事実だけを書く。推測や創作はしない。', '実施日より後の日付は「予定」とし、利用・欠席・体調を書かない。', '未到来の予定は欠席や未利用に含めない。',
      '利用終了の方には「継続」「再開」「次回」と書かない。', '参加しただけで「達成」としない。', 'なければ「意向の記録なし」と書き、体調から満足度を推測しない。',
      '理由が不明なら「理由の記録なし」とする。', '主治医・ケアマネジャー・家族への共有の要否を書く。', '各項目80〜120字。', '「見守っていきます」「活動意欲を大切に」などの決まり文句を繰り返さず'].forEach(s => expect(t).toContain(s));
  });
  it('血圧の基準に数字が入っている(空欄のまま渡さない)', () => { expect(t).toContain('上140以上/下90以上、上100未満'); expect(t).not.toContain('__'); expect(MON_BP_STD).toEqual({ hiSys: 140, hiDia: 90, lowSys: 100 }); });
  it('基準は替えられる', () => { expect(monHqRules({ bp: { hiSys: 150, lowSys: 90 } })).toContain('上150以上/下90以上、上90未満'); });
  it('要確認は 本文ではなく check に', () => { expect(t).toContain('JSON の "check"'); });
  it('目標が材料に無いときは「計画」「目標」を使わない言い方に', () => { expect(monHqRules({ hasGoal: false })).toContain('「計画」「目標」という言葉は使わない'); expect(t).toContain('目標に対する変化の評価が困難でした'); });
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
