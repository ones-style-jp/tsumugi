// ★ 2026-12-15 trial763(本部「①〜⑤ は全員共通でいいのか」「その人が何を目的にしているかで、徒歩なら下肢筋力、上の棚を取る・買い物なら下肢と上肢、歩行の安定なら体幹…を入れたい」):
//   通所介護計画書のサービス提供内容 ①〜⑤ の案を、その方の目標(長期・短期)と本人の希望の言葉から作る。
//   ① 体調の確認 ② 集団体操 は全員共通。③ から先は目標に合う運動(デイサービスの中で行うこと)。自宅での運動・家族との連携は入れない。
//   文は 1 つ 31 字 × 2 行(印刷の枠)に入る長さ。
export const TK_SVC_COMMON = [
  '運動前後に血圧・脈拍を測り、体調に合わせて運動量を調整する',
  '集団体操で全身を動かし、体力と活動の意欲を保つ',
];
// 並びは「目標に出てきたら入れる」優先の順
export const TK_SVC_RULES = [
  { id: 'lower', re: /歩|外出|散歩|通院|立ち上が|立つ|階段|段差|買い物|買物|移動|出かけ|出掛け|旅行|畑|庭/, line: 'マシンを使った下肢の筋力運動で、立ち上がりと歩行の安定を図る' },
  { id: 'upper', re: /棚|持つ|持って|持ち|運ぶ|買い物|買物|荷物|洗濯|料理|調理|炊事|掃除|家事|着替|干す|布団|手を伸ば|腕|肩/, line: '上肢の筋力運動（重り・ゴムバンド等）で、物を持つ・手を伸ばす力をつける' },
  { id: 'trunk', re: /安定|ふらつ|ふら付|転倒|転ば|転び|バランス|よろけ|つまず|姿勢|杖/, line: '体幹とバランスの運動で、ふらつかずに歩ける体をつくる' },
  { id: 'walk', re: /屋外|外を歩|歩いて|散歩|歩行練習|\d+\s*[mｍメ]|距離/, line: '平行棒・歩行路での歩行練習で、屋外を安全に歩く力をつける' },
  { id: 'endur', re: /長く|遠く|疲れ|持久|息切れ|体力/, line: '有酸素運動（自転車こぎ等）で、長く歩ける持久力を保つ' },
  { id: 'oral', re: /むせ|飲み込|嚥下|食べ|話す|会話|発声|口/, line: '口腔体操・発声練習で、飲み込みと会話の力を保つ' },
  { id: 'social', re: /交流|仲間|友人|友達|人と|閉じこも|楽しみ|生きがい|趣味|意欲/, line: '体操や会話を通じて他の利用者と交流し、外出の意欲を保つ' },
];
// 目標に何も当てはまらなかったときに足す順
const TK_SVC_FILL = ['lower', 'trunk', 'social', 'upper', 'endur'];
export function tkSvcFromGoals(text, n = 5) {
  const t = String(text || '');
  const out = [...TK_SVC_COMMON]; const used = new Set();
  const add = (r) => { if (r && !used.has(r.id) && out.length < n) { used.add(r.id); out.push(r.line); } };
  TK_SVC_RULES.forEach((r) => { if (r.re.test(t)) add(r); });
  TK_SVC_FILL.forEach((id) => add(TK_SVC_RULES.find((r) => r.id === id)));
  return out.slice(0, n);
}
// どの目標の言葉から選んだか(画面の説明用)
export function tkSvcMatched(text) { const t = String(text || ''); return TK_SVC_RULES.filter((r) => r.re.test(t)).map((r) => r.id); }
