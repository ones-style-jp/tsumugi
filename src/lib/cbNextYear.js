// ★ 2026-12-21(本部「1 月に入るところで、送迎表はできているのに 連絡帳に次回のお迎え時間が出ない・未入力と出る」):
//   連絡帳の「次回(M月D日)」には年が無い。前は 記録の年(= 連絡帳の日付の年)や 今日の年をそのまま当てていて、
//   12 月の連絡帳の次回 1 月を「同じ年の 1 月」、先の 1 月の連絡帳(記録がまだ無い)を「今年の 1 月」として送迎表を探していた。
//   年は 連絡帳の日付(baseIso)から決める: その年の M月D日 が連絡帳の日付より前で、次の年の M月D日 のほうが近ければ 次の年。
//   (前の日付に直してある古い上書き = 数日前 は 同じ年のまま)。baseIso が読めないときだけ yearHint → 今年
export function cbNextYear(mm, dd, baseIso, yearHint) {
  const m = Number(mm), d = Number(dd);
  const bm = String(baseIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!bm || !m || !d) return Number(yearHint) || new Date().getFullYear();
  const y = Number(bm[1]);
  const base = new Date(y, Number(bm[2]) - 1, Number(bm[3])).getTime();
  const same = new Date(y, m - 1, d).getTime();
  if (same >= base) return y;
  const next = new Date(y + 1, m - 1, d).getTime();
  return (next - base) < (base - same) ? y + 1 : y;
}
// 「M月D日（曜）」→ 'YYYY-MM-DD'(読めなければ '')
export function cbNextIso(nextDateDisplay, baseIso, yearHint) {
  const m = String(nextDateDisplay || '').match(/(\d+)月(\d+)日/); if (!m) return '';
  const y = cbNextYear(+m[1], +m[2], baseIso, yearHint);
  return `${y}-${String(+m[1]).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`;
}
