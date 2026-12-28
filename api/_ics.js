// つむぎ: カレンダーを iPhone・Google のカレンダーに出す(★ 2026-12-12 trial735)。文(ICS)の組み立てだけ・通信なし(テストできる形)
//   出すもの: カレンダーの予定とタスク(繰り返しも 1 回ずつ)。出さないもの: 申し送り(kind:'memo')・「管理者だけ」(adminOnly)・済みのタスク
//   期間: 今日の CAL_PAST_DAYS 日前 〜 CAL_AHEAD_DAYS 日先。masked=true(店舗でつむぎが CAL_MASK_DAYS 日開かれていない)は ラベルだけ(題名・利用者名を出さない)
//   繰り返しの判定は通知と同じ(api/_push_plan.js occursOn = 画面の tsuOccursOn と同じ決まり)
//   ★ 2026-12-12 trial737(本部「管理者は管理者のタスクも出てほしい」「つむぎの色分けに合わせたい」):
//     opt.admin=true は「管理者だけ」も出す(管理者用の URL)。opt.only は 1 つのラベルだけ('#色')・タスクだけ('task')・ラベルに無い色の予定だけ('rest')。
//     iPhone・Google は 1 つのカレンダーに 1 色なので、色分けは ラベルごとに別のカレンダーとして出す
import { occursOn, isTask, taskDoneOn, labelOf, evText, JST_OFF, isoOfJst, DEFAULT_LABELS } from './_push_plan.js';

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

// ★ 2026-12-13 trial744(本部「メモに書いたものも iPhone・Google のカレンダーに。つむぎで設定した内容は全部 そっちでも」「URL はそのまま押せるように」):
//   説明の欄(DESCRIPTION)に 担当者会議の場所と開催理由・タスクのチェック項目・メモ を入れる。メモ・題名の中の最初の URL は URL の欄にも(iPhone・Mac は押せる欄になる)。
//   伏せているとき(masked)は どれも出さない。利用者の住所・電話は つむぎの予定に持っていないので出ない(メモに書いた文字はそのまま出る)
export const CAL_DESC_MAX = 2000;
const URL_RE = /https?:\/\/[^\s<>"'　、。」）]+/;
export const calUrlOf = (e) => { const m = (String((e && e.note) || '') + '\n' + String((e && e.title) || '')).match(URL_RE); if (!m) return ''; const u = m[0].replace(/[.,;:!?)\]]+$/, ''); return /^https?:\/\/[^/]+/.test(u) ? u.slice(0, 500) : ''; };
const meetHit = (e) => !!e && !isTask(e) && (e.meetWith === true || /担当者会議|担会/.test(String(e.title || '')));
const CARE_REASON = /介護認定の更新|区分変更/;
export const calMeetOf = (e) => { if (!meetHit(e)) return { loc: '', reason: '', also: false }; const mt = (e && e.meet) || {};
  const loc = mt.locationType === 'その他' ? String(mt.locationOther || 'その他') : String(mt.locationType || '');
  const t = mt.reasonType && mt.reasonType !== 'その他' ? String(mt.reasonType) : ''; const cl = (CARE_REASON.test(t) && (mt.careBefore || mt.careAfter)) ? `（${mt.careBefore || '　'}→${mt.careAfter || '　'}）` : '';
  const reason = [t + cl, String(mt.reasonNote || '').trim()].filter(Boolean).join(' ') || (mt.reasonType === 'その他' ? 'その他' : '');
  return { loc: loc.replace(/\s+/g, ' ').trim().slice(0, 60), reason: reason.slice(0, 200), also: e.meetWith === true && !/担当者会議|担会/.test(String(e.title || '')) }; };
export function calDescOf(e) {
  const L = []; const mt = calMeetOf(e);
  if (mt.also) L.push('担当者会議も行います'); if (mt.loc) L.push(`場所：${mt.loc}`); if (mt.reason) L.push(`開催理由：${mt.reason}`);
  if (isTask(e)) (Array.isArray(e.checklist) ? e.checklist : []).forEach(c => { const t = String((c && c.text) || '').replace(/\s+/g, ' ').trim(); if (t) L.push(`・${t.slice(0, 80)}`); });
  const note = String((e && e.note) || '').replace(/\r\n?/g, '\n').trim();
  if (note) { if (L.length) L.push(''); L.push(note); }
  const out = L.join('\n'); return out.length > CAL_DESC_MAX ? out.slice(0, CAL_DESC_MAX - 1) + '…' : out;
}

// 画面のラベルの色(店舗で決めていればそれ・無ければ既定)
export const calLabelsOf = (colorLabels) => { const own = (Array.isArray(colorLabels) ? colorLabels : []).filter(x => x && x.color); return (own.length ? own : DEFAULT_LABELS).map(x => ({ color: String(x.color).toLowerCase(), label: String(x.label || '予定').slice(0, 20) })); };
const colorOf = (e) => String((e && e.color) || '').toLowerCase();
// only: '' | 'task' | 'rest' | '#rrggbb'
const onlyOk = (e, only, labels) => { if (!only) return true; if (only === 'task') return isTask(e); if (isTask(e)) return false; if (only === 'rest') return !labels.some(l => l.color === colorOf(e)); return colorOf(e) === String(only).toLowerCase(); };
// 期間の中の 1 回ずつ。{ e, day, endDay, allDay, startMin, endMin }
export function calItems({ events, closedDays, holidays, colorLabels }, nowMs, opt) {
  const o = opt || {}; const past = o.past == null ? CAL_PAST_DAYS : o.past; const ahead = o.ahead == null ? CAL_AHEAD_DAYS : o.ahead;
  const today = isoOfJst(new Date(nowMs + JST_OFF)); const from = isoAdd(today, -past), to = isoAdd(today, ahead);
  const ctx = { closedDays: Array.isArray(closedDays) ? closedDays : [0], holidays: Array.isArray(holidays) ? holidays : [] };
  const labels = calLabelsOf(colorLabels); const only = o.only || '';
  const all = (Array.isArray(events) ? events : []).filter(e => e && e.id != null && ISO.test(String(e.date || '')) && e.kind !== 'memo' && !(isTask(e) && e.noDate === true) /* ★ trial849: 期日を決めていないタスクは 日が無いので出さない */ && (e.adminOnly !== true || o.admin === true) && !e._deleted && onlyOk(e, only, labels));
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
  const only = o.only || ''; const labels = calLabelsOf(d && d.colorLabels);
  const part = only === 'task' ? 'タスク' : only === 'rest' ? 'ほかの予定' : only ? ((labels.find(l => l.color === String(only).toLowerCase()) || {}).label || '予定') : (o.admin === true ? '管理者' : '');
  const name = 'つむぎ' + (part ? ' ' + part : '') + (d && d.storeName ? `（${String(d.storeName).replace(/\s+/g, ' ').trim().slice(0, 30)}）` : '');
  const hex = /^#[0-9a-f]{6}$/i.test(only) ? String(only).toUpperCase() : '';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tsumugi//calendar//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc(name), 'X-WR-TIMEZONE:Asia/Tokyo', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M', ...(hex ? ['X-APPLE-CALENDAR-COLOR:' + hex] : []), // ★ trial737: 読みに来る間の目安を 1 時間 → 15 分(決めるのは各アプリ)
    'X-WR-CALDESC:' + icsEsc(masked ? `つむぎが ${CAL_MASK_DAYS} 日間開かれていないため、題名と名前を伏せています。つむぎを開くと元に戻ります。` : 'つむぎのカレンダーの予定とタスクです（メモも入ります）。直すときは つむぎ で直してください。')];
  calItems(d || {}, nowMs, o).forEach(it => {
    const e = it.e; const task = isTask(e);
    const sum = masked ? (task ? 'タスク' : labelOf(e, d.colorLabels)) : evText(e, d.colorLabels, d.names);
    L.push('BEGIN:VEVENT', `UID:tsu-${uidSafe(e.id)}-${ymd(it.day)}@tsumugi`, 'DTSTAMP:' + stamp);
    if (it.allDay) L.push('DTSTART;VALUE=DATE:' + ymd(it.day), 'DTEND;VALUE=DATE:' + ymd(isoAdd(it.endDay, 1)));
    else L.push('DTSTART:' + jstStamp(it.day, it.startMin), 'DTEND:' + jstStamp(it.endDay, it.endMin));
    L.push('SUMMARY:' + icsEsc(sum));
    if (!masked) { // ★ trial744: メモ・場所・URL(伏せているときは出さない)
      const desc = calDescOf(e); if (desc) L.push('DESCRIPTION:' + icsEsc(desc));
      const loc = calMeetOf(e).loc; if (loc) L.push('LOCATION:' + icsEsc(loc));
      const url = calUrlOf(e); if (url) L.push('URL:' + url);
    }
    L.push('TRANSP:' + (it.allDay ? 'TRANSPARENT' : 'OPAQUE'), 'END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

// ★ 2026-12-15 試験版 trial755(12/13 の案に 12/15 本部「お願いします」): iPhone・iPad・Mac に 色分けのカレンダーを 1 回でまとめて入れる「構成プロファイル」(.mobileconfig)
//   中身は 照会カレンダー(com.apple.subscribedcalendar.account)を ラベルの数(+タスク・ほかの予定)だけ。URL は 画面の「入れる」と同じ(鍵は変えない)。
//   署名はしない(入れるときに「未署名」と出る)。同じ店舗・同じ鍵なら 識別子と UUID が同じ → 入れ直すと置きかわる(2 つにならない)。色は端末のカレンダーで選ぶ(照会カレンダーには色の欄が無い)。
// 色分けの組: 画面のラベル + タスク + ラベルに無い色の予定(あるときだけ)。events は「管理者だけ」を数えるかどうか admin で分ける
export function calPartsOf(d, admin) {
  const labels = calLabelsOf(d && d.colorLabels); const lc = new Set(labels.map(l => l.color));
  const hasRest = ((d && d.events) || []).some(e => e && e.kind !== 'memo' && !isTask(e) && !e._deleted && (e.adminOnly !== true || admin === true) && !lc.has(colorOf(e)));
  return [...labels.map(l => ({ tok: 'c' + l.color.slice(1), label: l.label })), { tok: 'task', label: 'タスク' }, ...(hasRest ? [{ tok: 'rest', label: 'ほかの予定' }] : [])];
}
// 全体の URL(…/<鍵>.ics か …/<鍵>/a<番号>.ics)に 色分けの指定を足す(画面の tsuCalPart と同じ)
export const calPartUrl = (url, tok) => { const u = String(url || ''); return /\/cal\/[^/]+\/[^/]+\/[^/]+$/.test(u) ? u.replace(/\.ics$/, '.' + tok + '.ics') : u.replace(/\.ics$/, '/' + tok + '.ics'); };
const xmlEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const uuidOf = (seed) => { let h = 0x811c9dc5; const hx = []; for (let r = 0; r < 4; r++) { let x = h ^ (r * 0x9e3779b1); for (const ch of String(seed) + '|' + r) { x ^= ch.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; } hx.push(x.toString(16).padStart(8, '0')); } const s = hx.join(''); return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-8${s.slice(17, 20)}-${s.slice(20, 32)}`.toUpperCase(); };
// o = { url(全体の URL), storeId, storeName, admin, seed(UUID のもと・鍵を含めない値でもよい), parts(calPartsOf の結果) }
export function buildProfile(o) {
  const store = String((o && o.storeName) || '').replace(/\s+/g, ' ').trim().slice(0, 30); const sid = String((o && o.storeId) || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
  const admin = !!(o && o.admin); const base = `jp.co.ones-style.tsumugi.cal.${sid}${admin ? '.adm' : ''}`; const seed = String((o && o.seed) || base);
  const parts = Array.isArray(o && o.parts) ? o.parts : [];
  const d = (k, t, v) => `<key>${k}</key><${t}>${xmlEsc(v)}</${t}>`;
  const sub = parts.map(p => ['<dict>',
    d('PayloadType', 'string', 'com.apple.subscribedcalendar.account'), d('PayloadVersion', 'integer', 1),
    d('PayloadIdentifier', 'string', `${base}.${p.tok}`), d('PayloadUUID', 'string', uuidOf(seed + '|' + p.tok)),
    d('PayloadDisplayName', 'string', `つむぎ ${p.label}`),
    d('SubCalAccountDescription', 'string', `つむぎ ${p.label}${store ? `（${store}）` : ''}`),
    d('SubCalAccountHostName', 'string', calPartUrl(o.url, p.tok)), '<key>SubCalAccountUseSSL</key><true/>',
    '</dict>'].join(''));
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    `<key>PayloadContent</key><array>${sub.join('')}</array>`,
    d('PayloadDisplayName', 'string', `つむぎのカレンダー${admin ? '（管理者用）' : ''}${store ? `（${store}）` : ''}`),
    d('PayloadDescription', 'string', `つむぎのカレンダーを、色分けした ${parts.length} 個のカレンダーとして入れます。つむぎから端末への一方通行です。いらなくなったら 設定 → 一般 → VPN とデバイス管理 から削除できます。`),
    d('PayloadOrganization', 'string', 'つむぎ'),
    d('PayloadIdentifier', 'string', base), d('PayloadUUID', 'string', uuidOf(seed)),
    d('PayloadType', 'string', 'Configuration'), d('PayloadVersion', 'integer', 1),
    '<key>PayloadRemovalDisallowed</key><false/>',
    '</dict></plist>', ''].join('\n');
}
