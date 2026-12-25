// ★ trial826(12/25 本部「個別機能訓練計画書は 興味・関心と生活機能のチェックを見て、プルダウンから沿ったものが出るとよい」):
//   AI を使わずに、生活機能チェック(様式 3-2)・興味・関心チェック(様式 3-1)から 目標・訓練項目・留意事項の 定型文の「合う候補」を選ぶ。
//   定型文は本部(管理局)で直せるので、決まった文ではなく 言葉(kw)で定型文を探す(定型文が変わっても効く)。
//   厚労省 介護保険最新情報 Vol.1217 Ⅰ1: 個別機能訓練の目標は 興味・関心チェックで聞いた本人のしたいこと と 生活機能チェックで見た居宅での生活の様子 から立てる
const str = (v) => String(v == null ? '' : v).trim();
const arr = (v) => (Array.isArray(v) ? v : []);
export const KS_NEED = (v) => { const s = str(v); return !!s && s !== '自立' && s !== 'なし'; }; // 生活機能チェックで「介助・見守りがいる / ある」

// 生活機能チェックの項目 → 合う定型文の言葉(欄ごと)
const SK_RULES = {
  歩行: { goalKinou: ['下肢筋力', 'バランス', '歩く速さ'], goalKatsudo: ['歩行', '歩ける', '歩く'], goalSanka: ['買い物', 'サロン'], progContent: ['歩行訓練', '下肢筋力', 'バランス'], ryui: ['転倒'] },
  階段昇降: { goalKinou: ['下肢筋力'], goalKatsudo: ['階段'], progContent: ['階段昇降', '下肢筋力'], ryui: ['転倒'] },
  移乗: { goalKinou: ['下肢筋力', '体幹'], goalKatsudo: ['立ち上が'], progContent: ['基本動作', '立ち座り'], ryui: ['立ち上がり時'] },
  トイレ動作: { goalKinou: ['下肢筋力', '立位'], goalKatsudo: ['トイレ'], progContent: ['ADL訓練', '立ち座り'] },
  入浴: { goalKinou: ['バランス', '関節可動域'], goalKatsudo: ['入浴'], progContent: ['バランス', 'ADL訓練'] },
  更衣: { goalKinou: ['関節可動域', '肩の可動域'], goalKatsudo: ['更衣'], progContent: ['関節可動域', 'ADL訓練'] },
  整容: { goalKinou: ['上肢筋力', '肩の可動域'], progContent: ['上肢機能'] },
  食事: { goalKinou: ['上肢筋力', '握力', '嚥下'], progContent: ['上肢機能'] },
  寝返り: { goalKinou: ['体幹'], progContent: ['基本動作'] },
  起き上がり: { goalKinou: ['体幹'], goalKatsudo: ['床からの立ち上がり'], progContent: ['基本動作'] },
  座位保持: { goalKinou: ['体幹'], progContent: ['基本動作'] },
  立ち上がり: { goalKinou: ['下肢筋力', '体幹'], goalKatsudo: ['立ち上が'], progContent: ['立ち座り', '基本動作'], ryui: ['立ち上がり時'] },
  立位保持: { goalKinou: ['立位', 'バランス'], progContent: ['バランス'], ryui: ['ふらつき', '転倒'] },
  調理: { goalKinou: ['立位', '上肢筋力'], goalKatsudo: ['調理'], goalSanka: ['家事'], progContent: ['上肢機能', 'バランス'] },
  掃除: { goalKinou: ['下肢筋力', '持久力'], goalSanka: ['家事'], progContent: ['下肢筋力', 'バランス'], ryui: ['中腰'] },
  洗濯: { goalKinou: ['肩の可動域', '上肢筋力'], goalKatsudo: ['洗濯'], goalSanka: ['家事'], progContent: ['上肢機能', '関節可動域'] },
  買い物: { goalKinou: ['持久力', '下肢筋力'], goalKatsudo: ['屋外', 'シルバーカー', '杖'], goalSanka: ['買い物', 'コンビニ'], progContent: ['屋外歩行', '持久力'] },
  交通機関の利用: { goalKinou: ['持久力', 'バランス'], goalKatsudo: ['バス'], goalSanka: ['通院', '外出', '外食'], progContent: ['屋外歩行', '階段昇降'] },
  麻痺: { goalKinou: ['関節可動域', '上肢筋力'], progContent: ['関節可動域', '上肢機能', '基本動作'], ryui: ['転倒'] },
  関節拘縮: { goalKinou: ['関節可動域', '肩の可動域'], progContent: ['関節可動域'], ryui: ['痛み'] },
  筋力低下: { goalKinou: ['筋力'], progContent: ['下肢筋力', '上肢機能'] },
  関節痛: { goalKinou: ['痛み'], progContent: ['関節可動域'], ryui: ['痛み'] },
  バランス低下: { goalKinou: ['バランス'], goalKatsudo: ['方向転換'], progContent: ['バランス'], ryui: ['転倒', 'ふらつき'] },
  嚥下障害: { goalKinou: ['嚥下'], ryui: ['水分'] },
};
// 興味・関心チェックの項目(している / してみたい / 興味がある)→ 合う定型文の言葉
const KY_RULES = {
  自分でトイレに行く: { goalKatsudo: ['トイレ'], progContent: ['ADL訓練', '立ち座り'] },
  一人でお風呂に入る: { goalKatsudo: ['入浴'], progContent: ['バランス'] },
  自分で服を着る: { goalKatsudo: ['更衣'], progContent: ['関節可動域'] },
  '掃除・整理整頓': { goalSanka: ['家事'] },
  料理を作る: { goalKatsudo: ['調理'], goalSanka: ['家事'] },
  買い物: { goalKatsudo: ['屋外', 'シルバーカー', '杖'], goalSanka: ['買い物', 'コンビニ'], progContent: ['屋外歩行'] },
  散歩: { goalKinou: ['持久力'], goalKatsudo: ['屋外', '歩ける'], goalSanka: ['サロン', '体操教室'], progContent: ['屋外歩行', '持久力'] },
  友人とのおしゃべり: { goalSanka: ['友人', '交流'] },
  '家族・親戚との団らん': { goalSanka: ['家族'] },
  趣味の活動: { goalSanka: ['趣味'] },
  スポーツ: { goalKinou: ['持久力'], goalSanka: ['体操教室'], progContent: ['持久力'] },
  '旅行・外出': { goalKinou: ['持久力'], goalKatsudo: ['屋外', 'バス'], goalSanka: ['旅行', '外食', '外出'], progContent: ['屋外歩行', '持久力'] },
  '庭いじり・園芸': { goalKinou: ['下肢筋力'], goalSanka: ['畑', '庭'], progContent: ['下肢筋力'], ryui: ['中腰'] },
  地域の行事・活動: { goalSanka: ['町内', '地域', '行事'] },
  ボランティア活動: { goalSanka: ['地域'] },
  子や孫の世話: { goalSanka: ['孫'] },
  'お参り・信仰': { goalSanka: ['お墓参り'] },
};
export const KS_FIELDS = ['goalKinou', 'goalKatsudo', 'goalSanka', 'progContent', 'ryui'];

// 生活機能チェックで 介助・見守りがいる / ある 項目([名前, 状態])
export function ksSkNeeds(sk) {
  const s = sk || {}; const out = [];
  [['kikyo'], ['adl'], ['iadl'], ['shinshin']].forEach(([g]) => { const o = s[g] || {}; Object.keys(o).forEach((k) => { if (KS_NEED(o[k])) out.push([k, str(o[k])]); }); });
  return out;
}
// 興味・関心チェックで 印のある項目(flag = shiteiru / shitemitai / kyomi)
export function ksKyFlags(ky, flag) {
  const k = ky || {}; const out = [];
  Object.keys(k.items || {}).forEach((name) => { if (k.items[name] && k.items[name][flag]) out.push(name); });
  arr(k.custom).forEach((c) => { if (c && c[flag] && str(c.name)) out.push(str(c.name)); });
  return out;
}

// 候補を選ぶ: presets = 定型文(kkPresetsOf の形)・返り値 = { 欄: [合う定型文(よく合う順)] , why: [理由の文] , any: 候補があるか }
export function kkSuggest({ sk, ky, presets } = {}) {
  const P = presets || {}; const score = {}; KS_FIELDS.forEach((f) => { score[f] = new Map(); });
  const why = [];
  const hit = (rule, w) => { if (!rule) return; KS_FIELDS.forEach((f) => { arr(rule[f]).forEach((kw) => { arr(P[f]).forEach((t) => { if (String(t).includes(kw)) score[f].set(t, (score[f].get(t) || 0) + w); }); }); }); };
  const needs = ksSkNeeds(sk);
  needs.forEach(([k]) => hit(SK_RULES[k], 2));
  if (needs.length) why.push(`生活機能チェック: ${needs.map(([k, v]) => `${k}（${v}）`).join('・')}`);
  const mitai = ksKyFlags(ky, 'shitemitai'); const iru = ksKyFlags(ky, 'shiteiru'); const kyomi = ksKyFlags(ky, 'kyomi');
  mitai.forEach((k) => hit(KY_RULES[k], 3)); iru.forEach((k) => hit(KY_RULES[k], 2)); kyomi.forEach((k) => hit(KY_RULES[k], 1));
  if (mitai.length) why.push(`興味・関心（してみたい）: ${mitai.join('・')}`);
  if (iru.length) why.push(`興味・関心（している）: ${iru.join('・')}`);
  const out = { why };
  KS_FIELDS.forEach((f) => { out[f] = [...score[f].entries()].sort((a, b) => b[1] - a[1] || arr(P[f]).indexOf(a[0]) - arr(P[f]).indexOf(b[0])).slice(0, 6).map(([t]) => t); });
  out.any = KS_FIELDS.some((f) => out[f].length);
  return out;
}
