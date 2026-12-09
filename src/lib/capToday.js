// ★ 2026-12-10 1210b / trial716・717(本部「稼働率 76% はおかしくない?」→「午前は 0〜12 時、午後は 12 時 1 分〜24 時 のように反映させれば、いつ見ても間違いなく出る」):
//   稼働率(定員ベース)の今日の分の数え方。終わった時間帯だけを数える。
//   ・午前のコマ = 12 時を過ぎてから(時が 12 以上)。ただし午前の記録(出席・振替・臨時)が 1 件も無いあいだは、まだ入れていないとみて数えない
//   ・午後のコマ = 日付が変わってから(今日のうちは数えない)
//   ・分母(営業コマ)と分子(今日の記録)を同じ決まりで数える
//   open   = 今日 営業している時間帯の並び(['AM','PM']・半日休業なら片方・休みなら [])
//   halves = 今日の出席(出席・振替・臨時)の記録それぞれの時間帯('AM' | 'PM' | '1日' | ''=分からない)
//   hour   = いまの時(0〜23)
// 今日 数える時間帯の並び([] か ['AM'])
export function capTodayCounted(open, halves, hour) {
  const op = (Array.isArray(open) ? open : []).filter(h => h === 'AM' || h === 'PM');
  if (!op.includes('AM') || !(Number(hour) >= 12)) return [];
  const seenAm = (Array.isArray(halves) ? halves : []).some(h => h !== 'PM'); // 午前・1日・分からない は午前に入ったものとみる
  return seenAm ? ['AM'] : [];
}
// 今日 分母に入れないコマの数
export function capTodayCut(open, halves, hour) {
  const op = (Array.isArray(open) ? open : []).filter(h => h === 'AM' || h === 'PM');
  return op.length - capTodayCounted(op, halves, hour).length;
}
// 今日の記録 1 件の重み(counted = capTodayCounted の結果)。1日利用は、数える時間帯の分だけ
export function capTodayWeight(half, counted) {
  const c = Array.isArray(counted) ? counted : [];
  if (half === 'AM' || half === 'PM') return c.includes(half) ? 1 : 0;
  if (half === '1日') return c.length;
  return c.includes('AM') ? 1 : 0; // 時間帯が分からない記録は午前の分とみる
}
// 休業の印('1日' | 'AM' | 'PM' | 無し)と定休日から、今日 営業している時間帯(印は休みの時間帯)
export function capOpenHalves(isClosedDow, hol) {
  if (isClosedDow || hol === '1日') return [];
  if (hol === 'AM') return ['PM'];
  if (hol === 'PM') return ['AM'];
  return ['AM', 'PM'];
}
