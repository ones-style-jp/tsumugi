import { describe, it, expect } from 'vitest';
import { monDraftGuide, monCheckList, monAiParse, MON_BP_STD, monDropExNames, monSheetBlanks, monNoKonnan, monGoalSel, monFitLen, monCalmBp, monUseStale, monPolish, monDropNothing, monDropNoRecord, monHasNoRecord, monDropShare, monCheckNoMedical, monDropObvious, monKibunPlain } from './monRules';

describe('monDraftGuide(モニタリングの AI への指示・trial840 で組み直し)', () => {
  const t = monDraftGuide({ hasGoal: true });
  it('かならず守ること が 9 つ 番号どおりに入っている', () => { for (let i = 1; i <= 9; i++) expect(t).toContain(`\n${i}. `); expect(t).not.toContain('\n10. '); });
  it('本部の決まりの中身は残っている(事実だけ・実施日より後は予定・利用終了・参加だけで達成としない・④に必ず書くこと・共有)', () => {
    ['記録にある事実だけを書く。推測や創作はしない。', '実施日より後の日付は「予定」とし', 'まだ来ていない予定を欠席や未利用に含めない。',
      '利用終了の方には「継続」「再開」「次回」と書かない。', '通所した・参加しただけを根拠に「達成」「概ね達成」としない。', '体調や出席の様子から満足度を推し量らない。', 'かっこで名前を添えることもしない。', '「イマイチ」は「すぐれない」',
      '転倒、痛み、入院、受診、低血糖、食欲低下、物忘れ、薬の変更、普段と違う血圧', '事業所として運動の内容や負荷をどうするかを具体的に書く。', '「見守っていきます」「活動意欲を大切に」'].forEach(s => expect(t).toContain(s));
  });
  it('記録が無いことは 本文に書かせない(③ は空にして check へ・「理由の記録なし」「評価が困難でした」と書かない)', () => {
    expect(t).toContain('「記録がない」ことを本文に書かない。'); expect(t).toContain('sel も text も空 "" にして、"check" に「③ ご本人・ご家族の声の記録がありません。聞き取って記入してください」と入れる。');
    expect(t).toContain('本文に「理由の記録なし」と書かない。'); expect(t).toContain('本文にも「評価が困難」「評価できません」「判断できません」と書かない。');
    expect(t).not.toContain('「意向の記録なし」と書き'); expect(t).not.toContain('理由が不明なら「理由の記録なし」とする');
  });
  it('字数は 表に入る長さまで(うめない)・同じことを繰り返さない・血圧の数字は 基準に当たる日だけ', () => {
    expect(t).toContain('各欄は 200 字まで（表の 1 欄に入る長さ）'); expect(t).toContain('字数をうめるための文は足さない。'); expect(t).not.toContain('80〜120字'); expect(monDraftGuide({ hasGoal: true, max: 150 })).toContain('各欄は 150 字まで');
    expect(t).toContain('同じ出来事・同じ数字を、いくつもの欄に書かない。'); expect(t).toContain('月の平均・範囲も書かない。');
    expect(t).toContain('材料が無いのに「変化なし」と書かない');
  });
  it('血圧の基準に数字が入っている(空欄のまま渡さない)', () => { expect(t).toContain('上155以上/下90以上、上100未満'); expect(t).not.toContain('__'); expect(MON_BP_STD).toEqual({ hiSys: 155, hiDia: 90, lowSys: 100 }); });
  it('trial858: 種類ごとの回数の行を渡したときだけ「〜を中心に」の決まりが入る(予定が残っている方は 数字を書かせない)', () => {
    expect(t).not.toContain('訓練の種類ごとの回数'); expect(t).not.toContain('訓練の種類ごとの頻度');
    const a = monDraftGuide({ hasGoal: true, kindCount: true }); expect(a).toContain('記録の「訓練の種類ごとの回数」は'); expect(a).toContain('種類ごとの数字を並べない'); expect(a).toContain('表の中で 1 回だけ');
    const b = monDraftGuide({ hasGoal: true, kindCount: true, noCount: true }); expect(b).toContain('記録の「訓練の種類ごとの頻度」は'); expect(b).toContain('回数の数字は書かない。'); expect(b).toContain('表の中で 1 回だけ'); expect(b).not.toContain('訓練の種類ごとの回数');
  });
  it('基準は替えられる', () => { expect(monDraftGuide({ bp: { hiSys: 150, lowSys: 90 } })).toContain('上150以上/下90以上、上90未満'); });
  it('要確認は 本文ではなく check に', () => { expect(t).toContain('本文に書かず "check" に短い文で入れる'); });
  it('目標が材料に無いときは「計画」「目標」を使わない言い方に・目標が無いことで 評価困難としない', () => { const n = monDraftGuide({ hasGoal: false }); expect(n).toContain('「計画」「目標」という言葉は使わない。'); expect(n).toContain('目標が無いこと・記録が少ないことを理由に「評価困難」としない。'); expect(n).not.toContain('計画の目標に対して'); expect(t).toContain('計画の目標に対して、当月どこまで進んだかを、記録にある事実から書く。'); });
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

// ★ 2026-12-28 trial841(本部「評価困難が多すぎる・書くことがない方は血圧のことが多い・データが無いことを理由にした困難は やめてほしい」)
describe('trial841: 評価困難は ご利用が 0 回か 1 回のときだけ・落ち着いた血圧は書かない', () => {
  const g = monDraftGuide({ hasGoal: true });
  it('指示: 2 回以上なら 4 つから選ぶ・評価困難は 0 回か 1 回だけ・本文にも書かない', () => {
    expect(g).toContain('当月のご利用が 2 回以上あれば、かならず次の 4 つから選ぶ');
    expect(g).toContain('「評価困難」を選んでよいのは、当月のご利用が 0 回か 1 回のときだけ。');
    expect(g).toContain('目標に関わる記録が少ないことを理由に「評価困難」としない。');
    expect(g).not.toContain('目標に関わる事実が記録に一つも無い');
    expect(monDraftGuide({ hasGoal: false })).toContain('「評価困難」を選んでよいのは、当月のご利用が 0 回か 1 回のときだけ。');
  });
  it('指示: 基準に当たる日が無い月は 血圧に触れない', () => {
    expect(g).toContain('そうした日が無い月は、血圧・脈拍・体温には触れない。');
    expect(g).not.toContain('「血圧は落ち着いていました」程度にとどめる');
  });
  it('monGoalSel: 2 回以上の「評価困難」は 空に・0 回 / 1 回は そのまま・ほかは そのまま', () => {
    expect(monGoalSel('評価困難', 2)).toBe(''); expect(monGoalSel('評価困難', 8)).toBe('');
    expect(monGoalSel('評価困難', 1)).toBe('評価困難'); expect(monGoalSel('評価困難', 0)).toBe('評価困難');
    expect(monGoalSel('一部達成', 8)).toBe('一部達成'); expect(monGoalSel('', 8)).toBe('');
  });
  it('monNoKonnan: 断り書きの文だけ落とす', () => {
    expect(monNoKonnan('下肢の筋力の運動を続けられました。目標に関わる記録が少なく、評価が困難でした。')).toBe('下肢の筋力の運動を続けられました。');
    expect(monNoKonnan('記録が少ないため評価できませんでした。')).toBe('');
    expect(monNoKonnan('歩行の運動を 8 回続けられました。')).toBe('歩行の運動を 8 回続けられました。');
  });
  it('monCalmBp: 落ち着いた血圧の文・つなぎを落とす。数字のある文と ほかの話は残す', () => {
    expect(monCalmBp('通所時の体調は8回とも良い様子でした。血圧は落ち着いていました。')).toBe('通所時の体調は8回とも良い様子でした。');
    expect(monCalmBp('通所時の体調は全日「普通」で、血圧も落ち着いていました。気になる変化はみられていません。')).toBe('通所時の体調は全日「普通」でした。気になる変化はみられていません。');
    expect(monCalmBp('体調が良い日が続き、血圧も落ち着いていました。')).toBe('体調が良い日が続きました。');
    expect(monCalmBp('12日は血圧158/92と高めで、負荷を下げました。')).toBe('12日は血圧158/92と高めで、負荷を下げました。');
    expect(monCalmBp('血圧は落ち着いていました。')).toBe('血圧は落ち着いていました。'); // 全部落ちるときは 元のまま
    expect(monCalmBp('立ち上がりが安定してきました。')).toBe('立ち上がりが安定してきました。');
  });
  it('monPolish:「良いで、」を「良い様子で、」に', () => { expect(monPolish('体調はいずれも良いで、変化はみられませんでした。')).toBe('体調はいずれも良い様子で、変化はみられませんでした。'); expect(monPolish('体調は良い様子でした。')).toBe('体調は良い様子でした。'); expect(monPolish('趣味の園芸に関わる動作の記録はありませんが、下肢の筋力の運動を続けられました。体力測定では伸びがみられました。')).toBe('下肢の筋力の運動を続けられました。体力測定では伸びがみられました。'); expect(monPolish('歩行の記録を確かめました。')).toBe('歩行の記録を確かめました。'); });
  it('monFitLen: 表に入る長さをこえたら うしろの文から落とす(文の途中では切らない)', () => {
    const a = 'あ'.repeat(89) + '。', b = 'い'.repeat(89) + '。', c = 'う'.repeat(39) + '。';
    expect(monFitLen(a + b + c, 200)).toBe(a + b); expect(monFitLen(a + c, 200)).toBe(a + c);
    expect(monFitLen('え'.repeat(250) + '。', 200)).toBe('え'.repeat(250) + '。');
  });
});
describe('trial841: 下書きのあとに ご利用の回数が変わったら知らせる(monUseStale)', () => {
  const att = { attended: 4, attDays: [3, 10, 17, 24] };
  it('控えた回数(monUse.n)と いまの回数が違えば stale', () => {
    expect(monUseStale({ sheet: { implDate: '2026-12-20' }, monUse: { n: 3 } }, att, 2026, 12)).toEqual({ stale: true, was: 3, now: 4 });
    expect(monUseStale({ sheet: { implDate: '2026-12-20' }, monUse: { n: 4 } }, att, 2026, 12).stale).toBe(false);
  });
  it('控えが無い前からの下書きは 実施日までの回数で比べる', () => {
    expect(monUseStale({ sheet: { implDate: '2026-12-20' } }, att, 2026, 12)).toEqual({ stale: true, was: 3, now: 4 });
    expect(monUseStale({ sheet: { implDate: '2026-12-24' } }, att, 2026, 12).stale).toBe(false);
    expect(monUseStale({ sheet: { implDate: '2027-01-05' } }, att, 2026, 12).stale).toBe(false); // 月が終わってから作った
    expect(monUseStale({ sheet: { implDate: '' } }, att, 2026, 12).stale).toBe(false);
  });
  it('確定済み・下書きなしは 知らせない', () => {
    expect(monUseStale({ confirmed: true, sheet: { implDate: '2026-12-20' }, monUse: { n: 3 } }, att, 2026, 12).stale).toBe(false);
    expect(monUseStale(null, att, 2026, 12).stale).toBe(false); expect(monUseStale({ monUse: { n: 1 } }, att, 2026, 12).stale).toBe(false);
  });
});

// ★ 2026-12-28 trial842(本部「休止は つむぎの中の言葉」「既往歴も入れてよい」「体調を聞いていることを ケアマネは知らない」「通所時だけのお店もある」)
describe('trial842: 休止の言い方・既往歴・体調の聞き取り', () => {
  it('指示:「休止」を文に使わない・長期のお休み', () => {
    const g = monDraftGuide({ hasGoal: true });
    expect(g).toContain('「休止」「休止中」は、つむぎの中の設定の言葉。'); expect(g).toContain('長期のお休み中、または当月の利用がない方は');
    expect(g).not.toContain('・休止中、または');
  });
  it('指示: 体調は 聞き取りだと分かる書き方に。聞いているほうに合わせる(材料に体調が無ければ この行は無い)', () => {
    const a = monDraftGuide({ kibun: 'arr' }), b = monDraftGuide({ kibun: 'both' }), d = monDraftGuide({ kibun: 'dep' }), n = monDraftGuide({});
    expect(a).toContain('「体調」は、通所時に職員がご本人にうかがって、5 段階'); expect(a).toContain('このお店が体調をうかがうのは通所時だけ。帰宅時の体調には触れない');
    expect(b).toContain('「体調」は、通所時と帰宅時に職員がご本人にうかがって'); expect(b).not.toContain('通所時だけ。帰宅時の体調には触れない');
    expect(d).toContain('「帰宅時にうかがった体調は、〜」'); expect(d).toContain('このお店が体調をうかがうのは帰宅時だけ。');
    expect(n).not.toContain('5 段階（とても良い');
    expect(a).toContain('段階の言葉だけを書かない。');
  });
  it('指示: 既往歴を渡したときだけ 使い方の決まりを足す', () => {
    const f = monDraftGuide({ face: true }), n = monDraftGuide({});
    expect(f).toContain('■ 既往歴（フェイスシート）の使い方'); expect(f).toContain('前からある病気を、当月に起きたことのように書かない。'); expect(f).toContain('「当月にフェイスシートへ足された病名」があるときは、④に必ず書く');
    expect(f).toContain('フェイスシートに書いた日は、診断の日ではないので書かない'); expect(n).not.toContain('■ 既往歴（フェイスシート）の使い方');
    expect(f.indexOf('■ 既往歴（フェイスシート）の使い方')).toBeLessThan(f.indexOf('■ お休みが多い月'));
  });
  it('monPolish:「休止」が文に残ったら「お休み」に', () => {
    expect(monPolish('11月1日から入院のため利用を休止しており、当月の通所はありませんでした。')).toBe('11月1日から入院のため利用をお休みしており、当月の通所はありませんでした。');
    expect(monPolish('現在は休止中です。')).toBe('現在は長期のお休み中です。'); expect(monPolish('休止期間が続いています。')).toBe('お休みの期間が続いています。');
    expect(monPolish('入院のため休止となりました。')).toBe('入院のためお休みとなりました。');
  });
});

describe('trial843: 自然な文に(日付を並べない・「〜との記録がありました」・無かったことを書かない・回数)', () => {
  it('指示: 日付を書かない / 記録がありました と書かない / 起きなかったことを並べない', () => {
    const g = monDraftGuide({ hasGoal: true });
    expect(g).toContain('日付（「11月2日に」「2日には」）は書かない'); expect(g).toContain('日ごとの記録を順に並べない');
    expect(g).toContain('「〜との記録がありました」「〜と記録されています」「記録では〜」と書かない'); expect(g).toContain('メロンパンをやめて2kg痩せたそうです');
    expect(g).toContain('起きなかったことを並べない'); expect(g).toContain('お変わりなく通所されました');
    expect(g).not.toContain('日付を添えて、起きた順に'); expect(g).not.toContain('その日の日付と数値を添える'); expect(g).not.toContain('回数・日付・数値は');
    expect(g).toContain('利用の回数、お休みの回数と理由、行った訓練の種類を書く');
  });
  it('trial845 指示: 運動の量は 推移のとおりに(1 回だけ・日によって違うときは 増えました と書かない)', () => {
    const g = monDraftGuide({ hasGoal: true });
    expect(g).toContain('運動の量は、記録の「量の様子」のとおりに書く'); expect(g).toContain('1 回だけ違う日があったとき・日によって違うときは、「増えました」と書かず'); expect(g).toContain('ふだんは6分で、8分行えた日もありました');
  });
  it('指示: 予定が残っている方(noCount)は ① に回数を書かせない', () => {
    const g = monDraftGuide({ hasGoal: true, noCount: true });
    expect(g).toContain('利用の回数・お休みの回数は書かない'); expect(g).not.toContain('利用の回数、お休みの回数と理由、行った訓練の種類を書く'); expect(g).toContain('休みの理由を、記録にあるとおりに書く（回数は書かない');
  });
  it('monPolish:「〜との記録がありました」→「〜とのことでした」', () => {
    expect(monPolish('メロンパンをやめて2kg痩せたとの記録がありました。')).toBe('メロンパンをやめて2kg痩せたとのことでした。');
    expect(monPolish('家でも体操をしていると記録されています。')).toBe('家でも体操をしているとのことでした。');
    expect(monPolish('記録では、歩行器で20m歩けました。')).toBe('歩行器で20m歩けました。');
    expect(monPolish('ケアマネジャーさんによると、経過は良好とのことです。')).toBe('ケアマネジャーによると、経過は良好とのことです。');
    expect(monPolish('体力測定の記録では、握力が伸びました。')).toBe('体力測定の記録では、握力が伸びました。');
  });
  it('monDropNothing: 無かったことだけの文を落とす', () => {
    expect(monDropNothing('通所時にうかがった体調は、いずれも良いとのことでした。転倒や痛みはありませんでした。')).toBe('通所時にうかがった体調は、いずれも良いとのことでした。');
    expect(monDropNothing('当月は、気になる変化は見られませんでした。', 'お変わりなく通所されました。')).toBe('お変わりなく通所されました。');
    expect(monDropNothing('気になる変化は見られませんでした。')).toBe('気になる変化は見られませんでした。');
    expect(monDropNothing('体調がすぐれない日はありませんでした。持久力の運動の時間が延びました。')).toBe('持久力の運動の時間が延びました。');
  });
  it('monDropNothing: ほかの事実と 1 文になっているもの・お休みの有無は 触らない', () => {
    const a = '右ひざの痛みは月の半ばには軽くなり、その後は転倒もありませんでした。'; expect(monDropNothing(a)).toBe(a);
    const b = 'お休みはありませんでした。'; expect(monDropNothing(b)).toBe(b);
    const c = '受診の結果、骨に異常はありませんでした。'; expect(monDropNothing(c)).toBe(c);
  });
  it('monUseStale: 回数を書かずに作った下書き(nc)は 回数が増えても 知らせない', () => {
    expect(monUseStale({ sheet: { implDate: '2026-12-20' }, monUse: { n: 5, nc: true } }, { attended: 8, attDays: [1, 2, 3, 4, 5, 6, 7, 8] }, 2026, 12).stale).toBe(false);
    expect(monUseStale({ sheet: { implDate: '2026-12-20' }, monUse: { n: 5 } }, { attended: 8, attDays: [1, 2, 3, 4, 5, 6, 7, 8] }, 2026, 12).stale).toBe(true);
  });
});

describe('trial846:「記録がまだありませんが」を外す', () => {
  it('文のはじめの前置きを外す', () => {
    expect(monDropNoRecord('階段や歩行の動作の記録はまだありませんが、持久力の運動は5分から少しずつ延び、月の終わりには8分になりました。')).toBe('持久力の運動は5分から少しずつ延び、月の終わりには8分になりました。');
    expect(monDropNoRecord('下肢の筋力の運動を続けられました。今月は目標の動作の記録がないため、訓練の様子を書いています。')).toBe('下肢の筋力の運動を続けられました。訓練の様子を書いています。');
    expect(monDropNoRecord('ご家族からの情報はありませんでしたが、ご本人は笑顔で話されました。')).toBe('ご本人は笑顔で話されました。');
  });
  it('文の途中・終わりの断り書きも外す', () => {
    expect(monDropNoRecord('持久力の運動は8分に延び、階段の記録はまだありませんが、歩行は安定していました。')).toBe('持久力の運動は8分に延び、歩行は安定していました。');
    expect(monDropNoRecord('下肢の筋力の負荷を25kgに上げましたが、階段の記録はまだありません。')).toBe('下肢の筋力の負荷を25kgに上げました。');
  });
  it('「記録がない」だけの文は 文ごと落とす(ほかの文は残す)', () => {
    expect(monDropNoRecord('持久力の運動を続けられました。階段の上り下りの記録はありませんでした。')).toBe('持久力の運動を続けられました。');
    expect(monDropNoRecord('今月は、ご本人の発言の記録は確認できませんでした。')).toBe('');
  });
  it('断り書きの無い文・記録がある話は 触らない', () => {
    const a = '階段は手すりを持てば10段を上り下りできました。体力測定の記録では、握力が1kg伸びました。'; expect(monDropNoRecord(a)).toBe(a); expect(monHasNoRecord(a)).toBe(false);
    expect(monDropNoRecord('')).toBe(''); expect(monDropNoRecord(null)).toBe('');
  });
  it('直しきれない形は 残して 見つけられる', () => {
    const a = '持久力の運動に長く取り組まれ、階段の記録はまだありません。'; const r = monDropNoRecord(a);
    expect(r).toBe(a); expect(monHasNoRecord(r)).toBe(true);
  });
  it('指示にも 前置きに使わないことを書く', () => {
    const g = monDraftGuide({ hasGoal: true });
    expect(g).toContain('前置きにも使わない（「〜の記録はまだありませんが、」');
    expect(g).toContain('本文には「目標の動作の記録はまだありません」と書かず、訓練の続き具合だけを書く。');
  });
});

describe('trial848: ケアマネジャーへの共有・主治医への相談を 文に書かない', () => {
  it('「ケアマネジャーと共有し、主治医への相談の要否を確認します」は 文ごと外す(ほかの文は残す)', () => {
    expect(monDropShare('下肢の筋力の負荷は20kgのまま続けます。内容をケアマネジャーと共有し、主治医への相談の要否を確認します。')).toBe('下肢の筋力の負荷は20kgのまま続けます。');
    expect(monDropShare('血圧が高めの日があったため、主治医に相談します。運動の前後に血圧を確かめます。')).toBe('運動の前後に血圧を確かめます。');
  });
  it('「ケアマネジャーと共有し、」の節だけなら 節を外す', () => {
    expect(monDropShare('転倒の状況をケアマネジャーと共有し、歩行の運動は見守りを強めて行います。')).toBe('歩行の運動は見守りを強めて行います。');
    expect(monDropShare('負荷を下げ、ケアマネジャーにも報告しながら、様子を見ていきます。')).toBe('負荷を下げ、様子を見ていきます。');
    expect(monDropShare('ふらつきがあったため、ケアマネジャーに報告します。')).toBe('');
  });
  it('ご家族へ伝える文・記録にある事実は 触らない', () => {
    const a = 'ふらつきがあったため、ご家族にもお伝えします。'; expect(monDropShare(a)).toBe(a);
    const b = '主治医から運動を控えるよう言われたそうです。'; expect(monDropShare(b)).toBe(b);
    const c = 'ケアマネジャーから、ご自宅での様子をうかがいました。'; expect(monDropShare(c)).toBe(c);
    expect(monDropShare('')).toBe(''); expect(monDropShare(null)).toBe('');
  });
  it('要確認から 通院・受診の結果の話を外す', () => {
    expect(monCheckNoMedical(['通院の結果が記録にないため、確認して記入してください', '③ ご本人・ご家族の声の記録がありません。聞き取って記入してください', '受診の内容が分かりません。確かめてください', '④ に、当月 既往歴に足した「脊柱管狭窄症」のことが入っていません。確かめてください']))
      .toEqual(['③ ご本人・ご家族の声の記録がありません。聞き取って記入してください', '④ に、当月 既往歴に足した「脊柱管狭窄症」のことが入っていません。確かめてください']);
    expect(monCheckNoMedical(null)).toEqual([]);
  });
  it('指示: 共有・主治医を書かない / 通院の結果を 要確認に入れない', () => {
    const g = monDraftGuide({ hasGoal: true });
    expect(g).toContain('読むのはケアマネジャー本人なので、「ケアマネジャーと共有します」');
    expect(g).toContain('「主治医」「医師」「医療機関」への相談・報告・確認は書かない');
    expect(g).toContain('"check" にも「通院の結果が記録にありません」のように入れない。');
    expect(g).not.toContain('主治医・ケアマネジャー・ご家族への共有が要るか');
  });
});

describe('trial850: お休みのあいだ 通所していない という文・体調の「N回とも」', () => {
  it('「その間は通所されていません。」だけの文を外す(前の文は残す)', () => {
    expect(monDropObvious('4月10日から、入院のため長期のお休みとなりました。その間は通所されていません。')).toBe('4月10日から、入院のため長期のお休みとなりました。');
    expect(monDropObvious('長期のお休みとなりました。お休みの間のご利用はありませんでした。')).toBe('長期のお休みとなりました。');
    expect(monDropObvious('長期のお休みとなりました。なお、この期間は通所しておりません。')).toBe('長期のお休みとなりました。');
  });
  it('その文しか無いとき・ほかの事実と 1 文のときは 触らない', () => {
    expect(monDropObvious('その間は通所されていません。')).toBe('その間は通所されていません。');
    expect(monDropObvious('お休みの間は通所されていませんが、ご家族から様子をうかがいました。')).toBe('お休みの間は通所されていませんが、ご家族から様子をうかがいました。');
    expect(monDropObvious('')).toBe('');
  });
  it('通所時と帰宅時の「N回とも」は 1 つの文に', () => {
    expect(monKibunPlain('通所時に伺った体調は8回とも、帰宅時に伺った体調は7回とも普通とのことでした。')).toBe('通所時・帰宅時にうかがった体調は、いずれも普通とのことでした。');
    expect(monKibunPlain('通所時にうかがった体調は8回とも、帰宅時にうかがった体調も8回とも「良い」とのことでした。')).toBe('通所時・帰宅時にうかがった体調は、いずれも「良い」とのことでした。');
  });
  it('片方だけの「N回とも」は「毎回」に・すぐれない日の回数は そのまま', () => {
    expect(monKibunPlain('通所時にうかがった体調は8回とも「普通」とのことでした。')).toBe('通所時にうかがった体調は、毎回「普通」とのことでした。');
    expect(monKibunPlain('通所時にうかがった体調は普通とのことが多く、すぐれない日が2回ありました。')).toBe('通所時にうかがった体調は普通とのことが多く、すぐれない日が2回ありました。');
    expect(monKibunPlain('8回通所され、持久力の運動に取り組まれました。')).toBe('8回通所され、持久力の運動に取り組まれました。');
  });
  it('指示に 2 つの決まりが入る(通所時と帰宅時をまとめる決まりは 両方うかがうお店だけ)', () => {
    const g = monDraftGuide({ kibun: 'both' });
    expect(g).toContain('体調をうかがった回数（「8回とも」「7回とも」「全8回」）は書かない。');
    expect(g).toContain('通所時と帰宅時が同じ答えなら、分けて書かず 1 つの文にまとめる');
    expect(g).toContain('「その間は通所されていません」「お休みの間のご利用はありません」と書き足さない。');
    expect(monDraftGuide({ kibun: 'arr' })).not.toContain('1 つの文にまとめる');
  });
});
