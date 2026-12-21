// ★ 2026-12-21(本部「退所して 2 年・5 年で自動削除を設定している方は、消える前に ひとこと知らせがあるとよい」):
//   退所後の自動削除(利用終了日 + 2 年 / 5 年。アプリを開いたときに消す)の「いつ消えるか」と「もうすぐ消える方」を 1 か所で。
//   消す側(App.jsx の起動時の処理)と同じ決まり: 年数は 2 か 5 だけ・終了日の年は 2020 〜 今年 だけ(日付の入力まちがいで消さない)
export const AUTO_DELETE_LEAD_DAYS = 30; // 何日前から知らせるか
const _pad = (n) => String(n).padStart(2, '0');
export function autoDeleteYearsOf(p) {
  const ay = Number(p && (p.autoDeleteYears != null ? p.autoDeleteYears : (p.autoDeleteAfter5Years ? 5 : 0)));
  return (ay === 2 || ay === 5) ? ay : 0;
}
// 消える日(その日以降に開いたときに消える)。決められないときは ''
export function autoDeleteIsoOf(p, todayIso) {
  const ay = autoDeleteYearsOf(p); if (!ay) return '';
  const m = String((p && p.endDate) || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!m) return '';
  const ty = Number(String(todayIso || '').slice(0, 4)) || new Date().getFullYear();
  const ey = Number(m[1]); if (ey < 2020 || ey > ty) return '';
  const d = new Date(ey + ay, Number(m[2]) - 1, Number(m[3]));
  return `${d.getFullYear()}-${_pad(d.getMonth() + 1)}-${_pad(d.getDate())}`;
}
export function daysBetweenIso(fromIso, toIso) {
  const a = String(fromIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), b = String(toIso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!a || !b) return null;
  return Math.round((new Date(+b[1], +b[2] - 1, +b[3]).getTime() - new Date(+a[1], +a[2] - 1, +a[3]).getTime()) / 86400000);
}
// もうすぐ消える方(近い順)。daysLeft が 0 以下 = 次に開いたときに消える
export function autoDeleteSoon(patients, todayIso, leadDays) {
  const lead = leadDays == null ? AUTO_DELETE_LEAD_DAYS : Number(leadDays);
  const out = [];
  (Array.isArray(patients) ? patients : []).forEach(p => {
    if (!p) return;
    const delIso = autoDeleteIsoOf(p, todayIso); if (!delIso) return;
    const daysLeft = daysBetweenIso(todayIso, delIso); if (daysLeft == null || daysLeft > lead) return;
    out.push({ id: p.id, name: p.name || '', endDate: String(p.endDate).slice(0, 10), years: autoDeleteYearsOf(p), delIso, daysLeft });
  });
  return out.sort((a, b) => a.daysLeft - b.daysLeft || String(a.name).localeCompare(String(b.name), 'ja'));
}
