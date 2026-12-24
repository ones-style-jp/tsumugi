// 通所介護計画書(様式 3-4)・要支援の計画書で「入力が必要な欄」(2026-12-15 試験版 trial754・本部「入力が必要な項目はハイライトして、入ったら消える」)
//   空のあいだだけ画面で薄いオレンジにする。利用予定(利用曜日・提供時間区分)は 12/15 trial756 で欄を外した(様式に無い)。特記事項・評価(総括 / 再評価日)・前回作成日は 途中や最後に書く欄なので入れない。
const blank = (v) => !String(v == null ? '' : v).trim();

export function tkNeedFields(shien, withSetsumei = false) {
  return [
    ['createdDate', '作成日'], ['author', '計画作成者'],
    ...(shien ? [] : [['adlLevel', '障害高齢者の日常生活自立度'], ['demLevel', '認知症高齢者の日常生活自立度']]),
    shien ? ['cpGaiyou', 'ケアプランの概要'] : ['keii', '利用までの経緯'],
    ['honninKibou', shien ? '本人の意向' : '本人の希望'], ['kazokuKibou', shien ? '家族の意向' : '家族の希望'],
    ...(shien ? [] : [['shakaiSanka', '社会参加の状況'], ['kyotakuKankyo', '居宅の環境']]),
    ['kenkoJotai', '健康状態'], ['iryoRisk', '医学的リスク・留意事項'],
    ['longGoal', '長期目標'], ['longSetDate', '長期目標の設定日'], ['longDueDate', '長期目標の達成予定日'],
    ['shortGoal', '短期目標'], ['shortSetDate', '短期目標の設定日'], ['shortDueDate', '短期目標の達成予定日'],
    ['services.0', 'サービス提供内容 ①'],
    // ★ 2026-12-22 trial795: 説明者・説明・同意日は 署名をもらうときに入れる欄になった(作るときの「入力が必要な欄」から外した)
    //   画面での署名を出さない版(releaseFlags.js TSU_ESIGN = false)は 前のとおり 入力の画面の欄なので、入力が必要な欄に入れる
    ...(withSetsumei ? [['setsumeisha', '説明者'], ['setsumeiDate', shien ? '説明・同意・交付日' : '説明・同意日']] : []),
  ];
}

// 空の欄だけ [{ key, label }] で返す(画面の上から順)
export function tkNeedList(rec, shien, withSetsumei = false) {
  const e = rec || {};
  const val = (k) => (k === 'services.0' ? (Array.isArray(e.services) && e.services[0] ? e.services[0].content : '') : e[k]);
  return tkNeedFields(!!shien, !!withSetsumei).filter(([k]) => blank(val(k))).map(([key, label]) => ({ key, label }));
}

// ★ 2026-12-25(本部「全ての残っていることを試験版に」): 個別機能訓練計画書(様式 3-3)の「入力が必要な欄」。通所介護計画書と同じく 空のあいだ薄いオレンジ。
//   目標は 機能・活動・参加 のどれか 1 つ入っていればよい(短期・長期それぞれ)。治療経過・合併疾患(無い方もいる)・特記事項・実施後の変化と課題(評価のとき)・前回作成日は入れない
export function kkNeedFields(withSetsumei = false) {
  return [
    ['createdDate', '作成日'], ['author', '計画作成者'],
    ['jiritsuBody', '障害高齢者の日常生活自立度'], ['jiritsuDementia', '認知症高齢者の日常生活自立度'],
    ['honninKibou', '本人の希望'], ['kazokuKibou', '家族の希望'], ['shakaiSanka', '社会参加の状況'], ['kyotakuKankyo', '居宅の環境'],
    ['byomei', '病名'], ['ryuiPoint', '機能訓練実施上の留意事項'],
    ['shortGoal', '短期目標（機能・活動・参加のどれか）'], ['longGoal', '長期目標（機能・活動・参加のどれか）'],
    ['programs.0', '個別機能訓練項目 ①'],
    ...(withSetsumei ? [['setsumeisha', '説明者'], ['setsumeiDate', '説明日']] : []),
  ];
}
export function kkNeedList(rec, withSetsumei = false) {
  const e = rec || {};
  const val = (k) => {
    if (k === 'programs.0') return Array.isArray(e.programs) && e.programs[0] ? e.programs[0].content : '';
    if (k === 'shortGoal') return [e.shortKinou, e.shortKatsudo, e.shortSanka].filter(x => !blank(x)).join('');
    if (k === 'longGoal') return [e.longKinou, e.longKatsudo, e.longSanka].filter(x => !blank(x)).join('');
    return e[k];
  };
  return kkNeedFields(!!withSetsumei).filter(([k]) => blank(val(k))).map(([key, label]) => ({ key, label }));
}
