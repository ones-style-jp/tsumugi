// つむぎ: カレンダーを iPhone・Google のカレンダーに出す(★ 2026-12-12 trial735)。文(ICS)の組み立てだけ・通信なし(テストできる形)
//   出すもの: カレンダーの予定とタスク(繰り返しも 1 回ずつ)。出さないもの: 申し送り(kind:'memo')・「管理者だけ」(adminOnly)・済みのタスク
//   期間: 今日の CAL_PAST_DAYS 日前 〜 CAL_AHEAD_DAYS 日先。masked=true(店舗でつむぎが CAL_MASK_DAYS 日開かれていない)は ラベルだけ(題名・利用者名を出さない)
//   繰り返しの判定は通知と同じ(api/_push_plan.js occursOn = 画面の tsuOccursOn と同じ決まり)
import { occursOn, isTask, taskDoneOn, labelOf, evText, JST_OFF, isoOfJst } from './_push_plan.js';

export const CAL_PAST_DAYS = 31;
export const CAL_AHEAD_DAYS = 92;
export const CAL_MASK_DAYS = 14;
const pad2 = (n) => String(n).padStart(2, '0');
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isoAdd = (dstr, n) => { const [y, m, d] = dstr.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`; };
const dayDiff = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000); };
const minOf = (s) => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})/); if (!m) return null; const v = (+m[1]) * 60 + (+m[2]); return (v >= 0 && v < 24 * 60) ? v : null; };
const ymd = (iso) => iso.replace(/-/g, '');
const utcStamp = (ms) => { const t = new Date(ms); return `${t.getUTCFullYear()}${pad2(t.getUTCMonth() + 1)}${pad2(t.getUTCDate())}T${pad2(t.getUTCHours())}${pad2(t.getUTCMinutes())}${pad2(t.getUTCSeconds())}Z`; };
// 日本時間の 日付 + 分 → UTC の文字
const jstStamp = (iso, min) => { const [y, m, d] = iso.split('-').map(Number); return utcStamp(Date.UTC(y, m - 1, d, 0, min) - JST_OFF); };
export const icsEsc = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// 1 行は 75 バイトまで(超えたら 改行 + 空白 で折る)。日本語の 1 文字を途中で切らない
export function icsFold(line) {
  const out = []; let cur = '', n = 0;
  for (const ch of String(line)) { const b = Buffer.byteLength(ch, 'utf8'); const lim = out.length ? 74 : 75; if (n + b > lim) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}
const uidSafe = (s) => String(s).replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 80);

// 期間の中の 1 回ずつ。{ e, day, endDay, allDay, startMin, endMin }
export function calItems({ events, closedDays, holidays }, nowMs, opt) {
  const o = opt || {}; const past = o.past == null ? CAL_PAST_DAYS : o.past; const ahead = o.ahead == null ? CAL_AHEAD_DAYS : o.ahead;
  const today = isoOfJst(new Date(nowMs + JST_OFF)); const from = isoAdd(today, -past), to = isoAdd(today, ahead);
  const ctx = { closedDays: Array.isArray(closedDays) ? closedDays : [0], holidays: Array.isArray(holidays) ? holidays : [] };
  const all = (Array.isArray(events) ? events : []).filter(e => e && e.id != null && ISO.test(String(e.date || '')) && e.kind !== 'memo' && e.adminOnly !== true && !e._deleted);
  const days = []; for (let d = from; d <= to; d = isoAdd(d, 1)) days.push(d);
  const out = [];
  const put = (e, day) => {
    if (isTask(e)) { if (taskDoneOn(e, day)) return; out.push({ e, day, endDay: day, allDay: true }); return; }
    const span = (ISO.test(String(e.endDate || '')) && e.endDate > e.date) ? Math.min(60, dayDiff(e.date, e.endDate)) : 0;
    const endDay = span ? isoAdd(day, span) : day; const s = minOf(e.start);
    if (s == null) { out.push({ e, day, endDay, allDay: true }); return; }
    let en = minOf(e.end); let eDay = endDay;
    if (en == null) { en = s + 60; if (en >= 24 * 60) { en = 24 * 60 - 1; } } // 終わりの時刻が無い予定は 1 時間ぶん
    else if (!span && en <= s) { en = Math.min(24 * 60 - 1, s + 60); }
    out.push({ e, day, endDay: eDay, allDay: false, startMin: s, endMin: en });
  };
  all.forEach(e => {
    const rep = e.repeat && e.repeat !== 'none';
    if (!rep) { if (e.date >= from && e.date <= to && occursOn(e, e.date, ctx)) put(e, e.date); return; }
    if (e.date > to || (e.repeatUntil && e.repeatUntil < from)) return;
    days.forEach(d => { if (occursOn(e, d, ctx)) put(e, d); });
  });
  out.sort((a, b) => (a.day + pad2(Math.floor((a.startMin == null ? -1 : a.startMin) / 60) + 1)).localeCompare(b.day + pad2(Math.floor((b.startMin == null ? -1 : b.startMin) / 60) + 1)) || String(a.e.id).localeCompare(String(b.e.id)));
  return out;
}

// ICS の全文。d = { events, colorLabels, closedDays, holidays, names, storeName }・opt = { masked, past, ahead }
export function buildIcs(d, nowMs, opt) {
  const o = opt || {}; const masked = o.masked === true; const stamp = utcStamp(nowMs);
  const name = 'つむぎ' + (d && d.storeName ? `（${String(d.storeName).replace(/\s+/g, ' ').trim().slice(0, 30)}）` : '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tsumugi//calendar//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc(name), 'X-WR-TIMEZONE:Asia/Tokyo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    'X-WR-CALDESC:' + icsEsc(masked ? `つむぎが ${CAL_MASK_DAYS} 日間開かれていないため、題名と名前を伏せています。つむぎを開くと元に戻ります。` : 'つむぎのカレンダーの予定とタスクです。直すときは つむぎ で直してください。')];
  calItems(d || {}, nowMs, o).forEach(it => {
    const e = it.e; const task = isTask(e);
    const sum = masked ? (task ? 'タスク' : labelOf(e, d.colorLabels)) : evText(e, d.colorLabels, d.names);
    L.push('BEGIN:VEVENT', `UID:tsu-${uidSafe(e.id)}-${ymd(it.day)}@tsumugi`, 'DTSTAMP:' + stamp);
    if (it.allDay) L.push('DTSTART;VALUE=DATE:' + ymd(it.day), 'DTEND;VALUE=DATE:' + ymd(isoAdd(it.endDay, 1)));
    else L.push('DTSTART:' + jstStamp(it.day, it.startMin), 'DTEND:' + jstStamp(it.endDay, it.endMin));
    L.push('SUMMARY:' + icsEsc(sum), 'TRANSP:' + (it.allDay ? 'TRANSPARENT' : 'OPAQUE'), 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}
