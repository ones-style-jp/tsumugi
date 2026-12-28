import { describe, it, expect } from 'vitest';
import { monDraftGuide, monCheckList, monAiParse, MON_BP_STD, monDropExNames, monSheetBlanks } from './monRules';

describe('monDraftGuide(モニタリングの AI への指示・trial840 で組み直し)', () => {
  const t = monDraftGuide({ hasGoal: true });
  it('かならず守ること が 9 つ 番号どおりに入っている', () => { for (let i = 1; i <= 9; i++) expect(t).toContain(`\n${i}. `); expect(t).not.toContain('\n10. '); });
  it('本部の決まりの中身は残っている(事実だけ・実施日より後は予定・利用終了・参加だけで達成としない・④に必ず書くこと・共有)', () => {
    ['記録にある事実だけを書く。推測や創作はしない。', '実施日より後の日付は「予定」とし', 'まだ来ていない予定を欠席や未利用に含めない。',
      '利用終了の方には「継続」「再開」「次回」と書かない。', '通所した・参加しただけを根拠に「達成」「概ね達成」としない。', '体調や出席の様子から満足度を推し量らない。', 'かっこで名前を添えることもしない。', '「イマイチ」は「すぐれない」',
      '転倒、痛み、入院、受診、低血糖、食欲低下、物忘れ、薬の変更、普段と違う血圧', '主治医・ケアマネジャー・ご家族への共有が要るかを具体的に書く。', '「見守っていきます」「活動意欲を大切に」'].forEach(s => expect(t).toContain(s));
  });
  it('記録が無いことは 本文に書かせない(③ は空にして check へ・「理由の記録なし」「評価が困難でした」と書かない)', () => {
    expect(t).toContain('「記録がない」ことを本文に書かない。'); expect(t).toContain('sel も text も空 "" にして、"check" に「③ ご本人・ご家族の声の記録がありません。聞き取って記入してください」と入れる。');
    expect(t).toContain('本文に「理由の記録なし」と書かない。'); expect(t).toContain('本文に「評価が困難でした」とは書かず');
    expect(t).not.toContain('「意向の記録なし」と書き'); expect(t).not.toContain('理由が不明なら「理由の記録なし」とする');
  });
  it('字数は 120 字まで(うめない)・同じことを繰り返さない・血圧の数字は 基準に当たる日だけ', () => {
    expect(t).toContain('各欄は 120 字まで。字数をうめるための文を足さない。'); expect(t).not.toContain('80〜120字');
    expect(t).toContain('同じ出来事・同じ数字を、いくつもの欄に書かない。'); expect(t).toContain('それ以外の日の数字や、月の平均・範囲は書かない。');
    expect(t).toContain('材料が無いのに「変化なし」と書かない');
  });
  it('血圧の基準に数字が入っている(空欄のまま渡さない)', () => { expect(t).toContain('上155以上/下90以上、上100未満'); expect(t).not.toContain('__'); expect(MON_BP_STD).toEqual({ hiSys: 155, hiDia: 90, lowSys: 100 }); });
  it('基準は替えられる', () => { expect(monDraftGuide({ bp: { hiSys: 150, lowSys: 90 } })).toContain('上150以上/下90以上、上90未満'); });
  it('要確認は 本文ではなく check に', () => { expect(t).toContain('本文に書かず "check" に短い文で入れる'); });
  it('目標が材料に無いときは「計画」「目標」を使わない言い方に・目標が無いことで 評価困難としない', () => { const n = monDraftGuide({ hasGoal: false }); expect(n).toContain('「計画」「目標」という言葉は使わない。'); expect(n).toContain('目標が無いことを理由に「評価困難」としない。'); expect(n).not.toContain('計画の目標に対して'); expect(t).toContain('計画の目標に対して、当月どこまで進んだかを書く。'); });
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
  it('要確認の長さの決まりを指示に入れている', () => { expect(monDraftGuide({ hasGoal: true })).toContain('5件まで・1件60字以内'); });
});

describe('monDropExNames(かっこ書きの運動の名前を外す・trial840)', () => {
  const K = ['下肢の筋力', '持久力', '歩行', 'バランス']; const N = ['①ﾊﾞｲｸ', 'レッグプレス', 'レッグエクステンション', '平行棒歩行', '踏み台昇降'];
  it('種類の言葉のあとの かっこ書きの名前を外す(半角カナ・丸数字の名前も)', () => {
    expect(monDropExNames('下肢の筋力（レッグプレス、レッグエクステンション）とバランス（踏み台昇降）の運動に取り組まれました。', K, N)).toBe('下肢の筋力とバランスの運動に取り組まれました。');
    expect(monDropExNames('持久力の運動（バイク）の時間が5分から8分に延びました。', K, N)).toBe('持久力の運動の時間が5分から8分に延びました。');
    expect(monDropExNames('歩行の訓練(平行棒歩行)を続けました。', K, N)).toBe('歩行の訓練を続けました。');
  });
  it('名前でない かっこ書きは残す・種類の言葉が前に無ければ触らない', () => {
    expect(monDropExNames('下肢の筋力（20kgから25kg）に上がりました。', K, N)).toBe('下肢の筋力（20kgから25kg）に上がりました。');
    expect(monDropExNames('体調不良（発熱・咳）でお休みでした。', K, N)).toBe('体調不良（発熱・咳）でお休みでした。');
    expect(monDropExNames('', K, N)).toBe(''); expect(monDropExNames('歩行（平行棒歩行）', [], N)).toBe('歩行（平行棒歩行）');
  });
});
describe('monSheetBlanks(sel も text も無い欄・trial840)', () => {
  it('空の欄の番号を返す(選んであるだけ・文だけ は 空ではない)', () => {
    expect(monSheetBlanks({ s1: { sel: '実施できた', text: 'あ' }, goal: { sel: '評価困難', text: '' }, s2: { sel: '', text: '' }, s3: { sel: '', text: 'い' }, s4: { sel: '', text: ' ' } })).toEqual(['③', '⑤']);
    expect(monSheetBlanks(null)).toEqual([]); expect(monSheetBlanks({ s1: '前の形の文', goal: 'x', s2: 'x', s3: 'x', s4: 'x' })).toEqual([]);
  });
});
