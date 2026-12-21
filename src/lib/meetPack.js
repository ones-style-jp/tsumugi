// ★ 2026-12-07 trial699(本部「担当者会議を電波が無い所でも使えるように」): 会議の控え(その方の分析・記録を端末に入れておく)
//   - 作る: 電波があるうちに「会議の準備」で、その方のデータ(利用者・提供記録の全部・体力測定・モニタリング・計画書・会議記録・次回の予定に要る分)を集める
//   - 守る: 端末に置く中身は「会議の番号」(6 けた以上)から作った鍵で暗号にする(PBKDF2 → AES-GCM)。番号が無いと読めない
//   - 消す: 会議の日の翌日の終わりで自動で消す。番号を 10 回まちがえたら全部消す
//   画面・通信には触れない(IndexedDB の読み書きと計算だけ)。テスト: meetPack.test.js
export const MEET_PACK_DB = 'tsumugiMeetPack';
export const MEET_PACK_MIN_PIN = 6;
export const MEET_PACK_ITER = 150000;
const _isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 会議の日(YYYY-MM-DD)の翌日の終わり(端末の時刻)。日付が読めなければ今から 2 日
// ★ 2026-12-12 trial733(本部「『会議の日まで』だと会議の 1 日前までのように聞こえる。当日中とか他の言い方がいい」): 言い方だけ変えた。同日 本部「『翌日いっぱい』などは長い。もっと短くシンプルに」→ 当日 / 翌日 / 3日後 / 1週間後(見出しは「控えをいつまで残すか」・下に「◯月◯日の終わりに自動で消えます」)。日数の決まりは同じ
// ★ 2026-12-08 trial707: 残す期間を選べる(keepDays = 会議の日から何日後の終わりまで。0 = 会議の日・1 = 翌日(今まで)・3・7)。分からない値は 1
export const MEET_PACK_KEEPS = [{ days: 0, label: '当日' }, { days: 1, label: '翌日' }, { days: 3, label: '3日後' }, { days: 7, label: '1週間後' }];
export function meetPackExpiresAt(meetingIso, now = Date.now(), keepDays = 1) {
  const kd = MEET_PACK_KEEPS.some(k => k.days === Number(keepDays)) ? Number(keepDays) : 1;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(meetingIso || ''));
  if (!m) return now + (kd + 1) * 86400000;
  const d = new Date(+m[1], +m[2] - 1, +m[3] + kd, 23, 59, 59, 999);
  return d.getTime();
}
// 設定から、端末に持ち出さない項目を外す(パスワードの控え・鍵・本部の設定など)
const SS_DROP = ['adminAuth', 'adminDelegate', 'loginCredentials', 'apiKeys', 'externalServices', 'secrets', 'gmail', 'brevo', 'interfax', 'awsBackup', 'pushConfig', 'meetPackPin'];
export function meetPackSettings(ss) {
  const out = { ...(ss || {}) };
  SS_DROP.forEach(k => { delete out[k]; });
  if (Array.isArray(out.careManagers)) out.careManagers = out.careManagers.map(c => { if (!c || typeof c !== 'object') return c; const { businessCard, ...rest } = c; return rest; }); // 名刺の画像は持たない
  return out;
}
const _byPid = (arr, pid) => (Array.isArray(arr) ? arr : []).filter(x => x && String(x.patientId) === String(pid));
// その方の分だけを集めた「店舗データの形」(分析(個人)・担当者会議記録の画面がそのまま使える形)
export function buildMeetPackData(appData, pid, ticketRows, now = Date.now()) {
  const d = appData || {};
  const p = (d.patients || []).find(x => x && String(x.id) === String(pid));
  if (!p) throw new Error('利用者が見つかりません');
  const today = _isoDay(new Date(now)); const until = _isoDay(new Date(now + 45 * 86400000));
  const tp = {}; Object.keys(d.transportPlans || {}).forEach(k => { const day = k.slice(0, 10); if (day >= today && day <= until) tp[k] = d.transportPlans[k]; }); // 次回の予定に要る分だけ
  const ms = {}; Object.keys(d.monthlyShifts || {}).forEach(mk => { const v = (d.monthlyShifts[mk] || {})[p.id]; if (v) ms[mk] = { [p.id]: v }; });
  const fto = {}; if (d.familyTokkiOverrides && d.familyTokkiOverrides[p.id]) fto[p.id] = d.familyTokkiOverrides[p.id];
  const recs = new Map();
  _byPid(d.ticketRecords, p.id).forEach(r => { if (r && r.id != null) recs.set(String(r.id), r); });
  (Array.isArray(ticketRows) ? ticketRows : []).forEach(x => { const r = x && x.rec ? x.rec : x; if (!r || r.id == null || String(r.patientId) !== String(p.id)) return; if (x && x.deleted) { recs.delete(String(r.id)); return; } const ex = recs.get(String(r.id)); if (!ex || (Number(r._savedAt) || 0) >= (Number(ex._savedAt) || 0)) recs.set(String(r.id), r); });
  const ds = d.diarySettings || {};
  return {
    patients: [p],
    ticketRecords: [...recs.values()],
    fitnessRecords: _byPid(d.fitnessRecords, p.id),
    monitoringRecords: _byPid(d.monitoringRecords, p.id),
    tsushoKeikakuRecords: _byPid(d.tsushoKeikakuRecords, p.id),
    kinouKeikakuRecords: _byPid(d.kinouKeikakuRecords, p.id),
    undoukiRecords: _byPid(d.undoukiRecords, p.id),
    planSigns: _byPid(d.planSigns, p.id),
    transportPlans: tp, monthlyShifts: ms, familyTokkiOverrides: fto,
    systemSettings: meetPackSettings(d.systemSettings),
    diarySettings: { staff: Array.isArray(ds.staff) ? ds.staff.map(s => s && ({ id: s.id, name: s.name, role: s.role, role2: s.role2, _from: s._from, _to: s._to, _roles: s._roles })) : [] },
    storeMembers: (d.storeMembers || []).map(m => m && ({ id: m.id, name: m.name, roleLabel: m.roleLabel, isAdmin: !!m.isAdmin })),
    holidays: Array.isArray(d.holidays) ? d.holidays : [],
    // ★ trial702: この方の担当者会議の予定(記録を書くとき、開催日・時間・場所・開催理由を入れるため)。他の方の予定は入れない
    scheduleEvents: (Array.isArray(d.scheduleEvents) ? d.scheduleEvents : []).filter(e => e && e.kind !== 'memo' && e.kind !== 'task' && String(e.patientId) === String(p.id) && (e.meetWith === true || /担当者会議|担会/.test(String(e.title || '')))).map(e => ({ id: e.id, date: e.date, start: e.start || '', end: e.end || '', title: e.title, patientId: e.patientId, note: e.note || '', ...(e.meet ? { meet: e.meet } : {}), ...(e.meetWith === true ? { meetWith: true } : {}), /* ★ trial704: 契約などの予定で「担当者会議も一緒に行う」 */ ...(e.repeat ? { repeat: e.repeat } : {}) })),
  };
}

// ---- 暗号(WebCrypto) ----
const _b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const _unb64 = (s) => { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; };
async function _key(pin, salt, iter) {
  const c = globalThis.crypto.subtle;
  const base = await c.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return c.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export function meetPackPinOk(pin) { return /^\d+$/.test(String(pin || '')) && String(pin).length >= MEET_PACK_MIN_PIN && String(pin).length <= 12; }
// ★ 2026-12-08 trial708(本部「毎回同じ番号を入れるなら、店舗で 1 つ決めておきたい」): 店舗で 1 つの会議用の番号(各種設定 → ログイン・管理者が決める)。
//   決めてあれば、会議の準備のときは入れない(この番号で暗号にする)・開くときに 1 回だけ入れる。形が合わない値は「決めていない」として扱う。控えの中身には入れない(SS_DROP)
export function meetPackStorePin(ss) { const v = (ss && typeof ss === 'object' && ss.meetPackPin != null) ? String(ss.meetPackPin).trim() : ''; return meetPackPinOk(v) ? v : ''; }
// 入れた文字を番号の形に(全角の数字 → 半角・空白とハイフンを外す)
export function meetPackPinClean(v) { return String(v == null ? '' : v).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\s　\-ー－]/g, ''); }
export async function meetPackEncrypt(obj, pin, iter = MEET_PACK_ITER) {
  if (!meetPackPinOk(pin)) throw new Error(`会議の番号は ${MEET_PACK_MIN_PIN} けた以上の数字にしてください`);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)); const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const k = await _key(pin, salt, iter);
  const ct = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
  return { v: 1, iter, salt: _b64(salt), iv: _b64(iv), ct: _b64(ct) };
}
// 番号がちがうと null(例外にしない)
export async function meetPackDecrypt(blob, pin) {
  try {
    if (!blob || !blob.ct) return null;
    const k = await _key(pin, _unb64(blob.salt), Number(blob.iter) || MEET_PACK_ITER);
    const pt = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: _unb64(blob.iv) }, k, _unb64(blob.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { return null; }
}

// ---- 端末の置き場所(IndexedDB) ----
function _db() {
  return new Promise((res) => {
    try { if (typeof indexedDB === 'undefined') { res(null); return; }
      const r = indexedDB.open(MEET_PACK_DB, 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('packs', { keyPath: 'key' }); } catch {} };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
const _tx = async (mode, fn) => { const db = await _db(); if (!db) return null; return new Promise((res) => { try { const t = db.transaction('packs', mode); const st = t.objectStore('packs'); const out = fn(st); t.oncomplete = () => res(out && out.result !== undefined ? out.result : true); t.onerror = () => res(null); t.onabort = () => res(null); } catch { res(null); } }); };
// 端末に置く 1 件 = { key: '店舗:利用者', storeId, expiresAt, preparedAt, blob }(名前は暗号の中だけ。番号を入れる前の画面には件数と期限だけ出す)
export async function meetPackPut(rec) { return _tx('readwrite', st => st.put(rec)); }
export async function meetPackList() { const r = await _tx('readonly', st => st.getAll()); return Array.isArray(r) ? r : []; }
export async function meetPackDel(key) { return _tx('readwrite', st => st.delete(key)); }
export async function meetPackClear() { return _tx('readwrite', st => st.clear()); }
// 期限の過ぎた控えを消す(起動・ログイン画面・準備のたび)
export async function meetPackPurge(now = Date.now()) {
  const all = await meetPackList(); let n = 0;
  for (const r of all) { if (!r || !(Number(r.expiresAt) > now)) { await meetPackDel(r && r.key); n++; } }
  return n;
}
// 番号のまちがいの数(端末ごと)。5 回で 5 分待つ・10 回で全部消す
export function meetPackFailState(ls, now = Date.now()) {
  let o = null; try { o = JSON.parse(ls.getItem('tsuMeetPackFail') || 'null'); } catch {}
  const n = (o && Number(o.n)) || 0, at = (o && Number(o.at)) || 0;
  return { n, waitUntil: n >= 5 ? at + 5 * 60000 : 0, locked: n >= 5 && now < at + 5 * 60000 };
}
export function meetPackFailNote(ls, ok, now = Date.now()) {
  try { if (ok) { ls.removeItem('tsuMeetPackFail'); return 0; } const s = meetPackFailState(ls, now); const n = s.n + 1; ls.setItem('tsuMeetPackFail', JSON.stringify({ n, at: now })); return n; } catch { return 0; }
}
