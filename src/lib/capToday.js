// ★ 2026-12-10 1210b / trial716(本部「稼働率 76% はおかしくない?」): 稼働率(定員ベース)の今日の分の数え方。
//   今日の営業コマ(午前・午後)は、提供記録(出席・振替・臨時)が 1 件でも入った時間帯だけ分母に入れる。
//   朝いちばんや午後の記録の前に、まだ何も入っていない今日のコマが分母に入り、稼働率が低く出ていた。
//   open  = 今日 営業している時間帯の並び(['AM','PM']・半日休業なら片方・休みなら [])
//   halves = 今日の出席(出席・振替・臨時)の記録それぞれの時間帯('AM' | 'PM' | '1日' | ''=分からない)
//   返り値 = 分母から外すコマの数(0〜open の数)。分からない時間帯の記録は両方の時間帯に入ったものとみる(高く出さない側)
export function capTodayCut(open, halves) {
  const op = (Array.isArray(open) ? open : []).filter(h => h === 'AM' || h === 'PM');
  if (!op.length) return 0;
  const seen = new Set();
  (Array.isArray(halves) ? halves : []).forEach(h => { if (h === 'AM' || h === 'PM') seen.add(h); else { seen.add('AM'); seen.add('PM'); } });
  return op.filter(h => !seen.has(h)).length;
}
// 休業の印('1日' | 'AM' | 'PM' | 無し)と定休日から、今日 営業している時間帯
export function capOpenHalves(isClosedDow, hol) {
  if (isClosedDow || hol === '1日') return [];
  if (hol === 'AM') return ['PM'];
  if (hol === 'PM') return ['AM'];
  return ['AM', 'PM'];
}
