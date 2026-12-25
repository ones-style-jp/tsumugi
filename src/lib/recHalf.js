// ★ 2026-12-25 1225a(本部報告「月間スケジュールで きょうの午後を臨時にしたら、午前にも出ている。送迎表にも」):
//   振替・臨時の記録が、その日の どの時間帯の分か('AM' | 'PM' | '1日' | '')を 1 か所で決める。
//   月間スケジュールの「臨時」はセル(日_AM / 日_PM)にしか時間帯が無く、記録には furikaeAmpm が入らない。
//   前は 送迎表・日誌などが「記録に時間帯が無ければ午前」と読んでいたため、午後だけの臨時の方が午前にも出ていた。
//   決め方(上から):
//     1. 臨時 … 月間スケジュールのセル(来る印のある時間帯。基本利用日の時間帯も来る方として数える)
//     2. 記録の furikaeAmpm(振替の小窓・同じ日の振替で入る)
//     3. 特記の「AM分振替 / PM分振替 / 1日分振替」
//     4. 月間スケジュールのセル(振替でも)
//     5. 特記の「午前 / 午後」
//     6. 分からなければ ''(呼ぶ側の今までの決まり)
const HALVES = ['AM', 'PM', '1日'];
export const tsuShiftComing = (v) => {
  const s = v == null ? '' : String(v);
  return s === '〇' || s === '出席' || s === '臨時' || s === '振替' || s.startsWith('振');
};
// sh = その方のその月の月間スケジュール({ '25_AM': '臨時', ... })・day = 日・base = その日の基本利用('AM'|'PM'|'1日'|'')
export function tsuShiftHalf(sh, day, base) {
  const cell = (ap) => { const v = sh ? sh[`${day}_${ap}`] : undefined; if (v !== undefined && v !== null && v !== '') return v; return (base === ap || base === '1日') ? '〇' : ''; };
  const am = tsuShiftComing(cell('AM')), pm = tsuShiftComing(cell('PM'));
  return am && pm ? '1日' : am ? 'AM' : pm ? 'PM' : '';
}
export function tsuRecHalfOf(rec, sh, day, base) {
  if (!rec) return '';
  const st = rec.status;
  const fa = HALVES.includes(rec.furikaeAmpm) ? rec.furikaeAmpm : '';
  const tk = typeof rec.tokki === 'string' ? rec.tokki : '';
  const shH = tsuShiftHalf(sh, day, base);
  if (st === '臨時' && shH) return shH;
  if (fa) return fa;
  if (tk.includes('1日分振替')) return '1日';
  if (tk.includes('AM分振替')) return 'AM';
  if (tk.includes('PM分振替')) return 'PM';
  if (shH) return shH;
  if (/午後/.test(tk)) return 'PM';
  if (/午前/.test(tk)) return 'AM';
  return '';
}
