// Supabase クライアント (Phase 1: 家族認証のみ)
// 環境変数が設定されていない場合は null を返し、呼び出し側で localStorage フォールバック
import { createClient } from '@supabase/supabase-js';
import { sameStateIgnoringMeta, mergeTpTelDone, mergeTaskDone, pickHolidays, pushEmptyGuard, pushShrinkGuard, mergeSalesRecords, mergeStoreMembers, mergeFamilyTokkiOverrides, mergeNoticeReads, mergeObjKeys, pickObjNewer, cmCardsPreferStored } from './logic.js';
import { portalMergePatientFromFamily, portalAppendDocUpdate, portalMergeFaceSheetFromCM, portalMergePatientDocsFromCM, portalMarkDocUpdatesRead, PATIENT_TEXT_FL, mergeEmergencyContacts, histDedup, FAMILY_CONTACT_FL, PATIENT_FIELDLEVEL_KEYS, schedHistTs } from './portalLogic.js'; // ★ 2026-10-18 データ保護: ポータルの書き込み計算(サーバー /api/portal と共通)
import { mergeAsmtRecs } from './asmtRecs.js'; // ★ 2026-12-19 trial778: アセスメントの保存した回
import { recYearOf } from './mdYear.js'; // ★ 2026-12-25: 同期の重なり判定で 年の無い古い記録の年
import { msPickPid } from './msMerge.js'; // ★ 2026-12-02 1202b: 月間の予定の消した行を戻さない
import { tsuDeviceSigOf, tsuWhoHash, deviceNameSameGuess, tsuDeviceAutoLabel, deviceNamePick } from './deviceSame.js'; // ★ 2026-12-08 trial703: 同じ端末の別のブラウザを見分ける手がかり

const url = import.meta.env.VITE_SUPABASE_URL || '';
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// ★ 2026-10-17 データ保護(段階1): 職員ログインでサーバーが発行する Supabase の証(JWT・24時間)を、全アクセス(読み書き・リアルタイム・写真)に添える。
//   証が無いときは従来どおり公開キー(anon)。段階3で RLS をかけると、証が無い・別の店の証では行が返らなくなる
const SB_JWT_KEY = 'tsumugiSbJwt';
let _sbJwt = null, _sbJwtExp = 0;
try { const raw = sessionStorage.getItem(SB_JWT_KEY); if (raw) { const o = JSON.parse(raw); if (o && o.token && Number(o.exp) > Date.now() + 60 * 1000) { _sbJwt = o.token; _sbJwtExp = Number(o.exp); } } } catch {}
export const setSbAccessToken = (token, exp) => { _sbJwt = token || null; _sbJwtExp = token ? (Number(exp) || (Date.now() + 23 * 60 * 60 * 1000)) : 0;
  try { if (token) sessionStorage.setItem(SB_JWT_KEY, JSON.stringify({ token, exp: _sbJwtExp })); else sessionStorage.removeItem(SB_JWT_KEY); } catch {}
  try { if (supabase && supabase.realtime) supabase.realtime.setAuth(token || key); } catch {} };
export const getSbAccessState = () => ({ has: !!_sbJwt, exp: _sbJwtExp });
export const supabase = (url && key) ? createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  accessToken: async () => (_sbJwt && _sbJwtExp > Date.now() ? _sbJwt : null), // null → 公開キー(anon)
}) : null;

export const isSupabaseEnabled = !!supabase;

// =========================================================
// ★ 同期用の単調時計 (Lamport clock)
//   同期のマージは全て「_savedAt / _fieldTs が新しい方を採用」で決めている。 ところが各端末の
//   Date.now() は端末の時計そのもので、PC と iPad で数十秒〜数分ズレることがある。
//   時計が遅れている端末は、進んでいる端末が書いた値に「永久に勝てない」→ 入力しても保存が
//   マージで捨てられ、画面上は同期が止まったように見え、再読み込みで入力が消える。
//   → クラウドに最大時刻(__clock)を1つ持たせ、読むたびに自分の時計をそれ以上へ進める。
//     これで「クラウドで見た最新より必ず新しい」時刻を刻めるので、時計ズレでは負けなくなる。
// ★ 同期の健全性。 「保存したのにクラウドへ届いていない」状態が画面に出ないまま続くのを防ぐ。
//   lastOkAt: 最後にクラウド保存が成功した時刻 / lastFailAt: 最後に失敗した時刻
export const syncHealth = { lastOkAt: 0, lastFailAt: 0, lastError: '' };

// ★ 同期の診断ログ (直近120件のリングバッファ)。 iPad ではコンソールが見られないため localStorage に残し、
//   ?syncdebug=1 で開いた時に画面から確認できるようにする。 原因調査用で通常運用には影響しない。
const _SYNCLOG_KEY = 'tsumugiSyncLog';
export function syncLog(ev, detail) {
  try {
    const arr = JSON.parse(localStorage.getItem(_SYNCLOG_KEY) || '[]');
    // ★ 端末のローカル時刻 + 連番。 連番が増えていれば「動いているが時計がずれている」、
    //   増えていなければ「本当に止まっている」と一目で区別できる。
    const d = new Date();
    const hh = String(d.getHours()).padStart(2,'0'), mm = String(d.getMinutes()).padStart(2,'0'), ss = String(d.getSeconds()).padStart(2,'0');
    arr.push({ t: `${hh}:${mm}:${ss}`, n: (arr.length ? (Number(arr[arr.length-1].n)||0) + 1 : 1), ev, d: detail || null });
    _perfNote(ev, detail || {}); // ★ trial656
    _impNote(ev, detail); // ★ 2026-12-04 失敗の記録は別に残す
    try {
      localStorage.setItem(_SYNCLOG_KEY, JSON.stringify(arr.slice(-120)));
    } catch {
      // ★ 容量超過(QuotaExceeded)でもログを止めない(2026-09-07): 20件へ切り詰めて再試行。
      //   これが無いと容量超過の端末はログが凍結し、遠隔診断(diag行)が古いままになる。
      try { localStorage.setItem(_SYNCLOG_KEY, JSON.stringify(arr.slice(-20))); } catch {}
    }
  } catch {}
}
export function getSyncLog() { try { return JSON.parse(localStorage.getItem(_SYNCLOG_KEY) || '[]'); } catch { return []; } }
// ★ 2026-12-04(扇橋店 12/3 午前の iPad の調べ): ふつうの記録は末尾 20 件しか送らず、失敗の記録が「alive」などで数分で流れて、
//   あとから原因が分からなかった。失敗・容量・止まりの記録だけを日付つきで別に 40 件残し、診断(diag)に imp として載せる(名前や中身は入らない)
const _SYNCIMP_KEY = 'tsumugiSyncImp_v1';
const _IMP_RE = /fail|error|timeout|give-up|quota|stall|reject|denied|pend|stale|meet-offline|push-lag|vv-stuck|vv-bad/; // ★ 2026-12-11: 壊れた数字(高さ −62 など)を返す端末の記録(vv-bad)も残す // ★ 2026-12-09: スマホで固定の帯がずれた記録(vv-stuck)も残す // ★ 2026-12-08: 通知が遅れて届いた記録も残す // ★ trial700: 会議の控えの出し入れも残す
let _impMem = null;
function _impNote(ev, detail) {
  try {
    if (!_IMP_RE.test(String(ev))) return;
    if (!_impMem) { try { _impMem = JSON.parse(localStorage.getItem(_SYNCIMP_KEY) || '[]'); } catch { _impMem = []; } if (!Array.isArray(_impMem)) _impMem = []; }
    const x = new Date(); const p2 = (v) => String(v).padStart(2, '0');
    let d = ''; try { d = detail ? JSON.stringify(detail).slice(0, 120) : ''; } catch { d = ''; }
    _impMem.push({ t: `${x.getMonth() + 1}/${x.getDate()} ${p2(x.getHours())}:${p2(x.getMinutes())}:${p2(x.getSeconds())}`, ev, ...(d ? { d } : {}) });
    _impMem = _impMem.slice(-40);
    try { localStorage.setItem(_SYNCIMP_KEY, JSON.stringify(_impMem)); } catch {}
  } catch {}
}
export function getSyncImpLog() { if (_impMem) return _impMem.slice(); try { const a = JSON.parse(localStorage.getItem(_SYNCIMP_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
// ★ 2026-11-27 trial656(扇橋 iPad「保存・更新が重い」の調べ): かかった時間のまとめ(その日と、その前に使った日)。
//   ふつうの記録は末尾 20 件しか送らず「alive」で流れてしまうので、保存・取り込み・更新・起動の時間だけを回数/合計/最大/直近で別に残す。数字だけ(名前や中身は入らない)
const _PERF_KEY = 'tsumugiPerfSum';
function _perfNote(ev, d) {
  try {
    if (ev !== 'push-time' && ev !== 'push-gz' && ev !== 'pull-full' && ev !== 'upd-time' && ev !== 'boot-perf' && ev !== 'push-timeout' && ev !== 'push-give-up' && ev !== 'persist-quota' && ev !== 'persist-fail' && ev !== 'cas-conflict') return;
    const x = new Date(); const day = `${x.getMonth() + 1}/${x.getDate()}`;
    let p = null; try { p = JSON.parse(localStorage.getItem(_PERF_KEY) || 'null'); } catch {}
    if (!p || typeof p !== 'object') p = { day };
    if (p.day !== day) { const prev = { ...p }; delete prev.prev; p = { day, prev }; }
    const add = (k, ms) => { const v = Math.round(Number(ms)); if (!(v >= 0)) return; const s = p[k] || { n: 0, sum: 0, max: 0, last: 0 }; s.n++; s.sum += v; if (v > s.max) s.max = v; s.last = v; p[k] = s; };
    const cnt = (k) => { p[k] = (Number(p[k]) || 0) + 1; };
    if (ev === 'push-time') { add('push', d.pushMs); if (d.pullMs) add('prePull', d.pullMs); if (d.ok !== 1) cnt('pushNg'); }
    else if (ev === 'push-gz') { add('zip', d.zipMs); add('send', d.sendMs); p.rawKB = Math.round((Number(d.raw) || 0) / 1024); p.gzKB = Math.round((Number(d.gz) || 0) / 1024); }
    else if (ev === 'pull-full') { if (d.ms == null) return; add('pull', d.ms); }
    else if (ev === 'upd-time') { p.upd = { ...d, at: `${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}` }; }
    else if (ev === 'boot-perf') { p.boot = { ...d, at: `${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}` }; cnt('boots'); }
    else if (ev === 'push-timeout') cnt('timeout');
    else if (ev === 'push-give-up') cnt('giveUp');
    else if (ev === 'cas-conflict') cnt('conflict');
    else cnt('quota');
    localStorage.setItem(_PERF_KEY, JSON.stringify(p));
  } catch {}
}
export function getPerfSum() { try { const p = JSON.parse(localStorage.getItem(_PERF_KEY) || 'null'); return (p && typeof p === 'object') ? p : null; } catch { return null; } }
export function clearSyncLog() { try { localStorage.removeItem(_SYNCLOG_KEY); } catch {} }
// ★ 同期診断のクラウド送信(2026-09-06 扇橋「保存が届かない」調査用): syncLog の末尾を
//   app_state の別行(diag_<店舗ID>)へベストエフォートで送る。本体データとは完全に別行のため、
//   失敗しても通常の保存・同期には一切影響しない。deviceTag は「端末名|アプリ版」。
// =========================================================
// ★ 2026-10-18 データ保護(段階3.5): ポータル(ご家族・ケアマネ)のサーバー経由化
//   ログイン/登録でサーバーが「ポータルの証」(署名付き・30日)を発行。以後の読み書きは /api/portal に証を添えて行い、
//   サーバーは「その利用者の分だけ」を返す。サーバーが無い環境(開発)では従来の直接アクセスに戻る(e.noServer)。
// =========================================================
const PORTAL_TOKEN_KEY = 'tsumugiPortalToken';
let _portalToken = (() => { try { return sessionStorage.getItem(PORTAL_TOKEN_KEY) || localStorage.getItem(PORTAL_TOKEN_KEY) || null; } catch { return null; } })();
export function setPortalToken(tok) {
  _portalToken = tok || null;
  try { if (tok) { sessionStorage.setItem(PORTAL_TOKEN_KEY, tok); try { localStorage.setItem(PORTAL_TOKEN_KEY, tok); } catch {} } else { sessionStorage.removeItem(PORTAL_TOKEN_KEY); try { localStorage.removeItem(PORTAL_TOKEN_KEY); } catch {} } } catch {}
}
export const hasPortalToken = () => !!_portalToken;
export async function portalApi(body) {
  const r = await fetch('/api/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(body || {}), token: (body && body.token) || _portalToken || undefined }) });
  const text = await r.text().catch(() => '');
  let j = null; try { j = text ? JSON.parse(text) : null; } catch { j = null; }
  if (r.status === 404 || (j == null && /<html/i.test(text))) { const e = new Error('ポータルのサーバーがありません'); e.noServer = true; throw e; }
  if (!r.ok) { const e = new Error((j && j.error) || `ポータルの通信に失敗しました(${r.status})`); e.status = r.status; e.expired = !!(j && j.expired); if (e.expired) setPortalToken(null); throw e; }
  return j || {};
}
// ★ 2026-12-21 段 ②: 署名済みの計画書の紙(署名のときの控え)を 1 件。ケアマネの証だけ・その利用者の分だけ
export async function portalPlanPaper(storeId, patientId, signId) {
  if (!_portalToken || !storeId) return null;
  const j = await portalApi({ action: 'plan_paper', store_id: String(storeId), patient_id: String(patientId), sign_id: String(signId) });
  return { html: String((j && j.html) || ''), title: String((j && j.title) || '') };
}
// その利用者の分だけの店舗データ { data, updated_at } (証が無ければ null → 呼び出し側で従来処理)
export async function portalLoadState(storeId) {
  if (!_portalToken || !storeId) return null;
  const j = await portalApi({ action: 'state', store_id: String(storeId) });
  try { const d = j && j.data; observeRemoteClock(d && d.__clock ? d.__clock : 0); } catch {}
  return j && j.data ? { data: j.data, updated_at: j.updated_at } : { data: null, updated_at: null };
}
// 15秒ごとにその利用者分の店舗データを取り直す(ブラウザ版 supabaseSubscribeState と同じ形)
export function portalSubscribeState(onChange, intervalMs = 15000, storeId) {
  if (!_portalToken || !storeId) return () => {};
  let stopped = false, lastUpdate = '';
  const tick = async () => { if (stopped) return; try { const row = await portalLoadState(storeId); if (row && row.data && row.updated_at !== lastUpdate) { lastUpdate = row.updated_at; onChange(row.data); } } catch {} };
  tick(); const timer = setInterval(tick, intervalMs);
  return () => { stopped = true; clearInterval(timer); };
}
// アカウントに店舗IDが無い旧データ: サーバーに店舗を探してもらう
export async function portalResolveStore(expectName) {
  if (!_portalToken) return null;
  try { const j = await portalApi({ action: 'resolve_store', expect_name: expectName || '' }); return j || null; } catch { return null; }
}
export async function portalListStores() {
  try { const j = await portalApi({ action: 'list_stores' }); return j.stores || []; } catch (e) { if (e && e.noServer) return supabaseListStores(); return []; }
}
// ★ 2026-10-18: 小さな値の控え(IndexedDB)。localStorage が容量いっぱい(iPhone Safari は約5MB・店舗データの控えで埋まる)でも
//   端末ID・端末名を失わないための第2の保存先。indexedDB が無い環境(テスト等)はメモリだけ
const _kvMem = new Map();
function _kvDb() {
  return new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const r = indexedDB.open('tsumugi-kv', 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('kv'); } catch {} };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
export async function kvGet(k) {
  if (_kvMem.has(k)) return _kvMem.get(k);
  const db = await _kvDb(); if (!db) return null;
  return new Promise((res) => { try { const rq = db.transaction('kv', 'readonly').objectStore('kv').get(k); rq.onsuccess = () => { const v = rq.result == null ? null : rq.result; if (v != null) _kvMem.set(k, v); res(v); }; rq.onerror = () => res(null); } catch { res(null); } });
}
export async function kvSet(k, v) {
  _kvMem.set(k, v);
  if (k === 'tsumugiDeviceId' || k === 'tsumugiDeviceName') _ckSet(k, String(v)); // 端末の印・端末名は Cookie にも
  const db = await _kvDb(); if (!db) return false;
  return new Promise((res) => { try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch { res(false); } });
}
// ★ 2026-10-18: 第3の保存先 Cookie(400日・同じサイト内だけ)。localStorage が満杯で IndexedDB も使えない端末のため
const _ckGet = (k) => { try { const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; } catch { return null; } };
const _ckSet = (k, v) => { try { document.cookie = `${k}=${encodeURIComponent(v)}; Max-Age=${400 * 24 * 3600}; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; return _ckGet(k) === v; } catch { return false; } };
// 保存の状態(設定画面の表示用): どの保存先に端末の印・端末名があるか
export function deviceStorageStatus() {
  const st = { ls: null, idb: null, ck: null, lsWritable: null, id: '' };
  try { st.ls = !!localStorage.getItem('tsumugiDeviceName'); st.id = localStorage.getItem('tsumugiDeviceId') || ''; } catch { st.ls = false; }
  try { const k = '__tsumugi_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); st.lsWritable = true; } catch { st.lsWritable = false; }
  st.idb = _kvMem.has('tsumugiDeviceName') ? true : (typeof indexedDB === 'undefined' ? false : null);
  st.ck = !!_ckGet('tsumugiDeviceName');
  if (!st.id) st.id = _devIdMem || _ckGet('tsumugiDeviceId') || '';
  return st;
}
// localStorage に書く(容量超過なら同期ログを捨てて1回だけやり直す)。成否を返す
export function lsSetSmall(k, v) {
  try { localStorage.setItem(k, v); return true; } catch {}
  try { localStorage.removeItem('tsumugiSyncLog'); localStorage.setItem(k, v); return true; } catch { return false; }
}
// ★ 2026-10-17: 端末ID(この端末だけの印・一度作ったら変えない)。端末名を変えても同じ端末として扱うため
//   2026-10-18: localStorage → IndexedDB(kv) → 新規作成 の順。新規作成した値は両方へ書く
let _devIdMem = null;
export function getDeviceId() {
  let id = null;
  try { id = localStorage.getItem('tsumugiDeviceId') || null; } catch {} // 第1: localStorage
  if (!id) id = _devIdMem || (_kvMem.has('tsumugiDeviceId') ? _kvMem.get('tsumugiDeviceId') : null) || _ckGet('tsumugiDeviceId'); // 第2: メモリ(=IndexedDB から読んだ値)・第3: Cookie
  if (!id) { id = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; }
  if (id !== _devIdMem) { _devIdMem = id; lsSetSmall('tsumugiDeviceId', id); kvSet('tsumugiDeviceId', id); }
  return id;
}
// ★ 2026-11-07 trial529: サーバーの Cookie(HttpOnly・400日)に控えた端末の印と照らす。iPhone の Safari が7日ほどで消す保存先が消えたあとでも
//   同じ印に戻す(サーバーに印があればそれを使い、無ければ今の印を控えてもらう)。3秒で諦める(つながらない・自動テストでは何もしない)
async function _devIdServerSync(localId) {
  try {
    if (typeof fetch !== 'function' || typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null; const to = setTimeout(() => { try { ac && ac.abort(); } catch {} }, 3000);
    const r = await fetch('/api/staff-auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'device_id', device_id: localId || '' }), ...(ac ? { signal: ac.signal } : {}) }).finally(() => clearTimeout(to));
    if (!r.ok) return null; const j = await r.json().catch(() => null);
    return (j && typeof j.device_id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(j.device_id)) ? j : null;
  } catch { return null; }
}
// 起動時に1回: IndexedDB の控え(端末ID・端末名)を読み、localStorage に無ければ戻す。App は初回の名前付けの前にこれを待つ
export const deviceIdentityReady = (async () => {
  try {
    const [id0, name0] = await Promise.all([kvGet('tsumugiDeviceId'), kvGet('tsumugiDeviceName')]);
    const id = id0 || _ckGet('tsumugiDeviceId'), name = name0 || _ckGet('tsumugiDeviceName'); // IndexedDB → Cookie の順
    let lsId = null, lsName = null;
    try { lsId = localStorage.getItem('tsumugiDeviceId') || null; lsName = localStorage.getItem('tsumugiDeviceName') || null; } catch {}
    if (!lsId && id) { _devIdMem = String(id); lsSetSmall('tsumugiDeviceId', _devIdMem); }
    if (lsId && !id0) kvSet('tsumugiDeviceId', lsId);
    if (lsName && !name0) kvSet('tsumugiDeviceName', lsName);
    if (!lsName && name && !name0) kvSet('tsumugiDeviceName', String(name)); // Cookie にしか無ければ IndexedDB にも
    // ★ 2026-11-07 trial529: サーバーの Cookie の印と照らす(端末の印が消えて作り直されていたら、前の印に戻す)
    try { const mine = getDeviceId(); const s = await _devIdServerSync(mine); if (s && s.from_cookie && s.device_id !== mine) { _devIdMem = s.device_id; lsSetSmall('tsumugiDeviceId', s.device_id); kvSet('tsumugiDeviceId', s.device_id); } } catch {}
    return { name: lsName || (name ? String(name) : '') };
  } catch { return { name: '' }; }
})();
const DIAG_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
// (name, ver) で呼ぶ。鍵は端末ID。古い版が書いた「端末名|版」の鍵は同じ端末名なら消す(同じ端末が2行に見えないように)
let _diagLastSig = '', _diagLastAt = 0; // ★ 2026-11-22 trial608(P1-4): 前回送った内容。変化が無ければ 15 分に 1 回だけ書く(生存の更新)
// ★ 2026-12-08 trial703: この端末の手がかり { sig(種類と画面の大きさ), sid(職員 ID の短い印) }。端末の控え(diag)に載せ、別のブラウザで開いたときに照らす
export function tsuDeviceWho(username) {
  let sig = ''; try { sig = tsuDeviceSigOf({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, w: window.screen && window.screen.width, h: window.screen && window.screen.height, dpr: window.devicePixelRatio }); } catch { sig = ''; }
  return { sig, sid: username ? tsuWhoHash(username) : '' };
}
// ★ trial801: この端末の 自動の名前(機種とブラウザ)。例 'iPad（Safari）'
export function tsuDeviceAutoLabelNow() {
  try { let sa = false; try { sa = navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch { sa = false; }
    return tsuDeviceAutoLabel({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, standalone: sa }); } catch { return '端末'; }
}
export async function supabaseUploadSyncDiag(storeId, name, ver, use, who) { // ★ 2026-10-23: use=画面を開いた回数(月ごと・任意) ★ trial703: who=端末の手がかり
  if (!supabase || !storeId) return false;
  try {
    const logs = getSyncLog().slice(-20); // ★ 2026-10-17: 記録が無くても送る(端末の生存確認と証の有無を管理局で見るため) ★ 2026-11-22 P1-4: 60件→20件
    const nm = String(name || '名称未設定の端末').slice(0, 60), vr = String(ver || '-').slice(0, 40);
    const sb = !!(_sbJwt && _sbJwtExp > Date.now()); // ★ 2026-10-17 データ保護(段階2): この端末が Supabase の証を持っているか
    const id = getDeviceId();
    const _sig = JSON.stringify([nm, vr, sb, logs.length ? logs[logs.length - 1] : null, logs.length, use || null]);
    if (_sig === _diagLastSig && Date.now() - _diagLastAt < 15 * 60 * 1000) return true; // 変化なし → 書かない(15分に1回は生存のため書く)
    const r = await supabaseCasUpdate(`diag_${storeId}`, (cur) => {
      const d = (cur && typeof cur === 'object') ? { ...cur } : {};
      const now = Date.now();
      for (const k of Object.keys(d)) {
        if (k.startsWith('__')) continue; // 予約(端末名の割当表など)
        const at = Number(d[k] && d[k].at); if (!at || now - at > DIAG_KEEP_MS) { delete d[k]; if (d.__names && typeof d.__names === 'object' && d.__names[k]) { d.__names = { ...d.__names }; delete d.__names[k]; } continue; } // 30日見ていない端末の控え(と名前の割当)は消す(行が太らない・番号が空く)
        if (k.includes('|') && k.slice(0, k.lastIndexOf('|')) === nm) delete d[k]; // 旧形式(端末名|版)の自分の控え
      }
      // ★ 2026-11-08 trial530: 設定で名前を変えた端末は、名前の割当表(__names)も今の名前にする(前の「店舗名N」の番号が空く。空いた番号は次の端末が使う)
      if (d.__names && typeof d.__names === 'object' && d.__names[id] && d.__names[id] !== nm) d.__names = { ...d.__names, [id]: nm };
      const perf = getPerfSum(); // ★ trial656: かかった時間のまとめ(数字だけ)
      const imp = getSyncImpLog().slice(-40); // ★ 2026-12-04
      d[id] = { at: now, logs, sb, name: nm, ver: vr, ...((who && who.sig && who.sid) ? { sig: String(who.sig).slice(0, 40), sid: String(who.sid).slice(0, 16) } : {}), ...(imp.length ? { imp } : {}), ...((use && typeof use === 'object' && Object.keys(use).length) ? { use } : {}), ...(perf ? { perf } : {}) };
      return d;
    }, { maxRetries: 1 });
    if (r && r.ok) { _diagLastSig = _sig; _diagLastAt = Date.now(); }
    return !!(r && r.ok);
  } catch { return false; }
}
// ★ 2026-10-17(ユーザー要望): 店舗で初めて使う端末に「<店舗の短縮名>1」「2」…を自動で付ける。割当は diag_<店舗> 行の __names(端末ID → 名前)に控え、
//   同じ端末は再ログインしても同じ名前。番号は使われていない最小の数(他の端末が付けた名前・手で付けた名前とも重ならないように)
export async function supabaseClaimDeviceName(storeId, prefix) { const r = await supabaseClaimDeviceNameEx(storeId, prefix); return r ? r.name : null; }
// ★ 2026-11-07 trial529: { name, existed, others }。existed=この端末の印に前から名前がある(前に付けた名前=最後に知らせた名前を返す・確認画面は出さない)。
//   others=この店舗でほかの端末が使っている名前(新しい順)。同じ iPhone の Safari・Chrome・ホーム画面のアプリは保存先が別々で別の端末に見えるので、前に決めた名前を選べるように
// ★ 2026-12-08 trial703(本部「Safari と Chrome で毎回聞かれないように」): who = { sig, sid }。スマホで、同じ職員 ID・同じ機種の端末がこの店舗に 1 つだけなら、
//   同じ端末の別のブラウザとみて、その名前を聞かずに使う(same:true)。iPad・パソコンや、名前が 2 つ以上あるときは今までどおり聞く(候補の先頭に出す)
export async function supabaseClaimDeviceNameEx(storeId, prefix, who, opt) { // ★ trial801: opt.bare = 1 台目は番号なし(機種とブラウザの名前のとき)
  if (!supabase || !storeId) return null;
  const id = getDeviceId(); const pf = String(prefix || '端末').slice(0, 24); const bare = !!(opt && opt.bare);
  let picked = null, existed = false, others = [], same = false;
  const _named = (v) => !!(v && v.name && v.name !== '名称未設定の端末' && v.name !== '管理局');
  try {
    const r = await supabaseCasUpdate(`diag_${storeId}`, (cur) => {
      const d = (cur && typeof cur === 'object') ? { ...cur } : {};
      const names = (d.__names && typeof d.__names === 'object') ? { ...d.__names } : {};
      others = Object.keys(d).filter(k => !k.startsWith('__') && k !== id && _named(d[k])).sort((a, b) => (Number(d[b].at) || 0) - (Number(d[a].at) || 0)).map(k => String(d[k].name));
      others = [...new Set(others)].slice(0, 8);
      if (names[id] || _named(d[id])) { picked = _named(d[id]) ? String(d[id].name) : names[id]; existed = true; return null; } // すでに名前がある → 書き込まない(最後に知らせた名前を優先: 設定で変えた名前)
      same = false; const g = deviceNameSameGuess(d, id, who); // ★ trial703
      if (g.cands.length) others = [...new Set([...g.cands, ...others])].slice(0, 8);
      if (g.name) { picked = g.name; same = true; names[id] = picked; d.__names = names; return d; }
      const used = new Set(Object.values(names));
      for (const k of Object.keys(d)) { if (k.startsWith('__')) continue; const v = d[k]; if (v && v.name) used.add(v.name); if (k.includes('|')) used.add(k.slice(0, k.lastIndexOf('|'))); }
      picked = deviceNamePick(used, pf, bare); names[id] = picked; d.__names = names;
      return d;
    }, { maxRetries: 2 });
    if (r && r.ok === false && !picked) return null;
    return picked ? { name: picked, existed, same, others: others.filter(n => n !== picked) } : null;
  } catch { return picked ? { name: picked, existed, same, others } : null; }
}
// ★ 2026-11-08 trial530(ユーザー「端末名が 扇橋店36 など増えすぎ。使っていない・別の名前に変わった端末の控えは消してほしい」): 管理局から端末の控え(と名前の割当)を消す。
//   記録に残っている端末名は変わらない。今も使っている端末を消しても、名前は端末の中にあるので次の知らせで同じ名前で戻る。消した番号は空く
export async function supabaseDeleteSyncDiagDevices(storeId, tags) {
  if (!supabase || !storeId || !Array.isArray(tags) || !tags.length) return false;
  try {
    const r = await supabaseCasUpdate(`diag_${storeId}`, (cur) => {
      const d = (cur && typeof cur === 'object') ? { ...cur } : {};
      const names = (d.__names && typeof d.__names === 'object') ? { ...d.__names } : null;
      let hit = false;
      tags.forEach(tg => { const k = String(tg); if (!k || k.startsWith('__')) return; if (k in d) { delete d[k]; hit = true; } if (names && names[k]) { delete names[k]; hit = true; } });
      if (!hit) return null;
      if (names) d.__names = names;
      return d;
    }, { maxRetries: 2 });
    return !!(r && r.ok);
  } catch { return false; }
}
// ★ 2026-10-17 データ保護(段階2): 管理局用。全店の diag_ 行を読み、店舗ごとの端末一覧 [{storeId, devices:[{tag,name,ver,at,sb}]}] にする
export async function supabaseListSyncDiag() {
  if (!supabase) return [];
  const { data, error } = await supabase.from('app_state').select('key, data').like('key', 'diag_%');
  if (error || !Array.isArray(data)) return [];
  return data.map(row => {
    const storeId = String(row.key || '').slice(5);
    const d = (row.data && typeof row.data === 'object') ? row.data : {};
    const devices = Object.keys(d).filter(k => !k.startsWith('__')).map(tag => { const v = d[tag] || {}; const i = tag.lastIndexOf('|');
      if (v && v.name) return { tag, name: String(v.name), ver: String(v.ver || ''), at: Number(v.at) || 0, sb: (typeof v.sb === 'boolean') ? v.sb : null, use: (v.use && typeof v.use === 'object') ? v.use : null }; // 新形式(鍵=端末ID)
      return { tag, name: i >= 0 ? tag.slice(0, i) : tag, ver: i >= 0 ? tag.slice(i + 1) : '', at: Number(v.at) || 0, sb: (typeof v.sb === 'boolean') ? v.sb : null }; }) // 旧形式(鍵=端末名|版)
      .sort((a, b) => b.at - a.at);
    return { storeId, devices };
  });
}
// ★ 操作ログ方式へ移行済みのキー。 巨大JSON側では読み取り専用(スナップショット)として扱う。
export const OPLOG_FROZEN_KEYS = new Set(['ticketRecords']);  // ★プレビュー検証(preview-table2): 提供記録はテーブルが正・巨大JSON側は凍結(テーブルが読めた端末のみ)
// ★★ 自己検証つき切替【重要な安全装置】
//   凍結(巨大JSONへの保存を止めること)は、「この端末の操作ログが実際にサーバーへ届いた」ことを
//   確認できて初めて有効になる。 一度も届いていない間は従来どおり巨大JSONへ保存し続けるので、
//   操作ログが動かない環境でも保存先が無くなることは原理的に起きない。
//     writable : 送信が1回でも成功した(サーバーが採番を返した) → 凍結してよい
//     readable : 操作ログの読み取りに成功した → 受信した操作を画面へ反映してよい
export const oplogState = {
  // 起動直後から正しいモードで動けるよう、一度切り替わった事実は端末に残す。
  // (これが無いと、再読み込み直後の数秒だけ旧方式で動き、操作ログで復元した値が
  //  クラウドの古いスナップショットで上書きされて消える)
  writable: (() => { try { return localStorage.getItem('tsumugiOplogMode') === '1'; } catch { return false; } })(),
  readable: false,
  // ★ テーブル(ticket_records)の初回読込が「失敗した」ときだけ true。 true の間は凍結を解除し、
  //   従来の巨大JSON方式にフォールバックする(テーブルが読めない端末でも記録が流れ続けるように)。
  tableFailed: false,
};
export function markOplogWritable() {
  if (oplogState.writable) return;
  oplogState.writable = true;
  try { localStorage.setItem('tsumugiOplogMode', '1'); } catch {}
}
// ★ 凍結は「起動直後から」効かせる(テーブル読込の完了を待たない)。
//   旧実装(writable待ち)は、起動〜テーブル読込完了までの数秒間に巨大JSONへの書込/取込が走り、
//   7/30凍結時点の古いスナップショットが提供記録を丸ごと上書きする穴になっていた。
//   テーブル初回読込が失敗した端末だけ凍結を解除(tableFailed)し、従来方式で安全に継続する。
export const isOplogFrozen = (key) => OPLOG_FROZEN_KEYS.has(key) && !oplogState.tableFailed;
const _CLOCK_KEY = 'tsumugiClockOffset';
let _clockOffset = (() => { try { return Number(localStorage.getItem(_CLOCK_KEY)) || 0; } catch { return 0; } })();
// 同期用の現在時刻。 _savedAt / _fieldTs / _updatedAt は必ずこれを使う。
export function syncNow() { return Date.now() + _clockOffset; }
// ★ __clock 導入前のデータ対策: 記録に既に刻まれている最大時刻を拾う (時計が進んだ端末が書いた
//   未来の _savedAt に、遅れた端末が永久に勝てない状態を初回から解消するため)。
export function maxRecordClock(data) {
  let m = Number(data && data.__clock) || 0;
  if (!data) return m;
  ['ticketRecords','dailyLogs'].forEach(k => {
    const arr = data[k];
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) { const t = Number(arr[i] && arr[i]._savedAt) || 0; if (t > m) m = t; }
  });
  return m;
}
// クラウドで観測した最大時刻を取り込む (自分より進んでいたらオフセットを引き上げる)。
export function observeRemoteClock(t) {
  const rt = Number(t) || 0;
  if (!rt) return;
  // ★ 明らかに壊れた時刻(400日以上先)は取り込まない。 端末の時計が大きく狂ったまま書き込まれた
  //   データに全端末が引きずられて、以後ずっと未来の時刻を刻み続けるのを防ぐ。
  const need = rt - Date.now() + 1;
  if (need > 400 * 86400000) { console.warn('[sync] 異常な同期時刻を無視しました', new Date(rt).toISOString()); return; }
  if (need > _clockOffset) {
    _clockOffset = need;
    try { localStorage.setItem(_CLOCK_KEY, String(_clockOffset)); } catch {}
    console.warn('[sync] 端末の時計がクラウドより遅れていたため同期時刻を補正しました (+' + Math.round(need/1000) + '秒)');
    syncLog('clock-adjust', { sec: Math.round(need/1000) });
  }
}

// 簡易ハッシュ (SHA-256 + 固定ソルト)
// 本格運用では Argon2/bcrypt が望ましいが、ブラウザ完結のため SHA-256 + ソルト
export async function hashPassword(password) {
  const enc = new TextEncoder();
  const salt = 'tsumugi_v1_'; // 注: 本格運用では per-user ソルト推奨
  const data = enc.encode(salt + (password || ''));
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

// =========================================================
// ★ 招待コードはサーバー(/api/family-invite)経由で扱う(2026-09-30 試験版・総当たり対策)
//   照合・登録は回線ごと/全体の失敗回数で止まる。作成・一覧・削除は職員トークン(またはご家族アカウントID)で確認。
//   サーバーが無い環境(開発・E2E)や、職員トークンが無い古いログインでは従来の直接アクセスに戻る
//   (family_invites をRLSで閉じた後は直接アクセスは失敗するだけ = 安全側)。
// =========================================================
async function inviteApi(payload) {
  let r;
  try { r = await fetch('/api/family-invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
  catch (e) { const err = new Error('サーバーに接続できません。通信状態をご確認ください。'); err.noServer = true; throw err; }
  // JSON 以外(ルートが無い404・開発用サーバーの501 等)はサーバー無しとして扱う
  if (!String(r.headers.get('content-type') || '').includes('json')) { const err = new Error('招待サーバーが見つかりません'); err.noServer = true; throw err; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(j.error || `処理に失敗しました (${r.status})`); err.status = r.status; err.reason = j.reason || ''; err.lockMin = j.lock_min || 0; err.facilityPhone = j.facility_phone || ''; err.expired = !!j.expired; throw err; }
  return j;
}
const _inviteAuth = (opts) => (opts && opts.famId) ? { fam_id: String(opts.famId) } : { token: _staffToken() };
// サーバーに届かない/職員トークンが無い(古いログイン)ときだけ従来の直接アクセスへ
const _inviteFallbackOk = (e) => !!supabase && !!(e && (e.noServer || e.status === 401));

// =========================================================
// 招待発行 (スタッフ側 / 親アカウント側で呼び出し)
//   opts.famId: ご家族(親アカウント)が発行する場合のアカウントID
// =========================================================
export async function supabaseCreateInvite(invite, opts) {
  if (!supabase) return null;
  try {
    const j = await inviteApi({ action: 'create', ..._inviteAuth(opts), invite: {
      patient_id: String(invite.patientId || ''), store_id: invite.storeId || null, code: invite.code,
      email: invite.email || null, relation: invite.relation || null, facility_name: invite.facilityName || null,
      patient_name: invite.patientName || null, facility_phone: invite.facilityPhone || null, expires_at: invite.expiresAt || null,
    } });
    return j.invite || null;
  } catch (e) {
    // ★ 2026-12-05 trial695: opts.dupInfo のときは「同じコードがもうある」を呼び出し元へ伝える(送り直しで、前の回が届いていたと分かる)
    if (opts && opts.dupInfo && e && e.status === 409 && e.reason === 'duplicate') return { _dup: true, code: invite.code };
    if (!_inviteFallbackOk(e)) { console.warn('[invite-api] create failed', e?.message); return null; }
  }
  try {
    const { data, error } = await supabase
      .from('family_invites')
      .insert({
        patient_id: String(invite.patientId || ''),
        store_id: invite.storeId || null,  // ★ 家族側がこの店舗の app_state を pull できるよう必須
        code: invite.code,
        email: invite.email || null,
        relation: invite.relation || null,
        facility_name: invite.facilityName || null,
        patient_name: invite.patientName || null,
        facility_phone: invite.facilityPhone || null,
        expires_at: invite.expiresAt || null,
      })
      .select()
      .maybeSingle();
    if (error) {
      if (opts && opts.dupInfo && String(error.code || '') === '23505') return { _dup: true, code: invite.code };
      console.warn('[supabase] createInvite error', error);
      return null;
    }
    return data;
  } catch (e) {
    console.warn('[supabase] createInvite exception', e);
    return null;
  }
}

// =========================================================
// 招待コード検証 + 家族アカウント作成 (新規登録時)
// =========================================================
export async function supabaseSignupFamily({
  inviteCode, username, password, email, relation, displayName, kind, role,
  facilityName, patientName, consents,
}) {
  if (!supabase) throw new Error('Supabase 未接続');
  // ★ 2026-09-30(試験版): 登録はサーバーで行う(回数制限・招待が無い場合の作り直しは行わない)。
  //   従来の「URLの中身から招待を作り直す」処理は、偽造したURLで任意の利用者の招待を作れたため廃止。
  const password_hash = await hashPassword(password);
  try {
    const j = await inviteApi({ action: 'signup', code: inviteCode, username, password_hash, email: email || '', relation: relation || '',
      display_name: displayName || '', kind: kind || 'family', role: role || 'member', facility_name: facilityName || '', patient_name: patientName || '', ...(consents ? { consents } : {}) }); // ★ 2026-12-08: 同意の版と時刻も一緒に(どの端末でも 1 回にするため)
    // ★ 2026-10-18: 登録直後にポータルの証を取る(以後の読み書きに使う)
    try { const l = await portalApi({ action: 'token_for_account', username, password_hash, token: null }); if (l && l.token) setPortalToken(l.token); } catch {}
    return { account: j.account, invite: j.invite };
  } catch (e) {
    if (!(e && e.noServer)) throw e;
  }
  // 以下はサーバーが無い環境(開発)用の従来処理
  // 1. 招待検索
  const { data: inv, error: invErr } = await supabase
    .from('family_invites')
    .select('*')
    .eq('code', inviteCode)
    .maybeSingle();
  if (invErr) throw invErr;
  const invite = inv;
  if (!invite) throw new Error('招待コードが見つかりません');
  // ★ inv は元クエリ結果で、フォールバック作成時は null になりうる。
  //   used_by / expires_at の判定は実際に使う invite を見る (null 参照クラッシュ防止)。
  if (invite.used_by) throw new Error('この招待コードは既に使用済みです');
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
    throw new Error('招待コードの有効期限が切れています');
  }
  // 2. username 重複チェック (★ 削除済みアカウントは除外 → 削除後に同じIDを再利用できる)
  const { data: uExists } = await supabase
    .from('family_accounts')
    .select('id').eq('username', username).is('deleted_at', null).maybeSingle();
  if (uExists) throw new Error('このログインIDは既に使用されています');
  // 3. メール重複は許容 (1 人で複数利用者を見るケース: 夫婦の子、複数利用者を担当するケアマネ等)
  //    別ユーザー名で同じメールアドレスで複数アカウント作成可能
  // (ログイン後にメール+パスワード一致するアカウントを集約して複数利用者を選択可能にする)
  // 4. 家族アカウント作成 (★ invite.store_id を継承 → 家族側で店舗データを pull できるように)
  const { data: acc, error: accErr } = await supabase
    .from('family_accounts')
    .insert({
      patient_id: invite.patient_id,
      store_id: invite.store_id || null,
      username, password_hash,
      kind: kind || 'family',
      relation: relation || invite.relation || '',
      display_name: displayName || '',
      email: email || '',
      facility_name: facilityName || invite.facility_name || '',
      patient_name: patientName || invite.patient_name || '',
      role: role || 'member',
    })
    .select()
    .single();
  if (accErr) throw accErr;
  // 5. 招待を使用済み化
  await supabase
    .from('family_invites')
    .update({ used_by: acc.id, used_at: new Date().toISOString() })
    .eq('id', invite.id);
  return { account: acc, invite };
}

// =========================================================
// ログイン
// =========================================================
// ★ 家族アカウントID(username)が全店舗で既に使われているか確認 (重複ログイン=取り違え防止)。
//   excludeId を渡すと、そのアカウント自身は重複扱いしない(編集時用)。
//   返り値: true=既に使われている / false=未使用 / null=確認できなかった(通信エラー等→安全側で発行は止める運用)
export async function supabaseFamilyUsernameExists(username, excludeId) {
  if (!supabase) return null;
  const u = String(username || '').trim();
  if (!u) return false;
  try { const j = await portalApi({ action: 'username_exists', username: u, exclude_id: excludeId || '', token: null }); return !!j.exists; } catch (e) { if (!(e && e.noServer)) return null; } // ★ 2026-10-18: サーバーで確認
  try {
    let q = supabase.from('family_accounts').select('id').eq('username', u).is('deleted_at', null).limit(2);
    const { data, error } = await q;
    if (error) return null;
    const rows = (data || []).filter(r => String(r.id) !== String(excludeId || ''));
    return rows.length > 0;
  } catch { return null; }
}

export async function supabaseLoginFamily({ username, password }) {
  if (!supabase) throw new Error('Supabase 未接続');
  const password_hash = await hashPassword(password);
  // ★ 2026-10-18 データ保護(段階3.5): サーバーでログインし「ポータルの証」を受け取る。サーバーが無い環境だけ従来処理
  try {
    const j = await portalApi({ action: 'login', username: String(username || '').trim(), password_hash, token: null });
    if (j && j.token) setPortalToken(j.token);
    return { ...(j.account || {}), linkedAccounts: Array.isArray(j.linkedAccounts) && j.linkedAccounts.length ? j.linkedAccounts : [j.account] };
  } catch (e) { if (!(e && e.noServer)) throw e; }
  const { data, error } = await supabase
    .from('family_accounts')
    .select('*')
    .eq('username', username)
    .eq('password_hash', password_hash)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('IDまたはパスワードが違います');
  // 最終ログイン更新
  await supabase
    .from('family_accounts')
    .update({ last_login: new Date().toISOString() })
    .eq('id', data.id);
  // ★ リンクアカウント検索: 同じメール + 同じパスワードハッシュのアカウント
  //   (夫婦の子、複数利用者担当ケアマネ等が複数利用者を 1 つのログインで閲覧可能)
  let linkedAccounts = [data];
  if (data.email) {
    const { data: others } = await supabase
      .from('family_accounts')
      .select('*')
      .eq('email', data.email)
      .eq('password_hash', password_hash)
      .is('deleted_at', null);
    if (others && others.length > 0) {
      // ★ 同一利用者の重複行は1つに(2026-09-03): 基点の付け替え等で同じ利用者を指す行が併存しても
      //   切替リストに同じ人が2回出ないようにする。ログインに使った行を最優先。
      const seen = new Set(); const uniq = [];
      [data, ...others.filter(o => String(o.id) !== String(data.id))].forEach(o => {
        const k = String(o.patient_id);
        if (!seen.has(k)) { seen.add(k); uniq.push(o); }
      });
      linkedAccounts = uniq;
    }
  }
  return { ...data, linkedAccounts };
}

// =========================================================
// 招待コードから事前情報取得 (家族登録画面で URL token と合わせて使う)
// =========================================================
// ★ 2026-09-30(試験版): サーバーで照合(回数制限あり)。戻り値 { invite } または { error, reason, lockMin, facilityPhone }
export async function supabaseLookupInvite(code) {
  if (!supabase) return { error: '招待コードが見つかりません', reason: 'not_found' };
  try {
    const j = await inviteApi({ action: 'lookup', code });
    return { invite: j.invite || null, context: j.context || null }; // ★ 2026-10-18: context = 登録画面に必要な店舗の設定と該当利用者(サーバーが同梱)
  } catch (e) {
    if (!(e && e.noServer)) return { error: e?.message || '招待コードを確認できませんでした', reason: e?.reason || (e?.status ? 'error' : 'network'), lockMin: e?.lockMin || 0, facilityPhone: e?.facilityPhone || '' };
  }
  const inv = await supabaseGetInviteByCode(code);
  return inv ? { invite: inv } : { error: '招待コードが見つかりません', reason: 'not_found' };
}
export async function supabaseGetInviteByCode(code) {
  if (!supabase) return null;
  try {
    const { data } = await supabase
      .from('family_invites')
      .select('*')
      .eq('code', code)
      .maybeSingle();
    return data;
  } catch { return null; }
}

// 患者の招待 + 家族アカウント一覧を取得 (アカウント発行画面の自動更新用)
// ★ 必ず store_id でも絞り込む (別店舗の同じ patient_id の家族が混入するバグの修正)
export async function supabaseListInvitesAndAccountsForPatient(patientId, storeId) {
  // ★ 失敗時は null を返す(2026-08-11): 従来はエラーでも空配列を「正常」として返しており、
  //   呼び出し側(アカウント管理モーダル)が空で上書き→登録済みアカウントが消えたり
  //   表示/非表示を繰り返す(点滅)原因になっていた。 null なら呼び出し側は何もしない。
  if (!supabase) return null;
  try {
    let invQ = supabase.from('family_invites').select('*').eq('patient_id', String(patientId));
    let accQ = supabase.from('family_accounts').select('*').eq('patient_id', String(patientId)).is('deleted_at', null);
    // ★ storeId が指定されていれば必ずフィルタ (別店舗の混入防止)
    if (storeId) {
      invQ = invQ.eq('store_id', storeId);
      accQ = accQ.eq('store_id', storeId);
    } else {
      // storeId 未指定の場合は安全のため何もしない (誤った全件取得を防止)
      console.warn('[supabase] listInvitesAndAccountsForPatient called without storeId');
      return null;
    }
    // ★ 招待はサーバー経由(2026-09-30 試験版)。サーバー無し/トークン無しのときだけ直接読む
    const _invP = inviteApi({ action: 'list_patient', token: _staffToken(), patient_id: String(patientId), store_id: storeId })
      .then(j => ({ data: (j.invites || []).slice().sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))), error: null }))
      .catch(e => _inviteFallbackOk(e) ? invQ.order('created_at', { ascending: false }) : { data: null, error: e });
    const [inv, acc] = await Promise.all([
      _invP,
      accQ.order('created_at', { ascending: false }),
    ]);
    if (inv.error || acc.error) { console.warn('[supabase] listInvitesAndAccounts query error', inv.error || acc.error); return null; }
    return { invites: inv.data || [], accounts: acc.data || [] };
  } catch (e) {
    console.warn('[supabase] listInvitesAndAccountsForPatient failed', e);
    return null;
  }
}

// =========================================================
// 患者IDから家族アカウント一覧 (親が他家族追加時の重複防止)
// =========================================================
// =========================================================
// ★ ケアマネ閲覧の自動化(2026-09-01・V1): 担当者単位の閲覧を実現するための低レベルAPI。
//   仕組み: ケアマネは1回登録(基点アカウント)。スタッフアプリの同期エンジンが利用者マスタの
//   担当割当に合わせて、同じメール+同じパスワードハッシュの利用者別アカウントを自動で
//   付与(復活/複製)・停止(deleted_at)する。ログインは基点IDのままで、リンクアカウント機構
//   (同メール+同ハッシュ)が自動で束ねるため、ケアマネ側の操作は変わらない。
// =========================================================
// 店舗の家族/関係者アカウントを削除済み(deleted_at付き)も含めて全取得(復活・複製元に使うため)
export async function supabaseListCmAccountsAll(storeId) {
  if (!supabase || !storeId) return [];
  try {
    const { data, error } = await supabase.from('family_accounts').select('*').eq('store_id', storeId);
    if (error) { console.warn('[supabase] listCmAccountsAll error', error); return []; }
    return data || [];
  } catch (e) { console.warn('[supabase] listCmAccountsAll exception', e); return []; }
}
// ケアマネ閲覧アカウントの複製作成(password_hashをそのまま引き継ぐ)
// ★ 2026-09-03: 複製insertが一度も成功していなかった(登録経由のinsertは成功)ため、DB側の
//   制約(roleの許容値/usernameの形式等)の可能性を全て潰す多段再試行にする。失敗内容はconsoleに残す。
export async function supabaseInsertCmAccount(row) {
  if (!supabase) return null;
  const _alnum = String(row.username || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 64);
  const _noRole = { ...row, role: 'member' }; delete _noRole.role;
  const variants = [
    { ...row, role: 'member' },                                   // 既存全行と同じrole(許容値制約対策)
    ...(_alnum && _alnum !== row.username ? [{ ...row, role: 'member', username: _alnum }] : []), // 記号なしID(形式制約対策)
    _noRole,                                                      // role列をDBのdefaultに任せる
  ];
  for (const v of variants) {
    try {
      const { data, error } = await supabase.from('family_accounts').insert(v).select().single();
      if (!error && data) return data;
      console.warn('[supabase] insertCmAccount failed', v.username, error?.message || error);
    } catch (e) { console.warn('[supabase] insertCmAccount exception', e); }
  }
  return null;
}
// ★ 基点アカウントの付け替え(2026-09-03): 担当から外れた基点行(=ログインIDの行)を停止するとログイン自体が
//   死ぬため、停止せず現担当の利用者へ patient_id を付け替える。
export async function supabaseRepointCmAccount(accountId, patientId, patientName) {
  if (!supabase || !accountId) return false;
  try {
    const { error } = await supabase.from('family_accounts')
      .update({ patient_id: String(patientId), patient_name: patientName || '' })
      .eq('id', accountId);
    if (error) { console.warn('[supabase] repointCmAccount error', error); return false; }
    return true;
  } catch (e) { console.warn('[supabase] repointCmAccount exception', e); return false; }
}
// アカウントの停止/復活(soft delete)。 復活できるようパスワードハッシュを保持したまま無効化する
export async function supabaseSetFamilyAccountDeleted(accountId, deleted) {
  if (!supabase || !accountId) return false;
  try {
    const { error } = await supabase.from('family_accounts')
      .update({ deleted_at: deleted ? new Date().toISOString() : null })
      .eq('id', accountId);
    if (error) { console.warn('[supabase] setFamilyAccountDeleted error', error); return false; }
    return true;
  } catch (e) { console.warn('[supabase] setFamilyAccountDeleted exception', e); return false; }
}

// ★ ケアマネの自己付与(2026-09-02): 店舗のスタッフ端末が開いていなくても、ケアマネ本人のログイン時に
//   自分の担当利用者ぶんのリンクアカウントを自動作成/復活する(スタッフアプリ側の同期エンジンの補完)。
//   店舗のapp_stateから patients/careManagers の必要部分だけを取得し、本人(メール一致優先・氏名一致1名のみ)の
//   担当利用者(退所済み除外)に対して、同メール+同パスワードハッシュのアカウントを揃える。
export async function supabaseSelfProvisionCm(acc, password) {
  if (!supabase || !acc || !acc.store_id || !acc.email || !password) return { added: 0 };
  if (_portalToken) { // ★ 2026-10-18: サーバーで揃える(揃えたあとの証も受け取る)
    try { const j = await portalApi({ action: 'self_provision_cm', password_hash: await hashPassword(password) }); if (j && j.token) setPortalToken(j.token); return { added: Number(j.added) || 0, linkedAccounts: j.linkedAccounts }; }
    catch (e) { if (!(e && e.noServer)) return { added: 0 }; }
  }
  try {
    const { data: st, error } = await supabase.from('app_state')
      .select('pats:data->patients, cms:data->systemSettings->careManagers')
      .eq('key', String(acc.store_id)).maybeSingle();
    if (error || !st) return { added: 0 };
    const pats = Array.isArray(st.pats) ? st.pats : [];
    const cms = Array.isArray(st.cms) ? st.cms : [];
    const nrm = (s) => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
    const em = String(acc.email).toLowerCase();
    let person = cms.find(c => c && c.email && String(c.email).toLowerCase() === em) || null;
    if (!person) {
      const m = cms.filter(c => { const x = nrm(c && c.name), y = nrm(acc.display_name); return x && y && (x === y || (x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x)))); });
      if (m.length === 1) person = m[0];
    }
    if (!person) return { added: 0 };
    const desired = pats.filter(p => p && (p.status || '利用中') !== '退所済み' && nrm(p.cmOffice) === nrm(person.office) && nrm(p.cmName) === nrm(person.name));
    if (!desired.length) return { added: 0 };
    const passwordHash = await hashPassword(password);
    const { data: rows } = await supabase.from('family_accounts').select('*').eq('store_id', acc.store_id).eq('email', acc.email);
    const mine = (rows || []).filter(r => r.password_hash === passwordHash);
    let added = 0;
    for (const p of desired) {
      const pid = String(p.id);
      if (mine.some(r => String(r.patient_id) === pid && !r.deleted_at)) continue;
      const dead = mine.find(r => String(r.patient_id) === pid && r.deleted_at);
      if (dead) {
        const { error: e2 } = await supabase.from('family_accounts').update({ deleted_at: null }).eq('id', dead.id);
        if (e2) console.warn('[supabase] selfProvisionCm revive error', e2); else added++;
        continue;
      }
      let uname = `${acc.username}-p${pid}`.slice(0, 64);
      if ((rows || []).some(r => r.username === uname)) uname = `${acc.username}-p${pid}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 64);
      // ★ 2026-09-03: 多段再試行つきの共通insert(role許容値/username形式などDB制約の違いを吸収)
      const ins = await supabaseInsertCmAccount({
        patient_id: pid, store_id: acc.store_id, username: uname, password_hash: passwordHash,
        kind: 'caremanager', relation: 'ケアマネージャー', display_name: acc.display_name || person.name || '', email: acc.email,
        facility_name: acc.facility_name || '', patient_name: p.name || '', role: 'member',
      });
      if (ins) added++;
    }
    return { added };
  } catch (e) { console.warn('[supabase] selfProvisionCm exception', e); return { added: 0 }; }
}

// ★ 店舗の家族/関係者アカウント一覧(2026-08-31): ケアマネ担当者の登録状況表示用。
//   利用者ごとのループを避けて store_id で一括取得する(最小限のフィールドのみ)。
// ★ ケアマネ招待の送信済み表示用(2026-09-04): 店舗の未使用ケアマネ招待をSupabaseから取得。
//   招待レコードは送信端末のローカルにしか無く、別端末では「閲覧登録なし」に見えていたため。
export async function supabaseListCmInvitesForStore(storeId) {
  if (!supabase || !storeId) return [];
  try {
    const j = await inviteApi({ action: 'list_cm_store', token: _staffToken(), store_id: storeId });
    return j.invites || [];
  } catch (e) {
    if (!_inviteFallbackOk(e)) { console.warn('[invite-api] listCmInvitesForStore failed', e?.message); return []; }
  }
  try {
    const { data, error } = await supabase
      .from('family_invites')
      .select('id, code, email, relation, created_at, expires_at, used_by, patient_name') // ★ code(取り消し用)・patient_name(担当者タグ)を追加 2026-09-27
      .eq('store_id', storeId)
      .eq('relation', 'ケアマネージャー');
    if (error) { console.warn('[supabase] listCmInvitesForStore error', error); return []; }
    return data || [];
  } catch (e) { console.warn('[supabase] listCmInvitesForStore exception', e); return []; }
}
export async function supabaseListFamilyAccountsForStore(storeId) {
  if (!supabase || !storeId) return [];
  try {
    const { data, error } = await supabase
      .from('family_accounts')
      .select('id, patient_id, kind, relation, display_name, email, username, last_login')
      .eq('store_id', storeId)
      .is('deleted_at', null);
    if (error) { console.warn('[supabase] listFamilyAccountsForStore error', error); return []; }
    return data || [];
  } catch (e) { console.warn('[supabase] listFamilyAccountsForStore exception', e); return []; }
}

export async function supabaseListFamilyByPatient(patientId, storeId) {
  if (!supabase) return [];
  // ★ 店舗IDを必須化(2026-08-09): 利用者IDは店舗間で重複するため、patient_id だけの検索は
  //   別店舗(別法人)の家族アカウントが混入する。 storeId 無しの呼び出しは安全のため空を返す。
  if (!storeId) { console.warn('[supabase] listFamilyByPatient called without storeId — returning empty'); return []; }
  try {
    const { data } = await supabase
      .from('family_accounts')
      .select('*')
      .eq('patient_id', String(patientId))
      .eq('store_id', storeId)
      .is('deleted_at', null);
    return data || [];
  } catch { return []; }
}

// =========================================================
// appData 全体を Supabase に保存 (スタッフ側からの push)
// =========================================================
// パスワード等の機密は除外し、家族画面で必要な部分のみ送る
const APP_STATE_KEY = 'default';
const sanitizeForSync = (data) => {
  if (!data) return {};
  // familyAccounts/Invites は別テーブル管理のため除外。 _sbStoreId は「そのデータがどの店舗のものか」を
  // メモリ上で示す目印なのでクラウドには保存しない(店舗間で持ち回って誤判定するのを防ぐ)。
  const { familyAccounts, familyInvites, _sbStoreId, ...rest } = data;
  return rest;
};

// ★ レガシー単一テナント用 supabaseSyncState は削除(未使用・非CASの生update)。 マルチテナントは
//   supabaseMergeAndSyncStateForStore / supabaseSyncStateForStore(いずれもCAS経由)を使用する。

export async function supabaseLoadState() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('data, updated_at')
      .eq('key', APP_STATE_KEY)
      .maybeSingle();
    if (error) {
      console.warn('[supabase] loadState error', error);
      return null;
    }
    return data;
  } catch (e) {
    console.warn('[supabase] loadState exception', e);
    return null;
  }
}

// 一定時間ごとに state を pull (家族画面で使う)
export function supabaseSubscribeState(onChange, intervalMs = 15000, storeId = APP_STATE_KEY) {
  if (!supabase) return () => {};
  let stopped = false;
  let lastUpdate = '';
  const tick = async () => {
    if (stopped) return;
    try {
      const row = await supabaseLoadStateForStore(storeId);
      if (row && row.updated_at !== lastUpdate) {
        lastUpdate = row.updated_at;
        onChange(row.data);
      }
    } catch {}
  };
  tick(); // 即時1回
  const timer = setInterval(tick, intervalMs);
  return () => { stopped = true; clearInterval(timer); };
}

// ★ Realtime購読: 指定店舗(key=storeId)の app_state 行が変わった瞬間に onChange を呼ぶ。
//   同じ店舗の行だけを対象(filter)にするので、他店舗の変更では通知は来ない。
//   Supabase 管理画面で app_state テーブルの Realtime を有効化すると動作する
//   (未有効でもエラーにはならず、 ポーリングが保険として働く)。
//   戻り値は購読停止関数。
// ★ 2026-12-14(本部「Chrome で入れた予定が、インストールしたアプリには 再起動しないと出ない」): Realtime が切れたまま(長い放置・スリープ・証の切り替え)だと、
//   ほかの端末の保存が 20 秒おきの確認まで届かない。画面に戻ったとき(revive)に つながっていなければ つなぎ直す。
//   同じ名前の購読はクライアントが前のもの(切れたもの)を返すので、つなぎ直すときは名前に番号を付ける
let _rtSeq = 0;
export function supabaseSubscribeStoreRealtime(storeId, onChange) {
  if (!supabase || !storeId) return () => {};
  let channel = null, stopped = false;
  const sub = () => {
    try {
      channel = supabase
        .channel(`app_state_${storeId}_${++_rtSeq}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'app_state', filter: `key=eq.${storeId}` },
          (payload) => { try { onChange && onChange(payload); } catch {} }
        )
        .subscribe((st) => { try { if (st !== 'SUBSCRIBED') syncLog('rt-state', { st: String(st) }); } catch {} });
    } catch (e) {
      console.warn('[supabase] realtime subscribe failed', e); channel = null;
    }
  };
  sub();
  const stop = () => { stopped = true; try { if (channel) supabase.removeChannel(channel); } catch {} };
  stop.revive = () => { try {
    if (stopped) return false; const st = channel && channel.state;
    if (st === 'joined' || st === 'joining') return false;
    const old = channel; channel = null; try { if (old) supabase.removeChannel(old).catch(() => {}); } catch {}
    syncLog('rt-revive', { st: String(st || 'none') }); sub(); return true;
  } catch { return false; } };
  return stop;
}

// ★ 2026-12-14: 同じブラウザのほかの窓(Chrome のタブ ⇔ インストールしたアプリ・タブどうし)へ「店舗データを保存した」を知らせる。
//   受けた窓はすぐ取り込む(版を見て変わっていれば)。Realtime が切れていても 同じパソコンの中は すぐそろう。送った窓自身には届かない
let _tsuBc = null; try { if (typeof BroadcastChannel !== 'undefined') _tsuBc = new BroadcastChannel('tsumugi-sync'); } catch {}
export function tsuSyncBroadcast(key, v) { try { if (_tsuBc && key) _tsuBc.postMessage({ key: String(key), v: Number(v) || 0, at: Date.now() }); } catch {} }
export function tsuSyncOnPeer(fn) { if (!_tsuBc) return () => {}; const h = (e) => { try { fn(e && e.data); } catch {} }; _tsuBc.addEventListener('message', h); return () => { try { _tsuBc.removeEventListener('message', h); } catch {} }; }

// =========================================================
// 店舗ごとの app_state 保存・読込 (マルチテナント用)
// =========================================================
// ★ 楽観ロック(CAS)用のバックオフ: 指数バックオフ＋ジッター。
function _casBackoff(attempt) {
  const capBase = Math.min(1000, 80 * Math.pow(2, attempt)); // 80,160,320,640,1000...
  const jitter = Math.floor(Math.random() * capBase);
  return new Promise(r => setTimeout(r, capBase + jitter));
}
// ★ 楽観ロック(CAS): app_state への「全書き込みの単一入口」。 lost update(古いデータで新しいデータを上書き)を防ぐ。
//   mutate(currentData|null) は「保存したい新しい data」を返す純関数(副作用なし・冪等に書くこと)。
//   フロー: ①最新の {data, version} を取得 → ②mutate → ③『DB側で原子的に』 version 一致を条件に UPDATE
//     (UPDATE ... SET data=:next, version=version+1 WHERE key=:key AND version=:base)。
//   ★ 競合判定は「返り行0件」で行う(JS側で version を比較して書く構造にはしない)。 0件=他端末が先に更新済み
//     → バックオフして①から再取得・再mutate・再試行(最大 opts.maxRetries 回, 既定5)。 上限で {ok:false}。
//   ★ 応答ロス→再試行での二重適用は、呼び出し側 mutate を「ID冪等」にして防ぐ(同IDが既存なら追加しない)。
// ★ 同一店舗(key)のCAS書き込みを直列化(同時に1本だけ)。
//   主保存経路が「全715件push」を短時間に複数撃つと、それらが自分同士でCAS衝突し、
//   リトライ上限超過(conflict-retries-exhausted = push-fail)で保存が失敗していた(今回の凍結の直接原因)。
//   関門をここ1箇所に絞り、前のCASが完了してから次を実行することで自己衝突を根絶する。
//   各CASは実行時に最新versionを取り直して再mutateするので、直列化しても内容は最新・正しい。
const _casChain = new Map(); // key -> Promise(直近CASの完了)
// ★ 2026-10-07(店舗報告「ずっと表示していると『問題が発生しました エラーコード5』で落ちる」=メモリ不足):
//   通信が途中で止まる(iPadのスリープ後・電波の切替など)と CAS の取得/書き込みがいつまでも終わらず、鎖の後ろに並んだ保存が
//   それぞれ店舗データ全体(数MB→画面上では数十MB)を抱えたまま溜まり続けていた。1回の通信に上限時間を付けて必ず決着させる。
//   (上限を過ぎた保存は失敗扱い → 呼び出し側の再試行・端末への控え(再送キュー)に乗るので内容は失われない)
const CAS_NET_TIMEOUT_MS = 90000;
function _casSignal() {
  try { if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(CAS_NET_TIMEOUT_MS); } catch {}
  try { const c = new AbortController(); setTimeout(() => { try { c.abort(); } catch {} }, CAS_NET_TIMEOUT_MS); return c.signal; } catch {}
  return undefined;
}
function _withSignal(q) { const sg = _casSignal(); return sg && q && typeof q.abortSignal === 'function' ? q.abortSignal(sg) : q; }
// ★ 2026-11-11 trial562(ユーザー「データが増えるたびに保存が長くなる。対策を」): 店舗データ本体の書き込みを gzip で圧縮して /api/state-cas 経由で送る。
//   ブラウザは送信(上り)を圧縮しないため、約2.5MB の JSON がそのまま流れていた(細い上りで 20〜40秒)。圧縮すると 1/6〜1/10。
//   使う条件: 職員の証がある・ブラウザに CompressionStream がある・大きさが 120KB 以上。サーバーが無い/落ちている/証が通らないときは
//   従来のブラウザ直接の update に自動で戻す(10分は圧縮経路を休む)。CAS の条件(version 一致の1行だけ)はサーバー側で同じ。
// ★ 2026-11-11 実測(テスト店舗 330KB): 圧縮経路は 1.7秒・直接は 0.7秒(関数の起動と1段の寄り道で約1秒増える)。小さい店舗・速い回線では直接の方が速いので、
//   400KB 以上のときだけ圧縮経路(実店舗は 1〜2.5MB)。検査用に localStorage tsumugiCasGzMin で下限を変えられる
const CAS_GZ_MIN = 400 * 1024;
const _casGzMin = () => { try { const v = Number(localStorage.getItem('tsumugiCasGzMin')); return v > 0 ? v : CAS_GZ_MIN; } catch { return CAS_GZ_MIN; } };
let _casGzOffUntil = 0;
export const casGzState = () => ({ offUntil: _casGzOffUntil, can: typeof CompressionStream !== 'undefined' && !!(_filesCtx && _filesCtx.staffToken) });
async function _gzipText(text) {
  const cs = new CompressionStream('gzip'); const stream = new Blob([text]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// 戻り値: { ok:true, version } 書けた / { conflict:true } 他端末が先に書いた / null = この経路は使えない(呼び出し側は従来の update へ)
async function _casUpdateViaApi(key, base, next) {
  try {
    if (typeof CompressionStream === 'undefined' || typeof fetch === 'undefined') return null;
    const tok = _filesCtx && _filesCtx.staffToken; if (!tok) return null;
    if (Date.now() < _casGzOffUntil) return null;
    const text = JSON.stringify({ key, base, data: next });
    if (text.length < _casGzMin()) return null;
    const t0 = Date.now(); const gz = await _gzipText(text); const t1 = Date.now();
    const sg = _casSignal();
    const r = await fetch('/api/state-cas', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'x-tsu-token': tok }, body: gz, ...(sg ? { signal: sg } : {}) });
    const rt = await r.text().catch(() => ''); let j = null; try { j = rt ? JSON.parse(rt) : null; } catch { j = null; }
    if (r.status === 404 || (j == null && /<html/i.test(rt))) { _casGzOffUntil = Date.now() + 10 * 60 * 1000; syncLog('push-gz-off', { why: 'no-server' }); return null; }
    if (r.status === 401 || r.status === 403) { _casGzOffUntil = Date.now() + 10 * 60 * 1000; syncLog('push-gz-off', { why: r.status }); return null; }
    if (!r.ok && j && /shrink-guard/.test(String(j.error || ''))) return { guard: 'shrink-guard', msg: String(j.error || '').slice(0, 120) }; // ★ 2026-11-24 trial633: サーバーの守りが断った(圧縮経路はそのまま使う)
    if (!r.ok || !j || j.ok !== true) { _casGzOffUntil = Date.now() + 10 * 60 * 1000; syncLog('push-gz-off', { why: r.status, err: j && j.error }); return null; }
    syncLog('push-gz', { raw: text.length, gz: gz.length, zipMs: t1 - t0, sendMs: Date.now() - t1, conflict: !!j.conflict });
    if (j.conflict) return { conflict: true };
    return { ok: true, version: Number(j.version) || (base + 1) };
  } catch (e) {
    if (e && e.name === 'AbortError') throw e; // 時間切れは従来どおり呼び出し側へ
    syncLog('push-gz-off', { why: 'error', err: String((e && e.message) || e).slice(0, 80) }); _casGzOffUntil = Date.now() + 10 * 60 * 1000; return null;
  }
}
async function supabaseCasUpdate(key, mutate, opts = {}) {
  if (!supabase || !key) return { ok: false, reason: 'no-supabase' };
  const prev = _casChain.get(key) || Promise.resolve();
  const next = prev.then(() => _casUpdateInner(key, mutate, opts),
                         () => _casUpdateInner(key, mutate, opts)); // 前が失敗しても次は必ず実行
  // 鎖として保持(未処理rejectを出さない)。呼び出し側へは next をそのまま返す。
  // ★ 2026-10-07: 鎖には「終わったこと」だけを残す(結果のデータ=店舗データ全体を鎖が持ち続けないように)
  _casChain.set(key, next.then(() => {}, () => {}));
  next.then((r) => { if (r && r.ok && !r.noop) tsuSyncBroadcast(key, r.version); }, () => {}); // ★ 2026-12-14: ほかの窓へ知らせる
  return next;
}
async function _casUpdateInner(key, mutate, opts = {}) {
  if (!supabase || !key) return { ok: false, reason: 'no-supabase' };
  const MAX = (opts.maxRetries != null) ? opts.maxRetries : 5;
  for (let attempt = 0; attempt <= MAX; attempt++) {
    // ① 最新の {data, version} を取得 (読めない=通信/RLSエラーは throw して呼び出し側で保存中止=既存データを守る)
    const { data: row, error: selErr } = await _withSignal(supabase
      .from('app_state').select('data, version').eq('key', key)).maybeSingle();
    if (selErr) throw new Error('cas select failed: ' + (selErr.message || selErr.code || 'unknown'));
    if (!row) {
      // 行が無い=新規作成 (唯一の非CAS経路: version 0 で insert のみ。 version を巻き戻さない)。
      const initData = mutate(null);
      if (initData == null) return { ok: true, version: 0, noop: true };
      const { data: ins, error: insErr } = await _withSignal(supabase
        .from('app_state').insert({ key, data: initData, version: 0 }).select('version'));
      if (!insErr && ins && ins.length) return { ok: true, data: initData, version: 0, created: true };
      // insert 失敗(別端末が同時に作成=一意制約) → 再取得して update 経路へ
      await _casBackoff(attempt); continue;
    }
    const base = Number(row.version) || 0;
    // ★ クラウドが持つ最大同期時刻を取り込んでから mutate する (時計が遅れた端末でも必ず勝てるようにする)
    observeRemoteClock(row.data && row.data.__clock ? row.data.__clock : maxRecordClock(row.data));
    const next = mutate(row.data || null);
    if (next == null) return { ok: true, version: base, base, noop: true };
    // ★ 2026-10-02(扇橋で毎秒1回以上の空回りの書き込みを確認): マージした結果がクラウドと「時刻の印(__clock)と
    //   最後に保存した端末(_lastSync)以外は同じ」なら書かない。書くと版だけが進み、他端末が受信→保存し直す、を
    //   2台で延々と繰り返し(通信を占有して保存失敗・画面の遅れの原因)、中身は何も変わっていなかった。
    if (opts.skipIfSame && row.data && sameStateIgnoringMeta(next, row.data)) {
      try { const _n = Date.now(); if (!_casUpdateInner._noopAt || _n - _casUpdateInner._noopAt > 30000) { _casUpdateInner._noopAt = _n; syncLog('push-noop', { v: base }); } } catch {}
      return { ok: true, version: base, base, noop: true, data: row.data };
    }
    // ★ 書き込むデータに「この時点での最大同期時刻」を刻む (次に読む端末がこれ以上へ時計を進める)
    try { next.__clock = Math.max(Number(row.data && row.data.__clock) || 0, syncNow()); } catch {}
    // ② 原子的CAS: WHERE key AND version=base の1行だけ更新(version+1)。 返り行で成否判定。
    // ★ trial562: まず圧縮してサーバー経由で書く(条件が合わなければ null → 従来のブラウザ直接)
    const _api = await _casUpdateViaApi(key, base, next);
    if (_api && _api.ok) return { ok: true, data: next, version: _api.version, base };
    if (_api && _api.conflict) { syncLog('cas-conflict', { attempt, base, via: 'api' }); await _casBackoff(attempt); continue; }
    if (_api && _api.guard) return { ok: false, reason: _api.guard, base, msg: _api.msg }; // ★ trial633: サーバーの守り(減る保存を断る)は失敗ではなく 'blocked' 扱いへ
    const { data: upd, error: updErr } = await _withSignal(supabase
      .from('app_state').update({ data: next, version: base + 1 })
      .eq('key', key).eq('version', base).select('version'));
    if (updErr && /shrink-guard/.test(String(updErr.message || updErr.hint || ''))) return { ok: false, reason: 'shrink-guard', base, msg: String(updErr.message || '').slice(0, 120) }; // ★ trial633
    if (updErr) throw new Error('cas update failed: ' + (updErr.message || updErr.code || 'unknown'));
    if (upd && upd.length > 0) return { ok: true, data: next, version: base + 1, base };
    // ③ 0件=競合(他端末が先に version を進めた) → バックオフして再取得・再mutate・再試行
    syncLog('cas-conflict', { attempt, base });
    await _casBackoff(attempt);
  }
  return { ok: false, reason: 'conflict-retries-exhausted' };
}
// ★ 上書きCAS: 新規店舗のBLANK初期化 と 全データ一括初期化(リセット) の【2箇所専用】。
//   ★注意: この経路の再試行は「再マージ」ではなく『再上書き』= 競合時は他端末の同時編集を捨てる(意図的な全置換)。
//     通常の保存はここを通らない(マージ経路 supabaseMergeAndSyncStateForStore を使う)。
//   呼び出し元: (1) App.jsx 新規店舗BLANK初期化 (2) App.jsx 全データ一括初期化リセット の2箇所のみ。
export async function supabaseSyncStateForStore(storeId, data) {
  if (!supabase || !storeId) return false;
  try {
    const sanitized = sanitizeForSync(data);
    const res = await supabaseCasUpdate(storeId, () => sanitized); // mutate は cloud を無視して常に上書き
    return !!(res && res.ok);
  } catch (e) {
    console.warn('[supabase] syncStateForStore exception', e);
    return false;
  }
}

// ★ 記録単位でマージしてから保存 (複数端末の同時編集でデータが消えないように)。
//   read-modify-write: クラウド最新を取得 → 記録配列を id 単位で「新しい _savedAt 優先」で統合 → 保存。
//   別々の利用者/日付/項目を同時に編集しても、お互いの記録が消えない (同じ記録の同時編集だけ後勝ち)。
// ★ 墓石アムネスティ(2026-08-07 南水元データ消失事故の復旧措置):
//   試作店で 7/17 に一括削除された193名分の墓石(利用者id 1〜193 + 紐づく記録墓石)が
//   8/7 01:25 に南水元のキーへ混入し、南水元の利用者47名(id 31〜77)が全端末で削除され続けた。
//   バックアップから利用者を書き戻しても、端末に残った墓石が pull/push の和集合マージで
//   再削除するため、南水元に限り「カットオフ時刻より古い墓石」を全種類読み捨てる。
//   カットオフ以後の正規の削除操作は新しい時刻が付くので、通常運用に影響しない。
const TOMB_AMNESTY_STORE = 'store_minamimizumoto';
const TOMB_AMNESTY_CUTOFF = 1786078800000; // 2026-08-07T05:00:00Z (JST 14:00)
// ★ 墓石の店舗タグ検証(2026-08-09 構造的防御):
//   同期を通った墓石(deletedIds)には出所店舗タグ(_store)を刻む。 検証時にタグが保存先店舗と
//   食い違う墓石一式は丸ごと読み捨てる = 万一将来のバグで他店の墓石がメモリ内に紛れ込んでも、
//   構造的に受け付けない(南水元事故と同型の混入への最終防壁)。 タグ無しの旧データは許容(後方互換)。
//   ※ _store は「idのマップ」ではなく文字列なので、キー巡回処理では必ずスキップすること。
export const validateTombStore = (storeId, tomb) => {
  if (!tomb || typeof tomb !== 'object') return tomb;
  if (tomb._store && tomb._store !== storeId) {
    try { syncLog('tomb-rejected-store-mismatch', { at: storeId, tagged: tomb._store }); } catch {}
    return {};
  }
  return tomb;
};

export const scrubAmnestyTombstones = (storeId, tomb) => {
  if (storeId !== TOMB_AMNESTY_STORE || !tomb || typeof tomb !== 'object') return tomb;
  let changed = false;
  const out = {};
  Object.keys(tomb).forEach(k => {
    const m = tomb[k];
    if (!m || typeof m !== 'object') { out[k] = m; return; }
    const kept = {};
    Object.keys(m).forEach(id => {
      const t = Number(m[id]) || 0;
      if (t >= TOMB_AMNESTY_CUTOFF) kept[id] = m[id]; else changed = true;
    });
    out[k] = kept;
  });
  return changed ? out : tomb;
};

// ★ 2026-11-24 trial624: 直近の保存(CAS)の「読んだ版(base)→書いた版(version)」。App はこれを見て、自分の保存の直後の取り直しを省く
export const tsuLastPushInfo = { key: '', base: -1, version: -1, noop: false, at: 0 };
export async function supabaseMergeAndSyncStateForStore(storeId, localData, opts = {}) { // ★ 2026-11-02: opts.allowEmpty(意図した減少のときだけ関所を通す)
  if (!supabase || !storeId) return false;
  let _blocked = null; // ★ 2026-11-02 水元店の事故: 関所で止めた理由(止めたら 'blocked' を返す・再送に積まない)
  // ★★ 店舗ゲート(2026-08-07 南水元事故の再発防止・二重防御の2枚目):
  //   ローカルデータに刻まれた店舗ID(_sbStoreId=最後にpullで反映した店舗)が保存先と食い違う場合、
  //   別店舗のスナップショットを丸ごと書き込む事故(墓石混入・利用者消失)になるため push を拒否する。
  //   _sbStoreId が無い旧データ/初回シードは従来どおり許可(後方互換)。
  if (localData && localData._sbStoreId && localData._sbStoreId !== storeId) {
    try { syncLog('push-blocked-store-mismatch', { to: storeId, from: localData._sbStoreId }); } catch {}
    try { console.warn('[supabase] push blocked: store mismatch', localData._sbStoreId, '->', storeId); } catch {}
    return false;
  }
  // id 単位マージ: 同じ id は _savedAt が新しい方を採用。 片方にしか無い id は残す。
  const mergeById = (localArr, cloudArr) => {
    const l = Array.isArray(localArr) ? localArr : [];
    const c = Array.isArray(cloudArr) ? cloudArr : [];
    const map = new Map();
    c.forEach(r => { if (r && r.id != null) map.set(String(r.id), r); });
    l.forEach(r => {
      if (!r || r.id == null) return;
      const k = String(r.id);
      const ex = map.get(k);
      // ローカルの方が新しい(または同点/未スタンプ)なら採用。 クラウドが明確に新しければ残す。
      if (!ex || (Number(r._savedAt) || 0) >= (Number(ex._savedAt) || 0)) map.set(k, (ex && r.kind === 'task') ? mergeTaskDone(r, ex) : r);
      else if (r.kind === 'task') map.set(k, mergeTaskDone(ex, r)); // ★ 2026-10-30: タスクの済み(回ごと)は両方の端末の分を日付ごとに新しい方で残す
    });
    return [...map.values()];
  };
  // ★ 同一idのレコードを「フィールド単位」でマージ (提供記録・日誌の送迎など)。
  //   別端末で違う項目(例: PCで気分/次回時間、iPadで体温)を入力した時、 レコード全体で新しい方を
  //   採用すると片方が消える。 → 非空を優先し、両方非空で異なる時だけ _savedAt が新しい方を採る。
  //   オブジェクト値(exercises・送迎の pick/drop 等)は中身をキー単位で結合する。
  const _isEmptyVal = (v) => v == null || v === '';
  // ★ _fieldTs の「新しい方が空=意図的削除」判定から除外する項目。 これらは画面側が正規化/派生で空を書くため、
  //   除外しないと『別端末で入力済みの値』が空で消える(下の非空優先の保護に必ず委ねる)。
  const FIELDTS_EXCLUDE = new Set([
    'nextDateOverride','nextTimeOverride','nextTimeOverrideFor', // 空=未設定(自動計算)
    'actualTime',                          // 空=施設の既定提供時間を使う(専用の入力UIが無い)
    'temp','bpUpSt','bpDnSt','bpUpEn','bpDnEn','plSt','plEn', // *_AM/*_PM からの旧形式互換の派生値
  ]);
  const mergeRecordFields = (a, b) => {
    if (!a) return b; if (!b) return a;
    const at = Number(a._savedAt) || 0, bt = Number(b._savedAt) || 0;
    const aNewer = at >= bt;
    // ★ フィールド単位の更新時刻。 「実際に触った項目」だけ時刻が付く(空にした=意図的削除も含む)。
    //   触っていない空欄は時刻が付かないので、下の「非空優先」保護に委ねる(古い端末の空欄で入力を消さない)。
    const _aFts = (a._fieldTs && typeof a._fieldTs === 'object') ? a._fieldTs : {};
    const _bFts = (b._fieldTs && typeof b._fieldTs === 'object') ? b._fieldTs : {};
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    keys.forEach(k => {
      if (k === '_savedAt' || k === '_fieldTs') return;
      const av = a[k], bv = b[k];
      // ★ スカラー項目で _fieldTs があれば「新しい方」を採用(意図的に空にした削除も反映)。 バイタルもこれで削除可能。
      //   オブジェクト値(exercises 等)は下のキー単位マージに任せる(_fieldTs 短絡しない)。
      //   ★ 例外(FIELDTS_EXCLUDE): 画面側が「ユーザー編集ではない正規化/派生」で空文字を書く項目は、
      //     _fieldTs で「新しい空欄=削除」と誤判定すると別端末の入力を消してしまう → 常に下の非空優先に委ねる。
      //     ・nextDateOverride/nextTimeOverride: 空欄=未設定(自動計算に任せる)
      //     ・actualTime: 空欄=施設の既定提供時間を使う(入力UIは無く、保存時に必ず空で再構築される)
      //     ・temp/bpUpSt/... (サフィックス無し): *_AM/*_PM からの旧形式互換の派生値(独立した削除意図を持たない)
      //     ※ *_AM/*_PM のバイタルは対象外にしない = 意図的な削除は従来どおり反映される。
      if (!FIELDTS_EXCLUDE.has(k)
          && !(av && typeof av === 'object') && !(bv && typeof bv === 'object')) {
        const _aft = Number(_aFts[k]) || 0, _bft = Number(_bFts[k]) || 0;
        if (_aft || _bft) {
          // ★ バイタル(体温/血圧/脈 の *_AM/*_PM)の空↔非空は特別扱い。
          //   ・空側が「厳密に新しい _fieldTs」を持つ＝入力済みの値を"はっきり消した"(明示クリア) → クリアを反映。
          //   ・空側に時刻が無い/古い＝"最初から空欄""正規化の空""うっかり保存" → 非空を絶対に守る(事故的な全消し防止)。
          //   ※ 空欄への _fieldTs は 0c02dee 以降「値→空の明示クリア」のときだけ付く(未入力→空では付かない)ため、
          //     この2条件で「意図的な削除」と「事故的な空」を安全に切り分けられる。
          const _isVitalK = /^(temp|bpUpSt|bpDnSt|bpUpEn|bpDnEn|plSt|plEn)(_|$)/.test(k);
          if (_isVitalK) {
            const _ae = _isEmptyVal(av), _be = _isEmptyVal(bv);
            if (_ae !== _be) {
              const _emptyFt = _ae ? _aft : _bft;   // 空側の _fieldTs
              const _fullFt  = _ae ? _bft : _aft;   // 非空側の _fieldTs
              if (_emptyFt > _fullFt) { out[k] = _ae ? av : bv; return; } // 明示クリアが新しい → クリアを反映
              out[k] = _ae ? bv : av; return;                            // それ以外 → 非空を守る
            }
          }
          out[k] = (_aft >= _bft) ? av : bv; return;
        }
      }
      // ★ 次回予定(nextDateOverride/nextTimeOverride)は「空欄=未設定(自動計算に任せる)」であり、
      //   「明示的な削除」と区別できない(1項目の保存でも記録全体の _savedAt が新しくなり、空欄も新しく見える)。
      //   別端末で入力済みの時間が、当端末の空欄保存で消える事故を防ぐため、非空を無条件優先する。
      if (k === 'nextDateOverride' || k === 'nextTimeOverride') {
        const ae = _isEmptyVal(av), be = _isEmptyVal(bv);
        if (ae && be) { out[k] = av; return; }
        if (ae !== be) { out[k] = ae ? bv : av; return; } // 非空を優先(空欄では消さない)
        out[k] = aNewer ? av : bv; // 両方入力あり → 新しい方
        return;
      }
      const aObj = av && typeof av === 'object' && !Array.isArray(av);
      const bObj = bv && typeof bv === 'object' && !Array.isArray(bv);
      if (aObj || bObj) {
        // ★ exercises 等のオブジェクト(=触った項目だけを保持)は、キー単位でマージ。
        //   新しい方が「明示的に空にした」項目(=キーはあるが空)は、より新しい場合クリアを反映する
        //   (○を消して保存→戻る問題の解消)。 触っていない項目はキー自体が無いので相手の値が残る。
        const ao = aObj ? av : {}, bo = bObj ? bv : {};
        // ★ 2026-11-25 1125d(○×が一瞬ついて消える): どちらが新しいかは、項目ごとの時刻(_fieldTs[k]・この端末で実際に触ったときだけ刻まれる)が
        //   あればそれで決める。記録全体の _savedAt だけで決めると、別端末が同じ方の記録(体温など)を少し後に保存しただけで、
        //   その端末の画面にあった空欄('')が「新しい空=消した」と扱われ、こちらで付けたばかりの○が消えていた。決まりは logic.js mergeObjKeys/pickObjNewer
        const _pk = pickObjNewer(aNewer, aNewer ? (at > bt) : (bt > at), _aFts[k], _bFts[k]);
        out[k] = mergeObjKeys(_pk.aNewer ? bo : ao, _pk.aNewer ? ao : bo, _pk.strict); return;
      }
      // ★ スカラー(特記/気分理由 等): 片方が空・片方が非空のとき。
      //   従来は無条件で「非空」を優先していたため、特記を削除して保存しても古い値が復活して消せなかった。
      //   → 「新しい方が(strictlyに)空にした」= 明示的な削除 のときはクリアを反映する。
      //   それ以外(古い/同時刻の空 vs 非空)は、非空を維持して「空データが入力済みを消す」事故を防ぐ。
      const aEmpty = _isEmptyVal(av), bEmpty = _isEmptyVal(bv);
      if (aEmpty && bEmpty) { out[k] = av; return; }
      if (aEmpty !== bEmpty) {
        // ★ バイタル(体温/血圧/脈)は「空欄で消えない=非空を無条件優先」。
        //   記録を保存すると未入力の欄にも新しい _savedAt が付くため、他端末で入力したバイタルを
        //   『未入力の空欄=削除』と誤判定して消してしまう事故(終了血圧が全端末で空になる等)を防ぐ。
        //   特記/気分理由 等は従来どおり「新しい方が明示的に空にした=削除」を反映する。
        const _isVital = /^(temp|bpUpSt|bpDnSt|bpUpEn|bpDnEn|plSt|plEn)(_|$)/.test(k);
        if (!_isVital) {
          const newerIsEmpty = aNewer ? aEmpty : bEmpty;
          const newerStrict = aNewer ? (at > bt) : (bt > at);
          if (newerIsEmpty && newerStrict) { out[k] = aNewer ? av : bv; return; } // 明示的削除を反映
        }
        out[k] = aEmpty ? bv : av; // 非空を維持(バイタルは常に)
        return;
      }
      out[k] = aNewer ? av : bv; // 両方非空の競合 → 新しい方
    });
    out._savedAt = Math.max(at, bt);
    // _fieldTs は両者の項目別 max を保持
    { const mf = {}; new Set([...Object.keys(_aFts), ...Object.keys(_bFts)]).forEach(k => { const t = Math.max(Number(_aFts[k]) || 0, Number(_bFts[k]) || 0); if (t) mf[k] = t; }); if (Object.keys(mf).length) out._fieldTs = mf; }
    // ★ プレーンのバイタル(temp/bpUpSt/…)は *_AM/*_PM からの派生値(旧形式互換)。 これを独立にマージすると
    //   上の「バイタルは非空優先」により、一度入った値が空にしても永久に消えない。 その結果
    //   「提供記録入力は空欄なのに連絡帳/月間表には古い値が出続ける」ことになる。
    //   AM/PM を持つ記録では、マージ後に必ず AM/PM から射影し直して整合させる(空なら空にする)。
    const _PLAIN_VITALS = ['temp','bpUpSt','bpDnSt','plSt','bpUpEn','bpDnEn','plEn'];
    const _nonEmpty = (v) => v != null && String(v) !== '';
    if (_PLAIN_VITALS.some(f => (`${f}_AM` in out) || (`${f}_PM` in out))) {
      // ★ 2026-09-30(不具合修正): 午前・午後の両方に値があるときは、振替の時間帯 → 後から入力した方(_fieldTs が新しい方) → 午前 の順で選ぶ。
      //   従来は常に午前を優先したため、午後に来た方の記録に午前の入力途中の値(例: 36.)が残っていると、連絡帳などにそちらが出ていた。
      const _fts = (out._fieldTs && typeof out._fieldTs === 'object') ? out._fieldTs : {};
      const _fa = (out.furikaeAmpm === 'AM' || out.furikaeAmpm === 'PM') ? out.furikaeAmpm : '';
      _PLAIN_VITALS.forEach(f => {
        const am = out[`${f}_AM`], pm = out[`${f}_PM`];
        if (am === undefined && pm === undefined) return; // AM/PM が無い項目は旧データなので触らない
        if (_nonEmpty(am) && _nonEmpty(pm)) {
          let pick = 'AM';
          if (_fa) pick = _fa;
          else if ((Number(_fts[`${f}_PM`]) || 0) > (Number(_fts[`${f}_AM`]) || 0)) pick = 'PM';
          out[f] = pick === 'PM' ? pm : am;
          return;
        }
        out[f] = _nonEmpty(am) ? am : (_nonEmpty(pm) ? pm : '');
      });
    }
    return out;
  };
  const mergeByIdFieldLevel = (localArr, cloudArr) => {
    const map = new Map();
    (Array.isArray(cloudArr) ? cloudArr : []).forEach(r => { if (r && r.id != null) map.set(String(r.id), r); });
    (Array.isArray(localArr) ? localArr : []).forEach(r => { if (r && r.id != null) { const ex = map.get(String(r.id)); map.set(String(r.id), ex ? mergeRecordFields(ex, r) : r); } });
    return [...map.values()];
  };
  // ★ 利用者マスタのフィールド補完マージ (端末間のデータ消失対策)。
  //   ローカル(編集端末)を基準にしつつ、ローカルで「空欄」の項目だけクラウドの値で補完する。
  //   → 別端末で運動メニュー(規定数値)・送迎時間を入力しても、古いスナップショットの端末が
  //     保存した際に上書き消去されるのを防ぐ。 ローカルに無い利用者は復活させない(=削除は保持)。
  const FAMILY_CONTACT_FIELDS = new Set(FAMILY_CONTACT_FL); // ★ 1128a/trial659: 一覧は portalLogic.js に(取り込みの側と共通)
  // ★ 利用者の「フィールド単位で時刻(_fieldTs)保護」する項目。 利用者を1項目編集して _savedAt 全体が
  //   更新されても、これらの項目は触っていなければ古い端末の保存で巻き戻らない(基本利用日/送迎/緊急連絡先)。
  // ★ cm系(担当ケアマネ)を追加(2026-09-03): 「担当を変更」が刻印なし=非保護で、別端末の古いスナップショット
  //   保存で担当情報が巻き戻り消えていた(試作店で担当欄がクラウドから消失した実例)。
  // ★ 2026-10-13(西馬込店の報告「個別運動の既定を未設定にして保存しても戻る」): 個別運動の既定/メニューも項目別(新しい方が空でも採用)。従来は空欄をクラウドの旧値で補完していた
  const PATIENT_FIELDLEVEL = new Set(PATIENT_FIELDLEVEL_KEYS); // ★ 2026-10-29: 建物名・部屋番号も(部屋番号を空にして建物名へ移したのが戻らないように)。電話・住所・メール・既往歴など基本情報の文字の項目も(PATIENT_TEXT_FL・消しても戻らないように) ★ 1128a/trial659: 一覧は portalLogic.js の PATIENT_FIELDLEVEL_KEYS(項目を足すときはそちらへ)
  // ★ 削除済み書類の墓石を両端末ぶん合算する。 _delDocs = { "<書類id>": 削除時刻(ms) }
  //   和集合(union)マージは「追加を失わない」代わりに削除を必ず復活させるため、墓石で除外する。
  const _mergeDocTombs = (...srcs) => {
    const t = {};
    srcs.forEach(s => { if (s && typeof s === 'object') Object.keys(s).forEach(id => { const v = Number(s[id]) || 0; if (v >= (t[id] || 0)) t[id] = v; }); });
    return t;
  };
  const mergePatientBackfill = (lpArg, cpArg) => {
    // 墓石はローカル/クラウド双方の和集合。 どちらかで削除された書類は復活させない。
    const _tomb = _mergeDocTombs(cpArg && cpArg._delDocs, lpArg && lpArg._delDocs);
    const _isDead = (id) => id != null && !!_tomb[String(id)];
    if (!cpArg) return lpArg; if (!lpArg) return cpArg;
    // ★ 新しい方(_savedAt)を基準(lp)にし、古い方(cp)で空欄のみ補完する。
    //   これが無いと、古いスナップショットの端末が保存した際に、新しい端末で編集した
    //   「サービス提供内容」等が古い値へ巻き戻ってしまう。 _savedAt が無い旧データは
    //   従来どおりローカル(編集端末)基準 (後方互換)。
    const _lT = Number(lpArg._savedAt) || 0, _cT = Number(cpArg._savedAt) || 0;
    const lp = (_cT > _lT) ? cpArg : lpArg;   // 新しい方
    const cp = (_cT > _lT) ? lpArg : cpArg;   // 古い方(補完元)
    // ★ フィールド単位時刻(生ローカル/雲の _fieldTs を使う。 _savedAt の入れ替えとは独立)
    const _lFts = (lpArg._fieldTs && typeof lpArg._fieldTs === 'object') ? lpArg._fieldTs : {};
    const _cFts = (cpArg._fieldTs && typeof cpArg._fieldTs === 'object') ? cpArg._fieldTs : {};
    const out = { ...lp };
    out._savedAt = Math.max(_lT, _cT);
    // ★ 2026-11-16 1116d: 緊急連絡先は「項目時刻の新しい一覧+ご家族の登録で入った分(墓石に無ければ)」(portalLogic.mergeEmergencyContacts)。
    //   従来はオブジェクト配列=新しい方の一覧が丸ごと勝ち、取り込み前の端末の保存でご家族の登録が消えていた
    const _ecm = mergeEmergencyContacts(lpArg, cpArg, lp === lpArg);
    // _fieldTs は両者の max を保持
    { const mf = {}; new Set([...Object.keys(_lFts), ...Object.keys(_cFts)]).forEach(k => { const t = Math.max(Number(_lFts[k]) || 0, Number(_cFts[k]) || 0); if (t) mf[k] = t; }); if (Object.keys(mf).length) out._fieldTs = mf; }
    // ★ 利用状態(status/pauseHistory)は statusUpdatedAt が新しい方を「まとめて」採用する。
    //   利用者フィールドには _savedAt が無く先勝ち/後勝ちが曖昧なため、古い端末の保存で
    //   「休止」が「利用中」に巻き戻る不具合が起きていた。 時刻の新しい状態を必ず優先する。
    const _lStatT = Number(lp.statusUpdatedAt) || 0, _cStatT = Number(cp.statusUpdatedAt) || 0;
    const _statusTimed = !!(_lStatT || _cStatT);
    if (_statusTimed) {
      const src = (_cStatT > _lStatT) ? cp : lp; // 同点/未設定はローカル優先
      out.status = src.status;
      out.pauseHistory = src.pauseHistory;
      out.statusUpdatedAt = Math.max(_lStatT, _cStatT);
    }
    const keys = new Set([...Object.keys(lp), ...Object.keys(cp)]);
    keys.forEach(k => {
      if (k === '_savedAt' || k === '_fieldTs') return;
      // 状態は上で時刻優先で確定済みなら、下の汎用処理はスキップ
      if (_statusTimed && (k === 'status' || k === 'pauseHistory' || k === 'statusUpdatedAt')) return;
      if (k === 'emergencyContacts') { if (_ecm.emergencyContacts !== undefined) out[k] = _ecm.emergencyContacts; return; } // ★ 2026-11-16 1116d
      if (k === '_deletedEC') { if (_ecm._deletedEC.length) out[k] = _ecm._deletedEC; return; }
      // ★ フィールド単位保護対象 かつ どちらかに _fieldTs があれば、その項目だけ新しい方を採用(生ローカル/雲を参照)。
      //   これで「別項目を編集した古い端末」が基本利用日/送迎/緊急連絡先を巻き戻さない。 時刻が無い項目は従来処理へ。
      // ★ 2026-11-29 trial663: 基本利用日と その変更履歴は 2 つで 1 組(portalLogic.schedHistTs)。組の時刻が新しい側から 2 つとも採る。
      //   これまでは 曜日=項目の時刻・履歴=利用者を最後に保存した側 と別々に決めていたので、ほかの項目を直した別の端末の保存で
      //   「先の日付の変更」の履歴だけが消え、変更の日が来る前から新しい曜日で動くことがあった。時刻が同じ・どちらにも無いときは従来どおり
      if (k === 'scheduleAmPm' || k === 'scheduleChangeHistory') {
        const _l = schedHistTs(_lFts), _c = schedHistTs(_cFts);
        if (_l !== _c) { const _v = (_l > _c) ? lpArg[k] : cpArg[k]; if (_v === undefined) delete out[k]; else out[k] = _v; return; }
      }
      if (PATIENT_FIELDLEVEL.has(k)) {
        const _lft = Number(_lFts[k]) || 0, _cft = Number(_cFts[k]) || 0;
        if (_lft || _cft) { out[k] = (_lft >= _cft) ? lpArg[k] : cpArg[k]; return; }
      }
      const lv = lp[k], cv = cp[k];
      // ★ 書類(介護保険証/負担割合証)と更新ログ: 両端末の追加を失わないよう id 単位で和集合マージ。
      //   docUpdates は既読フラグ(readOffice/readCm)を両者で OR (どちらかが既読なら既読)。
      if (k === 'docInsurance' || k === 'docBurden' || k === 'docUpdates') {
        const la = Array.isArray(lv) ? lv : [], ca = Array.isArray(cv) ? cv : [];
        if (!la.length && !ca.length) return;
        const byId = new Map();
        // ★ 墓石にある id は復活させない (削除がクラウド側の残存で戻る不具合の恒久対策)
        ca.forEach(d => { if (d && d.id != null && !_isDead(d.id)) byId.set(String(d.id), d); });
        la.forEach(d => {
          if (!d || d.id == null || _isDead(d.id)) return;
          const key = String(d.id), prev = byId.get(key);
          if (prev && k === 'docUpdates') byId.set(key, { ...prev, ...d, readOffice: !!(prev.readOffice || d.readOffice), readCm: !!(prev.readCm || d.readCm) });
          else byId.set(key, d);
        });
        out[k] = [...byId.values()];
        return;
      }
      // ★ 介護度/負担割合の変更履歴。
      // ★ 2026-11-27 1128a/trial657(ユーザー「同じものが 2 個 変更履歴に入った」): これまでは「1 文字でも違えば別の行」の和集合で、
      //   終了日を入れた・直した行が前の形と 2 つ残り、消した行も戻っていた。
      //   ① 項目の時刻(_fieldTs)が新しい側があれば、その一覧を丸ごと採る(直し・削除がそのまま通る)
      //   ② 時刻が同じ・どちらにも無い(これまでのデータ)ときは、両方を合わせる(足した分を落とさない)
      //   ③ どちらの場合も、同じ「値 + 開始日」の行は 1 件にまとめる(portalLogic.histDedup)
      if (k === 'careLevelHistory' || k === 'costBurdenHistory') {
        const la = Array.isArray(lpArg[k]) ? lpArg[k] : [], ca = Array.isArray(cpArg[k]) ? cpArg[k] : [];
        const _lft = Number(_lFts[k]) || 0, _cft = Number(_cFts[k]) || 0;
        if (_lft > _cft) { out[k] = histDedup(la); return; }
        if (_cft > _lft) { out[k] = histDedup(ca); return; }
        if (!la.length && !ca.length) return;
        out[k] = histDedup([...ca, ...la]); return;
      }
      // ★ scheduleAmPm(基本利用日)は「無し」も意図的な設定値。 index 単位の空欄補完をすると、
      //   ある曜日を「無し」にしても クラウドの旧値(AM/PM)で復活してしまう。 最後の編集(ローカル)を優先する。
      if (k === 'scheduleAmPm') { out[k] = (lv !== undefined) ? lv : cv; return; }
      // ★ 緊急連絡先(代表家族)の各項目は「空欄=意図的な削除」。 空欄補完でクラウドの旧値から復活すると、
      //   削除しても数秒後に戻る不具合になる。 新しい方(_savedAt優先の lp)の値を採用し、空欄なら空欄のままにする。
      if (FAMILY_CONTACT_FIELDS.has(k)) { out[k] = (lv !== undefined) ? lv : cv; return; }
      const lObj = lv && typeof lv === 'object' && !Array.isArray(lv);
      const cObj = cv && typeof cv === 'object' && !Array.isArray(cv);
      // プレーンオブジェクト(plannedExercises 等): キー単位で「ローカル空欄のみクラウドで補完」
      if (lObj || cObj) {
        const lo = lObj ? lv : {}, co = cObj ? cv : {};
        const mo = { ...lo };
        Object.keys(co).forEach(kk => { if (_isEmptyVal(mo[kk]) && !_isEmptyVal(co[kk])) mo[kk] = co[kk]; });
        // ★ personalFile(介護保険証/負担割合証のメタ・フェイスシート・担当者会議 等)はサブキー単位で
        //   _fieldTs['pf:'+kk] の新しい方を採用する。 これで別項目を触った古い端末が、他店の保険証/フェイスシート
        //   更新を「新しい利用者スナップショット」の名目で巻き戻す不具合を防ぐ。 assessment は下の和集合に委ねる。
        if (k === 'personalFile') {
          const _lpf = (lpArg.personalFile && typeof lpArg.personalFile === 'object') ? lpArg.personalFile : {};
          const _cpf = (cpArg.personalFile && typeof cpArg.personalFile === 'object') ? cpArg.personalFile : {};
          new Set([...Object.keys(_lpf), ...Object.keys(_cpf)]).forEach(kk => {
            if (kk === 'assessment' || kk === 'assessments') return; // ★ trial778: assessments(保存した回)は下で回ごとに付き合わせる
            const lft = Number(_lFts['pf:' + kk]) || 0, cft = Number(_cFts['pf:' + kk]) || 0;
            if (lft || cft) mo[kk] = (lft >= cft) ? _lpf[kk] : _cpf[kk];
          });
        }
        // ★ personalFile.assessment: 事業所/ケアマネ双方の編集を保持
        //   text は updatedAt が新しい方、files は id 単位で和集合。
        if (k === 'personalFile' && (lo.assessment || co.assessment)) {
          const la = lo.assessment || {}, ca = co.assessment || {};
          const byId = new Map();
          // ★ 墓石にある添付は復活させない
          (ca.files || []).forEach(d => { if (d && d.id != null && !_isDead(d.id)) byId.set(String(d.id), d); });
          (la.files || []).forEach(d => { if (d && d.id != null && !_isDead(d.id)) byId.set(String(d.id), d); });
          const newer = (String(ca.updatedAt || '') > String(la.updatedAt || '')) ? ca : la;
          mo.assessment = { ...la, ...ca, ...newer, files: [...byId.values()] };
        }
        // ★ 2026-12-19 trial778: アセスメントの保存した回(personalFile.assessments)は回(id)ごとに新しい方(2 台で別の回を足しても両方残る)
        if (k === 'personalFile' && (Array.isArray(lo.assessments) || Array.isArray(co.assessments))) mo.assessments = mergeAsmtRecs(lo.assessments, co.assessments);
        out[k] = mo; return;
      }
      // 配列: スカラー配列(pickupTimes/scheduleAmPm 等)は index 単位で空欄補完。 オブジェクト配列(履歴系)はローカル優先。
      if (Array.isArray(lv) || Array.isArray(cv)) {
        const la = Array.isArray(lv) ? lv : [], ca = Array.isArray(cv) ? cv : [];
        const bothScalar = la.every(x => x == null || typeof x !== 'object') && ca.every(x => x == null || typeof x !== 'object');
        if (bothScalar) {
          const n = Math.max(la.length, ca.length);
          const res = [];
          for (let i = 0; i < n; i++) { const a = la[i]; res[i] = !_isEmptyVal(a) ? a : (i < ca.length ? ca[i] : a); }
          out[k] = res; return;
        }
        out[k] = (lv !== undefined) ? lv : cv; return;
      }
      // スカラー: ローカルが空欄ならクラウドで補完 (それ以外はローカル維持)
      if (_isEmptyVal(lv) && !_isEmptyVal(cv)) out[k] = cv;
    });
    // ★ 墓石は必ず和集合で残す。 片方の端末が古い墓石を落とすと、その id がまた復活してしまうため。
    if (Object.keys(_tomb).length) out._delDocs = _tomb;
    return out;
  };
  try {
    // ★ 楽観ロック(CAS)経由: 「最新取得 → マージ → version一致でDB原子的更新」。 競合(返り行0)は自動で再取得・再マージ・再試行。
    //   読めない(通信/RLSエラー)は supabaseCasUpdate 内で throw → 下の catch で保存中止(既存データを守る)。
    // ★ 通常保存は端末が増えるほど競合しやすい(自動保存1.2秒＋4秒ポーリング)。 既定5回だと
    //   混み合った時に「上限到達=保存失敗」になりやすいので、この経路だけ再試行を厚くする。
    const _casRes = await supabaseCasUpdate(storeId, (cloud) => {
    // ★ 2026-11-02 水元店の事故の恒久対策: クラウドに利用者がいるのに、端末が「利用者0」「読み込み前」「急減」の状態なら何も書かない(null=書かない)。
    //   どの呼び出し元(保存・更新ボタンの直前・再送・pull の保持)からでも必ずここを通るので、起動直後の空の状態が全店のデータを消すことは二度と起きない
    { const _g = pushEmptyGuard(storeId, localData, cloud, opts); if (_g) { _blocked = _g; return null; } }
    // クラウドが空(=新規店舗) ならそのまま(初回作成)
    // ★ 2026-11-09 1109d(テスト店舗が空になった): 行が無い/空に見えるのは「新規店舗」とは限らない(権限・証の期限切れで読めないだけのことがある)。
    //   新規店舗の最初の行は pull 側(checkAndPull の BLANK 初期化・サーバーで行の有無を確かめてから)が作るので、ふつうの保存ではここで作らない(書かずに次の機会へ)
    if (!cloud || Object.keys(cloud).length === 0) { _blocked = { reason: 'cloud-missing', lp: Array.isArray(localData && localData.patients) ? localData.patients.length : 0, cp: 0 }; return null; }
    // 記録系の配列は id 単位でマージ (どちらの端末の記録も残す)。
    // ※ patients/systemSettings は _savedAt が無く、 record 保存時に誤って古い内容で
    //   上書きする恐れがあるためマージ対象に含めない (= 従来どおり編集端末の値を採用)。
    // ★ 2026-09-07: generalFaxTemplates(各種連絡の定型文)/adlRecords/storeMembers/trashedAnnouncements を追加。
    //   マージ対象外のキーはローカル優先で丸ごと置換されるため、片方の端末で消えた状態が他端末の追加を潰していた。
    const ARRAY_KEYS = ['ticketRecords','dailyLogs','monitoringRecords','fitnessRecords','initialReports','familyAnnouncements','familyPersonalAnnouncements','familyPhotos','kinouKeikakuRecords','seikatsuKinouRecords','kyomiKanshinRecords','tsushoKeikakuRecords','undoukiRecords','planSigns','scheduleEvents','faxHistory','auditLog','generalFaxTemplates','adlRecords','trashedAnnouncements'];
    // ★ 削除した記録の墓石(tombstone)を local+cloud で統合。 これが無いと「id単位の和集合マージ」で
    //   削除した記録がもう片方(クラウド)から復活してしまう。 墓石にあるidはマージ後に除外する。
    // ★ 店舗タグ検証: 他店タグ付きの墓石一式は和集合前に読み捨てる(validateTombStore 参照)
    const localTomb = validateTombStore(storeId, (localData && localData.deletedIds) || {});
    const cloudTomb = validateTombStore(storeId, (cloud && cloud.deletedIds) || {});
    const _rawTomb = {};
    ARRAY_KEYS.forEach(k => { _rawTomb[k] = { ...(cloudTomb[k] || {}), ...(localTomb[k] || {}) }; });
    // ★ 利用者本体の墓石も local+cloud で統合 (削除した利用者を別端末の push で復活させない)。
    _rawTomb.patients = { ...(cloudTomb.patients || {}), ...(localTomb.patients || {}) };
    // ★ 2026-11-27 1128a/trial657: 職員名簿の墓石も合わせる。1119e で名簿の合成(mergeStoreMembers)を入れたとき、ここに足していなかった
    //   → 下の合成に渡る墓石がいつも空になり、消した職員がクラウドの名簿から戻って書かれ、墓石もクラウドへ届かなかった(消した端末では消えたまま・ほかの端末では残る)
    _rawTomb.storeMembers = { ...(cloudTomb.storeMembers || {}), ...(localTomb.storeMembers || {}) };
    // ★ 墓石アムネスティ: 南水元に混入した他店の墓石(カットオフ前)を無効化してから、
    //   以降の除外フィルタ・push 内容の両方に使う(定義は scrubAmnestyTombstones 参照)
    const mergedTomb = scrubAmnestyTombstones(storeId, _rawTomb);
    mergedTomb._store = storeId; // ★ 出所店舗タグを刻印(以後この墓石は他店では受理されない)
    const merged = { ...localData, deletedIds: mergedTomb };
    // ★ 提供記録・日誌はフィールド単位でマージ (別端末で違う項目を入力しても消えない)。 他はid単位。
    const FIELD_MERGE_KEYS = new Set(['ticketRecords','dailyLogs']);
    ARRAY_KEYS.forEach(k => {
      // ★ 操作ログ方式へ移行済みのデータは、巨大JSON側では一切書き換えない(スナップショットとして凍結)。
      //   ここで書き換えると、操作ログと巨大JSONが同じデータを奪い合い、以前と同じ消失事故になる。
      //   実効状態 = このスナップショット + __snapRevision より新しい操作ログ。
      if (isOplogFrozen(k)) {
        // ★ 2026-09-21 軽量化(店舗指摘の「同期に失敗」頻発の根本対策): ticket_records テーブルが唯一の正のとき、
        //   巨大JSON側の凍結スナップショット(7/30時点・扇橋で734件=1.37MB)はどの端末も読まない死荷重なのに、
        //   push(読む→書く)と60秒ごとの pull で毎回往復していた。→ 凍結キーは空配列で保存し、app_state を軽くする。
        //   ・テーブル読込に失敗した端末(tableFailed)は凍結が外れて従来マージに戻るため、この分岐には来ない。
        //   ・家族アプリは app_state 読込後にテーブルの行を重ねる(fetchTicketRecordsSince)ので影響なし。
        merged[k] = (k === 'ticketRecords') ? [] : (Array.isArray(cloud[k]) ? cloud[k] : (Array.isArray(localData[k]) ? localData[k] : []));
        return;
      }
      const tomb = mergedTomb[k] || {};
      const arr = FIELD_MERGE_KEYS.has(k) ? mergeByIdFieldLevel(localData[k], cloud[k]) : mergeById(localData[k], cloud[k]);
      let _m = arr.filter(r => !(r && r.id != null && tomb[String(r.id)]));
      // ★ 変更ログは端末間でunion併合されるので肥大しないよう時刻降順で最新300件に制限
      if (k === 'auditLog') _m = _m.slice().sort((a,b)=>(Number(b&&b.at)||0)-(Number(a&&a.at)||0)).slice(0, 300);
      merged[k] = _m;
    });
    // ★ 利用者マスタ: 端末間で運動メニュー(規定数値)・送迎時間などが消えないよう、
    //   ローカル基準で「空欄の項目だけ」クラウドの値で補完する (削除は保持: ローカルに無い利用者は復活させない)。
    if (Array.isArray(localData.patients)) {
      const cloudPatMap = new Map((Array.isArray(cloud.patients) ? cloud.patients : []).map(p => [String(p.id), p]));
      const _patTomb = mergedTomb.patients || {};
      merged.patients = localData.patients
        .filter(lp => !(lp && lp.id != null && _patTomb[String(lp.id)])) // ★ 墓石にある利用者は除外(復活防止)
        .map(lp => { if (!lp || lp.id == null) return lp; const cp = cloudPatMap.get(String(lp.id)); return cp ? mergePatientBackfill(lp, cp) : lp; });
      // ★ 2026-11-09 1109c(南水元店: 15:00 に登録した新しい利用者(番号81)が、まだ取り込んでいない端末の保存で消えた):
      //   これまで「ローカルに無い利用者は復活させない」(端末基準)だったが、利用者の削除は墓石(deletedIds.patients)で管理しているので、
      //   クラウドにだけいて墓石に無い利用者=「他の端末が登録した方」。落とさずに残す(union)。連番(patientIdSeq)も大きい方にそろえる(戻ると同じ番号を使い回す)
      const _localIds = new Set(merged.patients.map(p => (p && p.id != null) ? String(p.id) : null).filter(Boolean));
      const _cloudOnly = (Array.isArray(cloud.patients) ? cloud.patients : []).filter(cp => cp && cp.id != null && !_localIds.has(String(cp.id)) && !_patTomb[String(cp.id)]);
      if (_cloudOnly.length) { merged.patients = [...merged.patients, ..._cloudOnly]; try { syncLog('push-keep-cloud-patients', { n: _cloudOnly.length, ids: _cloudOnly.map(p => p.id).slice(0, 20) }); } catch {} }
    }
    { const _ls = Number(localData.patientIdSeq) || 0, _cs = Number(cloud.patientIdSeq) || 0; if (_cs > _ls) merged.patientIdSeq = _cs; } // ★ 2026-11-09 1109c
    // ★ オブジェクトをフィールド単位でマージ。 各フィールドは _fieldTs[field] の新しい方を採用。
    //   _fieldTs が両者に無いフィールドは、全体 _updatedAt の新しい方(base)を採用(後方互換)。
    //   → 古い端末が別フィールドを1つ編集して _updatedAt を更新しても、触っていないフィールドは巻き戻らない。
    //   (これが「1項目直すと他が復活する / 数時間〜数日で戻る」不具合の恒久対策)。
    const mergeObjFieldLevel = (lo, co) => {
      if (!lo) return co; if (!co) return lo;
      const lT = Number(lo._updatedAt) || 0, cT = Number(co._updatedAt) || 0;
      const lFts = (lo._fieldTs && typeof lo._fieldTs === 'object') ? lo._fieldTs : {};
      const cFts = (co._fieldTs && typeof co._fieldTs === 'object') ? co._fieldTs : {};
      const base = (lT >= cT) ? lo : co;
      const out = { ...base };
      const keys = new Set([...Object.keys(lo), ...Object.keys(co)]);
      keys.forEach(k => {
        if (k === '_updatedAt' || k === '_fieldTs') return;
        // ★ 事業所情報(facilityInfo)はサブ項目単位でマージ(fi:<key> の新しい方を採用)。
        //   丸ごと新しい方だと、別のサブ項目を編集した端末が他端末の事業署名/住所/メール/提供時間等を
        //   巻き戻して「登録したのに消える」事故になるため。 刻印の無いサブ項目は非空を優先(空欄で消さない)。
        if (k === 'facilityInfo') {
          const lfi = (lo.facilityInfo && typeof lo.facilityInfo === 'object') ? lo.facilityInfo : {};
          const cfi = (co.facilityInfo && typeof co.facilityInfo === 'object') ? co.facilityInfo : {};
          const bfi = (base === lo) ? lfi : cfi, ofi = (base === lo) ? cfi : lfi;
          const m = { ...ofi, ...bfi }; // 既定: 新しい方を優先しつつ、相手にしか無いキーは残す
          new Set([...Object.keys(lfi), ...Object.keys(cfi)]).forEach(kk => {
            const lt = Number(lFts['fi:' + kk]) || 0, ct = Number(cFts['fi:' + kk]) || 0;
            if (lt || ct) { m[kk] = (lt > ct) ? lfi[kk] : (ct > lt) ? cfi[kk] : ((lfi[kk] !== '' && lfi[kk] != null) ? lfi[kk] : cfi[kk]); return; } // 刻印あり=新しい方(明示クリア含む)。★ 2026-10-14: 同時刻(刻印だけ引き継いだ側)は非空を優先
            const bv = bfi[kk], ov = ofi[kk]; // 刻印なし=新しい側優先・空なら相手の非空で補完(空欄で消さない)
            m[kk] = (bv !== '' && bv != null) ? bv : ((ov !== '' && ov != null) ? ov : bv);
          });
          out[k] = m; return;
        }
        const lft = Number(lFts[k]) || 0, cft = Number(cFts[k]) || 0;
        if (lft || cft) { out[k] = (lft >= cft) ? lo[k] : co[k]; }
        else if (!(k in base)) { out[k] = (k in lo) ? lo[k] : co[k]; }
      });
      const mFts = {};
      new Set([...Object.keys(lFts), ...Object.keys(cFts)]).forEach(k => { const t = Math.max(Number(lFts[k]) || 0, Number(cFts[k]) || 0); if (t) mFts[k] = t; });
      out._fieldTs = mFts; out._updatedAt = Math.max(lT, cT);
      return out;
    };
    // ★ systemSettings: フィールド単位マージ。 ケアマネ事業所/担当者は union で両端末の追加を保持。
    {
      const ls = localData.systemSettings, cs = cloud.systemSettings;
      if (ls || cs) {
        if (!ls || !cs) { merged.systemSettings = ls || cs; }
        else {
          const out = mergeObjFieldLevel(ls, cs);
          // ★ 削除の恒久反映(2026-08-31): 純unionだと片側で削除してもクラウド/他端末から必ず復活していた。
          //   systemSettings.cmTombstones = { キー: 削除時刻 } を両側の最大値で統合し、墓石のある項目は除外する。
          //   墓石より後に再追加された項目(_addedAt が墓石より新しい)だけ復活を許す(削除→再登録のケース)。
          const _lt = (ls.cmTombstones && typeof ls.cmTombstones === 'object') ? ls.cmTombstones : {};
          const _ct = (cs.cmTombstones && typeof cs.cmTombstones === 'object') ? cs.cmTombstones : {};
          const cmTombs = {};
          new Set([...Object.keys(_lt), ...Object.keys(_ct)]).forEach(k2 => { const t = Math.max(Number(_lt[k2]) || 0, Number(_ct[k2]) || 0); if (t) cmTombs[k2] = t; });
          if (Object.keys(cmTombs).length) out.cmTombstones = cmTombs;
          // ★ 追加を失わない配列は union(両端末の追加を保持。 同一キーはローカル優先)。
          const unionBy = (k, keyFn, combine) => {
            const a = Array.isArray(ls[k]) ? ls[k] : [], b = Array.isArray(cs[k]) ? cs[k] : [];
            if (!a.length && !b.length) return;
            const m = new Map();
            b.forEach(x => { const kk = keyFn(x); if (kk != null) m.set(kk, x); });
            a.forEach(x => { const kk = keyFn(x); if (kk != null) m.set(kk, (combine && m.has(kk)) ? combine(x, m.get(kk)) : x); });
            out[k] = [...m.values()].filter(x => { const kk = keyFn(x); const tt = kk != null ? (cmTombs[kk] || 0) : 0; return !tt || (Number(x && x._addedAt) || 0) > tt; });
          };
          // ★ 2026-11-27 trial654: 同じ事業所は従来どおり端末側優先だが、ふりがなだけは「書いた時刻(_kanaTs)」の新しい方を採る。
          //   ふりがなを入れる前から開いていた別の端末の保存で、入れたふりがなが消えないようにする(メールの _emailTs と同じ考え方)。
          unionBy('cmOffices', o => (o && o.name != null) ? `off|${String(o.name).trim()}` : null,
            (l, c) => { const lt = Number(l && l._kanaTs) || 0, ct = Number(c && c._kanaTs) || 0; return ct > lt ? { ...l, kana: (c && c.kana) || '', _kanaTs: ct } : l; });
          // ★ 2026-09-30(試験版): 同じ担当者は従来どおり端末側優先だが、メールだけは「書いた時刻(_emailTs)」の新しい方を採る。
          //   ケアマネ本人の登録や自動補完でクラウドに入ったメールが、古い端末の保存で消えないようにする(画面での変更・削除も時刻を刻む)。
          unionBy('careManagers', o => (o && (o.office != null || o.name != null)) ? `cm|${String(o.office||'').trim()}|${String(o.name||'').trim()}` : null,
            (l, c) => { const lt = Number(l && l._emailTs) || 0, ct = Number(c && c._emailTs) || 0; return ct > lt ? { ...l, email: (c && c.email) || '', _emailTs: ct } : l; });
          // ★ 2026-11-30 trial668(店舗データを軽くする 段 1): 名刺の写真を写真置き場へ移したあと、移す前の内容を持ったままの端末が保存しても、
          //   写真そのもの(base64)を店舗データへ戻さない。同じ名刺(id)がクラウドでは写真置き場にあるなら、そちらを採る(消す・足すには触れない)。
          if (Array.isArray(out.careManagers)) out.careManagers = cmCardsPreferStored(out.careManagers, cs.careManagers);
          merged.systemSettings = out;
        }
      }
    }
    // ★ 連絡帳設定(contactBookConfig=連絡事項/掲載期間/定型文)もフィールド単位マージ。
    //   丸ごと採用だと、古い端末が別項目を1つ触っただけで 連絡事項・掲載期間(〜8/31等)が
    //   その端末の古い内容で上書きされ、毎回巻き戻っていた。
    {
      const lc = localData.contactBookConfig, cc = cloud.contactBookConfig;
      if (lc || cc) {
        if (!lc || !cc) merged.contactBookConfig = lc || cc;
        else merged.contactBookConfig = mergeObjFieldLevel(lc, cc);
      }
    }
    // ★ 日誌設定(diarySettings=担当職員/送迎車/タイムスケジュール/送迎自動コピー)もフィールド単位マージ。
    //   古い端末が職員を1人足しただけで送迎自動コピー等が巻き戻るのを防ぐ。
    {
      const lc = localData.diarySettings, cc = cloud.diarySettings;
      if (lc || cc) {
        if (!lc || !cc) merged.diarySettings = lc || cc;
        else merged.diarySettings = mergeObjFieldLevel(lc, cc);
      }
    }
    // ★ 2026-10-28 施設休業日(holidays): 丸ごと手元で置き換えていたため、古い中身の端末の保存で他端末の登録が消えていた。
    //   編集した時刻(_holTs)の新しい方を採る(規則は logic.js の pickHolidays・pull と共通)。
    {
      const ph = pickHolidays(localData, cloud);
      if (ph.from === 'cloud') { merged.holidays = ph.holidays; try { syncLog('push-keep-cloud', { key: 'holidays', n: ph.holidays.length }); } catch {} }
      if (ph.ts) merged._holTs = ph.ts;
    }
    // ★ 2026-11-19 1119d: 売上(salesRecords)も月ごとに合成(古い端末の保存で本部の入力が消えないように。規則は logic.js の mergeSalesRecords・pull と共通)
    if (Array.isArray(localData.salesRecords) || Array.isArray(cloud.salesRecords)) merged.salesRecords = mergeSalesRecords(localData.salesRecords, cloud.salesRecords);
    // ★ 2026-11-19 1119e: 職員名簿・特記の家族表示・お知らせ既読も合成(丸ごと手元優先だと古い端末の保存で他端末の分が消える)
    if (Array.isArray(localData.storeMembers) || Array.isArray(cloud.storeMembers)) merged.storeMembers = mergeStoreMembers(localData.storeMembers, cloud.storeMembers, mergedTomb.storeMembers || {});
    if (localData.familyTokkiOverrides || cloud.familyTokkiOverrides) merged.familyTokkiOverrides = mergeFamilyTokkiOverrides(localData.familyTokkiOverrides, cloud.familyTokkiOverrides);
    if (localData.noticeReads || cloud.noticeReads) merged.noticeReads = mergeNoticeReads(localData.noticeReads, cloud.noticeReads);
    // ★ 休み連絡(faxDataStore=日付×利用者の連絡状態)は「日付|利用者」キー単位でマージし、同キーは新しい方(_updatedAt)。
    //   端末間で別々の人を編集しても消えないように。
    {
      const ls = (localData.faxDataStore && typeof localData.faxDataStore === 'object') ? localData.faxDataStore : null;
      const cs = (cloud.faxDataStore && typeof cloud.faxDataStore === 'object') ? cloud.faxDataStore : null;
      if (ls || cs) {
        const out = { ...(cs || {}) };
        Object.keys(ls || {}).forEach(k => {
          const lv = ls[k], cv = (cs || {})[k];
          if (!cv) { out[k] = lv; return; }
          const lt = Number(lv && lv._updatedAt) || 0, ct = Number(cv && cv._updatedAt) || 0;
          out[k] = (lt >= ct) ? lv : cv;
        });
        merged.faxDataStore = out;
      }
    }
    // ★ 各種連絡の下書き(generalFaxDraft)も「新しい方(_updatedAt)」を採用。
    {
      const lc = localData.generalFaxDraft, cc = cloud.generalFaxDraft;
      if (lc || cc) {
        const lt = Number(lc && lc._updatedAt) || 0, ct = Number(cc && cc._updatedAt) || 0;
        if (lt || ct) merged.generalFaxDraft = (lt >= ct) ? lc : cc;
        else merged.generalFaxDraft = lc || cc;
      }
    }
    // ★ 日誌(diaryLogs)は「日付_AMPM」キーのオブジェクト。 端末間で別々の日を編集しても消えないよう、
    //   キー単位で統合し、同じキーは _savedAt が新しい方(無ければ内容が多い方)を採用する。
    {
      const lLogs = (localData.diaryLogs && typeof localData.diaryLogs === 'object') ? localData.diaryLogs : null;
      const cLogs = (cloud.diaryLogs && typeof cloud.diaryLogs === 'object') ? cloud.diaryLogs : null;
      if (lLogs || cLogs) {
        const outLogs = { ...(cLogs || {}) };
        Object.keys(lLogs || {}).forEach(k => {
          const lv = lLogs[k], cv = (cLogs || {})[k];
          if (!cv) { outLogs[k] = lv; return; }
          const lt = Number(lv && lv._savedAt) || 0, ct = Number(cv && cv._savedAt) || 0;
          if (lt || ct) {
            // ★ フィールド単位: _fieldTs のある項目はその項目だけ新しい方を採用する。
            //   (古い端末の「1週間前の送迎の自動コピー」等が、他端末で入力済みの本物の送迎を潰さない)
            //   _fieldTs が無い項目は、従来どおりログ全体の _savedAt が新しい方(base)を採用。
            const lFts = (lv && lv._fieldTs && typeof lv._fieldTs === 'object') ? lv._fieldTs : {};
            const cFts = (cv && cv._fieldTs && typeof cv._fieldTs === 'object') ? cv._fieldTs : {};
            const base = (lt >= ct) ? lv : cv;
            const o = { ...base };
            new Set([...Object.keys(lv || {}), ...Object.keys(cv || {})]).forEach(kk => {
              if (kk === '_savedAt' || kk === '_fieldTs') return;
              const lft = Number(lFts[kk]) || 0, cft = Number(cFts[kk]) || 0;
              if (lft || cft) o[kk] = (lft >= cft) ? lv[kk] : cv[kk];
              else if (!(kk in base)) o[kk] = (kk in (lv || {})) ? lv[kk] : cv[kk];
            });
            const mf = {};
            new Set([...Object.keys(lFts), ...Object.keys(cFts)]).forEach(kk => { const t = Math.max(Number(lFts[kk]) || 0, Number(cFts[kk]) || 0); if (t) mf[kk] = t; });
            if (Object.keys(mf).length) o._fieldTs = mf;
            o._savedAt = Math.max(lt, ct);
            outLogs[k] = o;
          }
          else outLogs[k] = (JSON.stringify(lv).length >= JSON.stringify(cv).length) ? lv : cv; // 旧データ(時刻なし)のみ従来判定
        });
        merged.diaryLogs = outLogs;
      }
    }
    // ★ 送迎表(transportPlans)も「日付_AMPM」キーのオブジェクト(2026-09-12 試験版・送迎表基本版)。
    //   日誌と同様にキー単位で統合し、同じキーは _savedAt が新しい方を丸ごと採用する(項目単位分割はしない)。
    {
      const lTp = (localData.transportPlans && typeof localData.transportPlans === 'object') ? localData.transportPlans : null;
      const cTp = (cloud.transportPlans && typeof cloud.transportPlans === 'object') ? cloud.transportPlans : null;
      if (lTp || cTp) {
        const out = { ...(cTp || {}) };
        Object.keys(lTp || {}).forEach(k => {
          const lv = lTp[k], cv = (cTp || {})[k];
          if (!cv) { out[k] = lv; return; }
          const lt = Number(lv && lv._savedAt) || 0, ct = Number(cv && cv._savedAt) || 0;
          out[k] = (lt >= ct) ? mergeTpTelDone(lv, cv) : mergeTpTelDone(cv, lv); // ★ 連絡済だけは方ごとに新しい方
        });
        merged.transportPlans = out;
      }
    }
    // ★ 月別シフト(monthlyShifts)は { 月キー: { 利用者ID: シフト } } の入れ子。 端末間で別々の月/利用者を
    //   編集しても消えないよう、月→利用者 単位で統合する。 クラウドを土台に、ローカル(=編集端末)の利用者は
    //   ローカルを採用する。 appData は常にクラウド同期されておりローカルが最新のため、シフトの「削除」
    //   (振替の取り消し等)も正しく反映される(以前は「項目数が多い方」優先で、削除したシフトがクラウドから復活していた)。
    {
      const lMs = (localData.monthlyShifts && typeof localData.monthlyShifts === 'object') ? localData.monthlyShifts : null;
      const cMs = (cloud.monthlyShifts && typeof cloud.monthlyShifts === 'object') ? cloud.monthlyShifts : null;
      if (lMs || cMs) {
        // ★ 月間シフトは「利用者×月ごとの時刻(_msTs)」で新しい方を採用する。
        //   全体で1つの時刻(_msSavedAt)だと、別の利用者/月を1つ触っただけの古い端末が、
        //   他端末の振替まで「新しい」と誤判定して古い内容で上書きし戻してしまうため。
        //   時刻が無い(旧データ)ときのみ、全体の _msSavedAt で従来判定にフォールバック。
        const lTs = (localData._msTs && typeof localData._msTs === 'object') ? localData._msTs : {};
        const cTs = (cloud._msTs && typeof cloud._msTs === 'object') ? cloud._msTs : {};
        const lMsT = Number(localData._msSavedAt) || 0, cMsT = Number(cloud._msSavedAt) || 0;
        const localNewerGlobal = lMsT >= cMsT;
        const outMs = {}; const outTs = {};
        const monthKeys = new Set([...Object.keys(lMs || {}), ...Object.keys(cMs || {})]);
        monthKeys.forEach(mk => {
          const lm = (lMs && lMs[mk] && typeof lMs[mk] === 'object') ? lMs[mk] : {};
          const cm = (cMs && cMs[mk] && typeof cMs[mk] === 'object') ? cMs[mk] : {};
          const lmTs = (lTs[mk] && typeof lTs[mk] === 'object') ? lTs[mk] : {};
          const cmTs = (cTs[mk] && typeof cTs[mk] === 'object') ? cTs[mk] : {};
          const om = {}; const omTs = {};
          const pids = new Set([...Object.keys(lm), ...Object.keys(cm)]);
          const _lMonth = !!(lMs && lMs[mk] && typeof lMs[mk] === 'object'), _cMonth = !!(cMs && cMs[mk] && typeof cMs[mk] === 'object');
          pids.forEach(pid => {
            const hasL = Object.prototype.hasOwnProperty.call(lm, pid);
            const hasC = Object.prototype.hasOwnProperty.call(cm, pid);
            // 患者×月の時刻があればそれで判定。 無ければ全体時刻でフォールバック。
            // ★ 2026-12-02 1202b: 片方にしか無い行は、無い側の時刻が新しければ「消した」とみなして残さない(msMerge.js)
            const _pk = msPickPid({ hasL, hasC, lv: lm[pid], cv: cm[pid], lt: Number(lmTs[pid]) || 0, ct: Number(cmTs[pid]) || 0, localNewerGlobal, lMonth: _lMonth, cMonth: _cMonth });
            if (_pk.keep) om[pid] = _pk.value;
            // 時刻は「新しい方」を保持(両端末で存在すれば max)
            const _t = Math.max(Number(lmTs[pid]) || 0, Number(cmTs[pid]) || 0);
            if (_t) omTs[pid] = _t;
          });
          outMs[mk] = om;
          if (Object.keys(omTs).length) outTs[mk] = omTs;
        });
        merged.monthlyShifts = outMs;
        merged._msTs = outTs;
        merged._msSavedAt = Math.max(lMsT, cMsT);
      }
    }
    // ★ 勤務表(workSchedule): monthlyShifts と同方式で「スタッフ×月ごとの時刻(_wsTs)」で新しい方を採用。
    {
      const lWs = (localData.workSchedule && typeof localData.workSchedule === 'object') ? localData.workSchedule : null;
      const cWs = (cloud.workSchedule && typeof cloud.workSchedule === 'object') ? cloud.workSchedule : null;
      if (lWs || cWs) {
        const lTs = (localData._wsTs && typeof localData._wsTs === 'object') ? localData._wsTs : {};
        const cTs = (cloud._wsTs && typeof cloud._wsTs === 'object') ? cloud._wsTs : {};
        const lWsT = Number(localData._wsSavedAt) || 0, cWsT = Number(cloud._wsSavedAt) || 0;
        const localNewerGlobal = lWsT >= cWsT;
        const outWs = {}; const outTs = {};
        const monthKeys = new Set([...Object.keys(lWs || {}), ...Object.keys(cWs || {})]);
        monthKeys.forEach(mk => {
          const lm = (lWs && lWs[mk] && typeof lWs[mk] === 'object') ? lWs[mk] : {};
          const cm = (cWs && cWs[mk] && typeof cWs[mk] === 'object') ? cWs[mk] : {};
          const lmTs = (lTs[mk] && typeof lTs[mk] === 'object') ? lTs[mk] : {};
          const cmTs = (cTs[mk] && typeof cTs[mk] === 'object') ? cTs[mk] : {};
          const om = {}; const omTs = {};
          const sids = new Set([...Object.keys(lm), ...Object.keys(cm)]);
          sids.forEach(sid => {
            const hasL = Object.prototype.hasOwnProperty.call(lm, sid);
            const hasC = Object.prototype.hasOwnProperty.call(cm, sid);
            if (hasL && hasC) {
              const lt = Number(lmTs[sid]) || 0, ct = Number(cmTs[sid]) || 0;
              const useLocal = (lt || ct) ? (lt >= ct) : localNewerGlobal;
              om[sid] = useLocal ? lm[sid] : cm[sid];
            } else if (hasL) { om[sid] = lm[sid]; }
            else { om[sid] = cm[sid]; }
            const _t = Math.max(Number(lmTs[sid]) || 0, Number(cmTs[sid]) || 0);
            if (_t) omTs[sid] = _t;
          });
          outWs[mk] = om;
          if (Object.keys(omTs).length) outTs[mk] = omTs;
        });
        merged.workSchedule = outWs;
        merged._wsTs = outTs;
        merged._wsSavedAt = Math.max(lWsT, cWsT);
      }
    }
    // ★ ticketRecords は「患者+日付」で必ず1件に正規化。 旧ランダムid×新決定idの重複や、
    //   空欄の記録が入力済みの記録を上書きするのを防ぐ。 データが多い方(同点なら新しい方)を残す。
    // ★ 操作ログ方式に移行済みの場合、この正規化はスナップショットを書き換えてしまうので行わない。
    if (!isOplogFrozen('ticketRecords') && Array.isArray(merged.ticketRecords)) {
      const keyOf = (r) => `${r.patientId}|${r.date}|${r.year||recYearOf(r)||''}`; // ★ 2026-12-25: 年の無い古い記録は番号から年を読む(前の年の同じ日の記録と 1 件にまとめない)
      const FIELDS = ['temp_AM','temp_PM','bpUpSt_AM','bpUpSt_PM','bpDnSt_AM','bpDnSt_PM','plSt_AM','plSt_PM','bpUpEn_AM','bpUpEn_PM','bpDnEn_AM','bpDnEn_PM','plEn_AM','plEn_PM','massage','tokki','kibunArrival','kibunDeparture','actualTime'];
      const score = (r) => { let s=0; FIELDS.forEach(f=>{ if(r && r[f]) s++; }); if(r && r.exercises && Object.keys(r.exercises).length) s+=Object.keys(r.exercises).length; if(r && r.status && r.status!=='出席') s+=1; return s; };
      const best = new Map();
      merged.ticketRecords.forEach(r => {
        if (!r || r.patientId == null || !r.date) return;
        const k = keyOf(r); const ex = best.get(k);
        if (!ex) { best.set(k, r); return; }
        // ★ 同一「患者+日付」が複数idに分かれていても、丸ごと片方を捨てずフィールド単位で統合する。
        //   (旧: score が高い方のレコードを採用 → 次回お迎え時間など score 対象外のフィールドが消えていた)
        best.set(k, mergeRecordFields(ex, r));
      });
      merged.ticketRecords = [...best.values()];
    }
    // ★ お知らせの既読(スタッフ単位)は「和集合」で統合する。 どちらの端末で既読にしても
    //   既読のまま残り、片方の端末の古い状態で未読に戻らないようにする。
    {
      const lo = localData.noticeReads, co = cloud.noticeReads;
      if (lo || co) {
        const out = {};
        new Set([...Object.keys(lo || {}), ...Object.keys(co || {})]).forEach(k => {
          const a = Array.isArray(lo && lo[k]) ? lo[k] : [];
          const b = Array.isArray(co && co[k]) ? co[k] : [];
          out[k] = [...new Set([...b.map(String), ...a.map(String)])].slice(-1000);
        });
        merged.noticeReads = out;
      }
    }
    // ★ 2026-11-10 trial545(ユーザー承認「『消える』変化は自動では書かない」): 合成の結果がクラウドより減る(墓石なし)なら書かない=最後の網。
    //   意図した減少(allowEmpty=全削除など)は通す。止めたら 'blocked'(再送に積まない)・理由は syncHealth.lastError='blocked-shrink'
    if (!(opts && opts.allowEmpty)) {
      const _sk = pushShrinkGuard(merged, cloud, mergedTomb, ['patients', ...ARRAY_KEYS.filter(k => k !== 'auditLog' && !isOplogFrozen(k))]);
      if (_sk) { _blocked = _sk; return null; }
    }
    return sanitizeForSync(merged);
    }, { maxRetries: 12, skipIfSame: true }); // supabaseCasUpdate の mutate 終わり (2台同時編集の競合に耐えるため厚め・中身が同じなら書かない)
    if (_blocked) { // ★ 2026-11-02: 関所で止めた(クラウドは無傷)。失敗(false)とは区別して 'blocked' を返す=再送キューに積まず、呼び出し側は案内だけ出す
      syncHealth.lastFailAt = Date.now(); syncHealth.lastError = 'blocked-' + _blocked.reason;
      try { syncLog('push-blocked-empty', _blocked); } catch {}
      try { console.warn('[supabase] push blocked (data not loaded / empty patients):', _blocked); } catch {}
      return 'blocked';
    }
    if (_casRes && _casRes.ok === false && _casRes.reason === 'shrink-guard') { // ★ 2026-11-24 trial633: サーバー側の守り(docs/sql/20261122_app_state_shrink_guard.sql)が断った → 端末の関所と同じ 'blocked'(再送に積まない・案内して最新を取り込む)
      syncHealth.lastFailAt = Date.now(); syncHealth.lastError = 'blocked-shrink';
      try { syncLog('push-blocked-server', { msg: _casRes.msg || '' }); } catch {}
      return 'blocked';
    }
    const _ok = !!(_casRes && _casRes.ok);
    if (_ok) { try { Object.assign(tsuLastPushInfo, { key: storeId, base: Number(_casRes.base), version: Number(_casRes.version), noop: !!_casRes.noop, at: Date.now() }); } catch {} } // ★ trial624
    if (_ok) { syncHealth.lastOkAt = Date.now(); if (!_casRes.noop) syncLog('push-ok', { v: _casRes.version }); }
    else { syncHealth.lastFailAt = Date.now(); syncHealth.lastError = (_casRes && _casRes.reason) || 'unknown'; syncLog('push-fail', { reason: syncHealth.lastError }); }
    return _ok;
  } catch (e) {
    console.warn('[supabase] mergeAndSync exception', e);
    syncHealth.lastFailAt = Date.now();
    syncHealth.lastError = String((e && e.message) || e);
    syncLog('push-error', { err: syncHealth.lastError });
    return false;
  }
}

// ★ 軽量チェック用(2026-08-30): updated_at だけを取得する。 4秒ポーリングで毎回フルデータ(数MB)を
//   取得・解析していたのが長時間表示でのメモリ肥大→WebViewクラッシュ(エラーコード5)の主因だったため、
//   変化が無ければフル取得をスキップできるようにする。 エラー時はthrow(呼び出し側でフル取得にフォールバック)。
export async function supabaseLoadStateMetaForStore(storeId) {
  if (!supabase || !storeId) return null;
  const { data, error } = await supabase
    .from('app_state')
    .select('updated_at, version') // ★ 2026-11-24 trial624: 版も読む(変化なしの判定は版で)
    .eq('key', storeId)
    .maybeSingle();
  if (error) throw new Error('loadStateMeta failed: ' + (error.message || error.code || 'unknown'));
  return data; // 行が無ければ null
}

export async function supabaseLoadStateForStore(storeId) {
  if (!supabase || !storeId) return null;
  // ★ 重要: 通信エラー (529 Overloaded / ネットワーク断 / RLS) のときは null を返さず必ず throw する。
  //   null を返すと呼び出し側が「行が無い = 新規店舗」と誤認し、空(BLANK)データで
  //   既存のクラウドデータを上書き消去してしまう (データ消失バグの原因)。
  //   「行が本当に無い (新規店舗)」場合のみ data=null を返す (maybeSingle は error=null)。
  const { data, error } = await supabase
    .from('app_state')
    .select('data, updated_at, version') // ★ 2026-11-24 trial624: 版も読む
    .eq('key', storeId)
    .maybeSingle();
  if (error) {
    console.warn('[supabase] loadStateForStore error', error);
    throw new Error('loadStateForStore failed: ' + (error.message || error.code || 'unknown'));
  }
  // ★ pull でもクラウドの最大同期時刻を取り込む (編集を始める前に自分の時計を追いつかせる)
  try { const d = data && data.data; observeRemoteClock(d && d.__clock ? d.__clock : maxRecordClock(d)); } catch {}
  return data; // 行が無ければ null (= 真の新規店舗)。 それ以外は { data, updated_at }
}

// =========================================================
// 全店共通ポリシー (つむぎ管理局が編集 → 予約キー __tsumugi_global__ の app_state に保存し、各店が読む)
//   ※ stores テーブルとは別なので「偽店舗」は一覧に出ない。
// =========================================================
export const GLOBAL_STATE_KEY = '__tsumugi_global__';
export async function supabaseLoadGlobalPolicies() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('data')
      .eq('key', GLOBAL_STATE_KEY)
      .maybeSingle();
    if (error) { console.warn('[supabase] loadGlobalPolicies error', error); return null; }
    return (data && data.data && data.data.policies) ? data.data.policies : null;
  } catch (e) { console.warn('[supabase] loadGlobalPolicies exception', e); return null; }
}
// ★ 2026-12-05 trial695: 保存の直前の読み直し用。読めなかったときは「空」を返さずに止める(空に今回の 1 項目だけ足して保存すると、ほかの全店共通の設定が消える)
export async function supabaseLoadGlobalPoliciesStrict() {
  if (!supabase) throw new Error('クラウドに接続できません');
  const { data, error } = await supabase.from('app_state').select('data').eq('key', GLOBAL_STATE_KEY).maybeSingle();
  if (error) throw new Error('全店共通の設定を読めませんでした（通信エラー）。電波のよいところで、もう一度お試しください');
  return (data && data.data && data.data.policies) ? data.data.policies : null;
}
export async function supabaseSaveGlobalPolicies(policies) {
  if (!supabase) return false;
  try {
    // ★ CAS経由: 既存の共通レコードに policies だけ差し替え(将来の共通データがあれば保持)。 競合時は再取得して再適用。
    const _now = Date.now();
    const res = await supabaseCasUpdate(GLOBAL_STATE_KEY, (cur) => {
      const base = (cur && typeof cur === 'object') ? cur : {};
      return { ...base, policies, _updatedAt: _now };
    });
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] saveGlobalPolicies exception', e); return false; }
}

// =========================================================
// 全店共通 LIFE傷病名マスタ (つむぎ管理局がCSV取込 → 予約キーに保存し、全店の病名検索が読む)
//   ★ 置き換え式: 常に最新1版だけを保持する(取込を繰り返しても古い版は残らず、容量は増えない)。
//   ★ 店舗の同期(pull/push)とは独立した専用キーなので、同期速度・店舗データ容量には影響しない。
//   ★ 過去に計画書へ入力済みのコード・病名はレコード側(rec.life)に保存されるため、
//     マスタを入れ替えても表示・CSV出力は変わらない(マスタは検索候補にだけ使う)。
// =========================================================
export const DISEASE_MASTER_KEY = '__tsumugi_disease_master__';
export async function supabaseLoadDiseaseMaster() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('app_state')
      .select('data')
      .eq('key', DISEASE_MASTER_KEY)
      .maybeSingle();
    if (error) { console.warn('[supabase] loadDiseaseMaster error', error); return null; }
    const d = data && data.data;
    return (d && Array.isArray(d.items) && d.items.length) ? d : null;
  } catch (e) { console.warn('[supabase] loadDiseaseMaster exception', e); return null; }
}
export async function supabaseSaveDiseaseMaster(payload) {
  if (!supabase) return false;
  try {
    const res = await supabaseCasUpdate(DISEASE_MASTER_KEY, () => payload); // 常に丸ごと置き換え
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] saveDiseaseMaster exception', e); return false; }
}

// =========================================================
// システムお知らせ (本部 → 全店舗 / 個別店舗)
// =========================================================
export async function supabaseListSystemNotices(storeId) {
  if (!supabase) return [];
  try {
    const now = new Date().toISOString();
    let q = supabase
      .from('system_notices')
      .select('*')
      .lte('starts_at', now)
      .order('created_at', { ascending: false });
    const { data, error } = await q;
    if (error) { console.warn('[supabase] listSystemNotices error', error); return []; }
    // ends_at が NULL OR 未来 のみ表示
    const active = (data || []).filter(n => !n.ends_at || new Date(n.ends_at) > new Date(now));
    // ★ 対象店舗フィルタ:
    //   - target_store_ids が null OR 空配列 → 全店共通
    //   - target_store_ids 配列に storeId 含まれる → 対象
    //   - 後方互換: target_store_id (旧 単一) も維持
    return active.filter(n => {
      const ids = Array.isArray(n.target_store_ids) ? n.target_store_ids : null;
      if (ids && ids.length > 0) return ids.includes(storeId);
      if (n.target_store_id) return n.target_store_id === storeId;
      return true; // 全店共通
    });
  } catch (e) {
    console.warn('[supabase] listSystemNotices exception', e);
    return [];
  }
}

export async function supabaseListAllSystemNotices() {
  if (!supabase) return [];
  try {
    const { data } = await supabase
      .from('system_notices')
      .select('*')
      .order('created_at', { ascending: false });
    return data || [];
  } catch { return []; }
}

export async function supabaseCreateSystemNotice({ title, body, targetStoreIds, severity, startsAt, endsAt, createdBy }) {
  if (!supabase) throw new Error('Supabase 未接続');
  // ★ targetStoreIds: 配列 (空 or null → 全店)
  const ids = Array.isArray(targetStoreIds) && targetStoreIds.length > 0 ? targetStoreIds : null;
  const { data, error } = await supabase
    .from('system_notices')
    .insert({
      title,
      body,
      target_store_ids: ids,
      target_store_id: ids && ids.length === 1 ? ids[0] : null, // 単一なら旧カラムも埋める (後方互換)
      severity: severity || 'info',
      starts_at: startsAt || new Date().toISOString(),
      ends_at: endsAt || null,
      created_by: createdBy || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function supabaseDeleteSystemNotice(id) {
  if (!supabase) return false;
  try {
    await supabase.from('system_notices').delete().eq('id', id);
    return true;
  } catch { return false; }
}

// ★ 家族側から patient 1件だけを安全に update する
//   (家族側でデータ全体を push すると、staff の編集を上書きしてしまうため)
//   最新の app_state を取得 → 対象 patient を merge → 戻す
export async function supabaseMergePatientFromFamily(storeId, patientId, patientPatch, extra) {
  if (!supabase || !storeId || !patientId) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'merge_patient', store_id: String(storeId), patient_id: String(patientId), patch: patientPatch || {}, extra: extra || null }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] merge_patient failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ CAS: 連絡先/relatedParties/docUpdates の統合は dedup・id和集合で「冪等」。 patientPatch/extra は
    //   呼び出し側で固定生成済み(再試行しても不変)なので、応答ロス→再試行で二重追加は起きない。
    const res = await supabaseCasUpdate(storeId, (cloud) => portalMergePatientFromFamily(cloud, patientId, patientPatch, extra)); // ★ 2026-10-18: 計算は portalLogic.js(サーバーと共通)
    return !!(res && res.ok);
  } catch (e) {
    console.warn('[supabase] mergePatientFromFamily failed', e);
    return false;
  }
}

// ★ 家族/ケアマネ側の操作(招待発行・新規登録など)を事業所へ「確実に」通知するための汎用プリミティブ。
//    patient.docUpdates に1件を id で和集合追記して upsert する。
//    (既存ログ・他端末の追記は温存し、同じ id は二重登録しない=冪等)。
export async function supabaseAppendDocUpdate(storeId, patientId, entry) {
  if (!supabase || !storeId || !patientId || !entry) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'append_doc_update', store_id: String(storeId), patient_id: String(patientId), entry }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] append_doc_update failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ ID冪等: 追加要素の id/at は CAS を呼ぶ前に1回だけ固定生成(mutate内で毎回生成しない)。
    //   応答ロス→再試行で最新cloudに同idが既存なら追加しない(重複防止)。
    const _now = new Date().toISOString();
    const e = {
      id: entry.id || `du_${_now}_${Math.round(Math.random() * 1e6)}`,
      at: entry.at || _now,
      by: entry.by || 'family',
      byName: entry.byName || '',
      items: [...new Set(entry.items || [])],
      // ★ 2026-09-30(試験版): 閲覧記録(kind='monView')など、事業所の新着にしないものは readOffice:true で送れる
      readOffice: entry.readOffice === true,
      readCm: true,
      ...(entry.kind ? { kind: entry.kind } : {}),
      ...(entry.monRecId != null ? { monRecId: entry.monRecId } : {}),
      ...(entry.period ? { period: entry.period } : {}),
    };
    const res = await supabaseCasUpdate(storeId, (cloud) => portalAppendDocUpdate(cloud, patientId, e)); // ★ 2026-10-18: 計算は portalLogic.js(サーバーと共通)
    return !!(res && res.ok);
  } catch (err) {
    console.warn('[supabase] appendDocUpdate failed', err);
    return false;
  }
}

// ★ ケアマネ(関係者)画面から フェイスシート を更新 → 事業所側の personalFile.faceSheet に反映。
//   変更ごとに版(faceSheetHistory)を追加する。 personalFile の他の部分(ファイル等)は温存。
export async function supabaseMergeFaceSheetFromCM(storeId, patientId, faceSheet, meta = {}) {
  if (!supabase || !storeId || !patientId) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'merge_facesheet', store_id: String(storeId), patient_id: String(patientId), face_sheet: faceSheet || {}, meta: meta || {} }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] merge_facesheet failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ ID冪等: now と docUpdate id(_duId) を CAS前に1回固定。 応答ロス→再試行で同idが既存なら、
    //   フェイスシート版(hist)も docUpdate も二重追加しない(version の二重加算も防止)。
    const _now = new Date().toISOString();
    const _duId = `du_${_now}_${Math.round(Math.random() * 1e6)}`;
    const res = await supabaseCasUpdate(storeId, (cloud) => portalMergeFaceSheetFromCM(cloud, patientId, faceSheet, meta, _now, _duId)); // ★ 2026-10-18: 計算は portalLogic.js(サーバーと共通)
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] mergeFaceSheetFromCM failed', e); return false; }
}

// ★ ケアマネ(関係者)画面から 書類(介護保険証/負担割合証/アセスメント) を更新
//    → 事業所側 patient.docInsurance / docBurden / personalFile.assessment に「追記マージ」(既存は温存)。
//    → 変更内容を patient.docUpdates ログに記録(readOffice:false = 事業所側に新着通知)。
//    patch: { docInsurance?:[], docBurden?:[], assessmentText?:string, assessmentFiles?:[] }
//    meta: { byName }
export async function supabaseMergePatientDocsFromCM(storeId, patientId, patch = {}, meta = {}) {
  if (!supabase || !storeId || !patientId) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'merge_docs', store_id: String(storeId), patient_id: String(patientId), patch: patch || {}, meta: meta || {} }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] merge_docs failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ ID冪等: now と docUpdate id(_duId) を CAS前に1回固定。 応答ロス→再試行で同idが既存なら docUpdate を二重追加しない。
    const now = new Date().toISOString();
    const byName = meta.byName || 'ケアマネ';
    const _duId = `du_${now}_${Math.round(Math.random() * 1e6)}`;
    const res = await supabaseCasUpdate(storeId, (cloud) => portalMergePatientDocsFromCM(cloud, patientId, patch, byName, now, _duId)); // ★ 2026-10-18: 計算は portalLogic.js(サーバーと共通)
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] mergePatientDocsFromCM failed', e); return false; }
}

// ★ docUpdates の既読フラグだけを更新 (side='cm' → readCm:true / side='office' → readOffice:true)。
//   ケアマネ画面は全体stateをpushしないため、ここで対象店舗のデータを読み直して該当項目のみ更新。
export async function supabaseMarkDocUpdatesRead(storeId, patientId, side = 'cm') {
  if (!supabase || !storeId || !patientId) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'mark_read', store_id: String(storeId), patient_id: String(patientId), side }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] mark_read failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ 既読フラグを立てるだけ＝本質的に冪等(再試行で同じ結果)。 CAS化して古いデータで上書きしない。
    const flag = side === 'office' ? 'readOffice' : 'readCm';
    const res = await supabaseCasUpdate(storeId, (cloud) => portalMarkDocUpdatesRead(cloud, patientId, flag)); // ★ 2026-10-18: 計算は portalLogic.js(サーバーと共通)
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] markDocUpdatesRead failed', e); return false; }
}

// ★ 店舗の管理者パスワード(adminAuth)だけを安全に更新する。
//   対象店舗のクラウドデータを読み直し、systemSettings.adminAuth のみ変更して書き戻す。
//   → 店舗切替直後などに「別店舗の appData 全体」を誤って書き込む(=店舗間データ混在)のを防ぐ。
// ★ 管理局から店舗のアドオンをON/OFFする。 CAS内で「読み→変更」を完結させ、_fieldTs.addons を必ず更新する。
//   これをしないと:
//   ①読み(supabaseLoadStateForStore)→書きの間に別の切替が入ると、後の書きが前の切替を消す
//     (アドオンを続けて複数ONにすると最後の1個しか残らない)
//   ②_fieldTs.addons が古いままなので、店舗側の端末が次に保存した時にフィールド単位マージで
//     「ローカル(古いaddons)が新しい」と判定され、管理局の変更が巻き戻る
// ★ ケアマネ担当者マスタのメール補完(2026-09-30 試験版): fills=[{office,name,email}]。マスタのメールが空の担当者だけ補い、時刻(_emailTs)を刻む。
export async function supabaseFillCareManagerEmails(storeId, fills) {
  if (!supabase || !storeId || !Array.isArray(fills) || !fills.length) return false;
  const _n = s => String(s || '').normalize('NFKC').replace(/[\s　]/g, '');
  try {
    const res = await supabaseCasUpdate(storeId, (cloud) => {
      const data = cloud || {};
      const ss = data.systemSettings || {};
      const now = syncNow();
      let changed = false;
      const next = (ss.careManagers || []).map(c => {
        if (String(c.email || '').trim()) return c;
        const f = fills.find(x => x && x.email && _n(x.office) === _n(c.office) && _n(x.name) === _n(c.name));
        if (!f) return c;
        changed = true;
        return { ...c, email: String(f.email).trim(), _emailTs: now };
      });
      if (!changed) return null;
      return { ...data, systemSettings: { ...ss, careManagers: next, _updatedAt: now } };
    });
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] fillCareManagerEmails failed', e); return false; }
}

export async function supabaseSetStoreAddon(storeId, key, value) {
  if (!supabase || !storeId || !key) return false;
  try {
    const res = await supabaseCasUpdate(storeId, (cloud) => {
      // ★ クラウドの時刻を取り込んだ後に刻む (CAS再試行のたびに最新化)
      const now = syncNow();
      const data = cloud || {};
      const ss = data.systemSettings || {};
      const nextAddons = { ...(ss.addons || {}), [key]: !!value };
      const nextFts = { ...(ss._fieldTs && typeof ss._fieldTs === 'object' ? ss._fieldTs : {}), addons: now };
      return { ...data, systemSettings: { ...ss, addons: nextAddons, _fieldTs: nextFts, _updatedAt: now } };
    });
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] setStoreAddon failed', e); return false; }
}

// ★ 2026-10-14(ユーザー要望): 管理局の店舗編集で入れた郵便番号・住所・電話等を、その店舗の各種設定→事業所情報へ反映する。
//   facilityInfo のサブ項目ごとに刻印(fi:<key>)して、店舗の端末側の項目別マージで確実に新しい値が勝つようにする。
//   ifEmpty の項目(事業所名)は、事業所情報が空欄のときだけ入れる。店舗データがまだ無ければ何もしない(false)。
export async function supabaseSetStoreFacilityInfo(storeId, patch, ifEmpty) {
  if (!supabase || !storeId) return false;
  try {
    const res = await supabaseCasUpdate(storeId, (cloud) => {
      if (!cloud) return null;
      const now = syncNow();
      const ss = cloud.systemSettings || {};
      const fi = { ...(ss.facilityInfo || {}) };
      const fts = { ...(ss._fieldTs && typeof ss._fieldTs === 'object' ? ss._fieldTs : {}) };
      let changed = false;
      Object.keys(patch || {}).forEach(k => { const v = patch[k] == null ? '' : String(patch[k]); if (String(fi[k] ?? '') !== v) { fi[k] = v; fts['fi:' + k] = now; changed = true; } });
      Object.keys(ifEmpty || {}).forEach(k => { const v = String(ifEmpty[k] ?? '').trim(); if (v && !String(fi[k] ?? '').trim()) { fi[k] = v; fts['fi:' + k] = now; changed = true; } });
      if (!changed) return null;
      return { ...cloud, systemSettings: { ...ss, facilityInfo: fi, _fieldTs: fts, _updatedAt: now } };
    });
    return !!(res && res.ok);
  } catch (e) { console.warn('[supabase] setStoreFacilityInfo failed', e); return false; }
}

export async function supabaseSetStoreAdminAuth(storeId, authPatch) {
  if (!supabase || !storeId) return false;
  try {
    const _setAt = Date.now();
    const res = await supabaseCasUpdate(storeId, (cloud) => {
      const data = cloud || {};
      const nextSettings = { ...(data.systemSettings || {}), adminAuth: { ...(data.systemSettings?.adminAuth || {}), ...(authPatch || {}), setAt: _setAt }, _fieldTs: { ...((data.systemSettings && data.systemSettings._fieldTs) || {}), adminAuth: syncNow() } }; // ★ trial663: 項目時刻も刻む(開いたままのほかの端末の保存で前の内容に戻らないように)
      return { ...data, systemSettings: nextSettings };
    });
    const _ok = !!(res && res.ok);
    // ★ 2026-12-01(1201b): 管理者の交代の申請は、書けた/書けなかったを端末の記録に残す(あとから調べられるように)
    if (authPatch && Object.prototype.hasOwnProperty.call(authPatch, 'handover')) { try { syncLog('handover-save', { ok: _ok, st: authPatch.handover ? String(authPatch.handover.status || '') : 'cleared' }); } catch {} }
    return _ok;
  } catch (e) { console.warn('[supabase] setStoreAdminAuth failed', e); try { if (authPatch && Object.prototype.hasOwnProperty.call(authPatch, 'handover')) syncLog('handover-save', { ok: false, err: String((e && e.message) || e).slice(0, 80) }); } catch {} return false; }
}

// ★ 2026-12-02 1202a(本部「管理局で承認しましたと出たのに、店舗は申請中のまま・承認するボタンがまた出る」):
//   管理局が店舗のデータを直すときの入口。CAS の中でクラウドの最新を読んで直す(読んでから書くまでの間の、ほかの端末の保存を消さない)。
//   今までは「読んだデータ」をふつうの保存の入口(supabaseMergeAndSyncStateForStore)に渡していたが、クラウドのデータには店舗の印(_sbStoreId)が無いので
//   「読み込み前の端末」の関所(pushEmptyGuard・1109d)で止まり、'blocked' が返っていた。呼び出し側はそれを見ずに「承認しました」と出していた。
//   mutate(cloud) は直した data を返す。null = 直すものがない(書かない)。利用者が減る直し方は書かない。
//   戻り値: { ok:true, version } 書けた / { ok:false, reason } 書けなかった('nochange' = mutate が null を返した)
export async function supabaseMutateStoreState(storeId, mutate, tag = '') {
  if (!supabase || !storeId) return { ok: false, reason: 'no-supabase' };
  let why = '';
  try {
    const res = await supabaseCasUpdate(storeId, (cloud) => {
      why = '';
      if (!cloud || !Object.keys(cloud).length) { why = 'cloud-missing'; return null; }
      const next = mutate(cloud);
      if (next == null) { why = 'nochange'; return null; }
      const cp = Array.isArray(cloud.patients) ? cloud.patients.length : 0, np = Array.isArray(next.patients) ? next.patients.length : 0;
      if (np < cp) { why = 'shrink'; return null; }
      const { _sbStoreId, familyAccounts, familyInvites, ...rest } = next; // 画面だけの印・別の表のものはクラウドに入れない
      return rest;
    });
    const ok = !!(res && res.ok && !res.noop);
    try { syncLog('hq-mutate', { tag, ok, why: ok ? '' : (why || (res && res.reason) || 'unknown') }); } catch {}
    if (ok) return { ok: true, version: res.version };
    return { ok: false, reason: why || (res && res.reason) || 'unknown' };
  } catch (e) {
    const msg = String((e && e.message) || e).slice(0, 120);
    try { syncLog('hq-mutate', { tag, ok: false, why: 'error', err: msg.slice(0, 80) }); } catch {}
    return { ok: false, reason: 'error', msg };
  }
}

// =========================================================
// スタッフ認証 (本部管理者 / 店舗管理者 / 店舗スタッフ)
// =========================================================
// ★ 2026-09-21: staff テーブルへの直接アクセスをやめ、サーバー(/api/staff-auth・service_role)経由にする。
//   staff は RLS 有効・ポリシー無し(docs/sql/staff_rls.sql)にして、ブラウザからはハッシュ一覧を読めなくする。
//   サーバーが無い環境(ローカル開発で /api が404)のときだけ、従来の直接アクセスに落とす(RLS適用後は直接アクセスは空になる)。
const _staffToken = () => { try { return (JSON.parse(sessionStorage.getItem('tsumugiStaffSession') || 'null') || {}).token || ''; } catch { return ''; } };
async function staffApi(payload) {
  let r;
  try { r = await fetch('/api/staff-auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
  catch (e) { const err = new Error('サーバーに接続できません。通信状態をご確認ください。'); err.noServer = true; throw err; }
  if (r.status === 404) { const err = new Error('認証サーバーが見つかりません'); err.noServer = true; throw err; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(j.error || `認証に失敗しました (${r.status})`); err.status = r.status; err.expired = !!j.expired; err.data = j; throw err; } // ★ trial580: 返事の中身(pk_allow など)も持たせる
  return j;
}
const _isNoServer = (e) => !!(e && e.noServer) && !!supabase;
// ★ 2026-11-09 1109d: 店舗のデータの行が本当に無いか(新規店舗か)をサーバーで確かめる(権限で読めないだけのときに BLANK で上書きしないため)。確かめられなければ throw
export async function supabaseStoreStateExists(storeId) {
  const j = await staffApi({ action: 'state_exists', token: _staffToken(), store_id: storeId });
  if (!j || typeof j.exists !== 'boolean') throw new Error('行の有無を確かめられませんでした');
  return j.exists;
}

// ★ 2026-10-19 段階4(従業員ごとのログイン): 招待・本人登録・PIN・退職・ログイン記録(すべてサーバー /api/staff-auth)
const _devName = () => { try { return localStorage.getItem('tsumugiDeviceName') || ''; } catch { return ''; } };
export const hashPin = (pin) => hashPassword('pin:' + String(pin || ''));
export async function supabaseStaffInviteCreate(token, { storeId, memberId, name, role, email }) { const j = await staffApi({ action: 'invite_create', token, store_id: storeId, member_id: memberId, name, role, email: email || '' }); return { ...(j.invite || {}), mailed: !!j.mailed, mail_err: j.mail_err || '', sent_at: j.sent_at || null }; } // ★ 2026-11-01: メールの結果も返す
export async function supabaseStaffInviteMail(token, { storeId, memberId, email }) { return staffApi({ action: 'invite_mail', token, store_id: storeId, member_id: String(memberId), email: email || '' }); } // ★ 2026-11-01: 招待メールを送る(送り直し)
export async function supabaseStaffInviteMailStatus(token, { storeId, memberId, email }) { return staffApi({ action: 'invite_mail_status', token, store_id: storeId, member_id: String(memberId), email: email || '' }); } // ★ 2026-11-01: 招待メールが届いたか(Brevo の配信記録)
export async function supabaseStaffPinReset(token, staffId) { return staffApi({ action: 'pin_reset', token, staff_id: String(staffId) }); } // ★ 2026-11-01: 管理者が PIN を作り直す(返事の pin は一度だけ)
export async function supabaseStaffInviteLookup(code) { return (await staffApi({ action: 'invite_lookup', code: String(code || '') })).invite; }
export async function supabaseStaffInviteAccept({ code, username, password }) {
  // ★ 2026-11-01(10/23 ユーザー決定): PIN は端末で決めない。サーバーが乱数4桁を作り、返事の pin で一度だけ渡す(画面に表示して控えてもらう)
  const password_hash = await hashPassword(password);
  const j = await staffApi({ action: 'invite_accept', code: String(code || ''), username: String(username || '').trim(), password_hash, device: _devName() });
  if (j.sb_token) setSbAccessToken(j.sb_token, j.sb_exp);
  return { ...(j.staff || {}), _token: j.token || '', _pin: j.pin || '' };
}
export async function supabaseStaffPinSet(token, pin) { return staffApi({ action: 'pin_set', token, pin_hash: await hashPin(pin) }); }
export async function supabaseStaffPinChange(token, storeId, memberId, oldPin, pin) { return staffApi({ action: 'pin_change', token, store_id: storeId || '', member_id: String(memberId), old_pin_hash: await hashPin(oldPin), pin_hash: await hashPin(pin) }); } // ★ trial715: みんなで使う端末で、今の PIN を入れて自分の PIN を変える
export async function supabaseStaffPinUnlock(token, storeId) { return staffApi({ action: 'pin_unlock', token, store_id: storeId }); }
// ★ 2026-12-19 trial784: 応援の方の期限つき PIN(管理者のログインと本部だけ・番号はサーバーに控えて 期間中は同じ番号を返す)
export async function supabaseStaffOuenPinList(token, storeId) { return staffApi({ action: 'ouen_pin_list', token, store_id: storeId }); }
export async function supabaseStaffOuenPinIssue(token, { storeId, memberId, name, until, renew }) { return staffApi({ action: 'ouen_pin_issue', token, store_id: storeId, member_id: String(memberId), name, until, renew: !!renew }); }
export async function supabaseStaffOuenPinRevoke(token, storeId, memberId) { return staffApi({ action: 'ouen_pin_revoke', token, store_id: storeId, member_id: String(memberId) }); }
export async function supabaseStaffPinGuardStatus(token, storeId) { try { return await staffApi({ action: 'pin_guard_status', token, store_id: storeId }); } catch { return { hard: false, minutes: 0 }; } }
export async function supabaseStaffPinLogin(token, pin) { return staffApi({ action: 'pin_login', token, pin_hash: await hashPin(pin), device: _devName() }); }
export async function supabaseStaffPinVerify(token, memberId, pin) { return staffApi({ action: 'pin_verify', token, member_id: String(memberId), pin_hash: await hashPin(pin), device: _devName() }); }
export async function supabaseStaffMembersStatus(token, storeId) { try { return await staffApi({ action: 'members_status', token, store_id: storeId }); } catch (e) { return { accounts: [], invites: [], error: e && e.message }; } }
export async function supabaseStaffSetActive(token, staffId, active) { return staffApi({ action: 'set_active', token, staff_id: staffId, active: !!active }); }
export async function supabaseStaffSharedDevice(token) { return staffApi({ action: 'shared_device', token, device: _devName() }); }
export async function supabaseStaffRenew(token) { return staffApi({ action: 'renew', token }); }
export function tsuTokenExp(token) { try { const p = String(token || '').split('.')[0]; const j = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))); return Number(j.exp) || 0; } catch { return 0; } }
export async function supabaseStaffLoginsList(token, storeId, limit) { try { return (await staffApi({ action: 'logins_list', token, store_id: storeId, limit: limit || 100 })).logins || []; } catch { return []; } }
// ★ 2026-10-26(ユーザー決定): 本部の「信頼の印」(確認コード/パスキーで入れてから30分)は端末(localStorage)に控える
const HQ_TRUST_KEY = 'tsumugiHqTrust';
export const tsuHqTrustGet = () => { try { const j = JSON.parse(localStorage.getItem(HQ_TRUST_KEY) || 'null'); return j && j.t && j.exp > Date.now() ? j.t : ''; } catch { return ''; } };
const _hqTrustKeep = (j) => { try { if (j && j.hq_trust) localStorage.setItem(HQ_TRUST_KEY, JSON.stringify({ t: j.hq_trust, exp: Number(j.hq_trust_exp) || (Date.now() + 30 * 60 * 1000) })); } catch {} };
export async function supabaseStaffLogin({ username, password, code, noMail }) { // ★ 2026-10-26: noMail=端末のパスキーを先に試す(確認コードのメールを送らない)
  if (!supabase && !(String(import.meta.env.VITE_E2E_DEMO || '') === '1' && typeof window !== 'undefined' && window.__tsumugiE2E && window.__tsumugiE2E.loginMock)) throw new Error('Supabase 未接続'); // (自動テストでは API をモック)
  const password_hash = await hashPassword(password);
  try {
    const j = await staffApi({ action: 'login', username: String(username || '').trim(), password_hash, device: _devName(), code: code || undefined, no_mail: noMail ? true : undefined, hq_trust: tsuHqTrustGet() || undefined }); // ★ 段階4: 端末名も記録。本部は確認コード(2段階認証) ★ 2026-10-26: 信頼の印があれば送る(30分以内はコードなし)
    _hqTrustKeep(j);
    if (j && j.need_code) return { _needCode: true, _hint: j.hint || '', _sent: !!j.sent, _passkeyFirst: !!j.passkey_first, _mailErr: j.mail_err || '', _sentAt: j.sent_at || '', _pkAllow: Array.isArray(j.pk_allow) ? j.pk_allow : null, _pkSid: j.pk_sid || '' }; // ★ trial580: この人の登録済みパスキーだけを出す // ★ 2026-10-26: 送れなかった理由・送った時刻 // ★ 2026-10-19: 本部の2段階認証 → コード入力へ ★ 2026-10-26: passkey_first=パスキーの登録があるのでメールは送っていない
    if (j.sb_token) setSbAccessToken(j.sb_token, j.sb_exp); // ★ 2026-10-17: Supabase の証(発行されたときだけ)
    return { ...(j.staff || {}), _token: j.token || '' };
  } catch (e) {
    // ★ 2026-11-22 P0-2(データ保護の仕上げ): ブラウザから staff 表を直接読む予備経路は削除。サーバーに届かなければ通信エラーにする
    if (_isNoServer(e)) throw new Error('サーバーに接続できません。しばらくしてからやり直してください');
    throw e;
  }
}

// ★ 2026-10-23 本部のパスキー(Touch ID・Face ID)。登録は管理局から、ログインはログイン画面の「パスキーで入る」
const _pkU2B = (s) => { let t = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); t += '==='.slice((t.length + 3) % 4); const b = atob(t); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const _pkB2U = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const tsuPasskeyAvailable = () => { try { return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials && window.isSecureContext; } catch { return false; } };
// ★ 2026-11-01 trial496: 「自動入力」のパスキー(ID 欄に触れたとき)が使えるブラウザか(iOS 16〜の Safari・Chrome・Edge など)
export async function tsuPasskeyAutofillAvailable() { try { if (!tsuPasskeyAvailable()) return false; const P = window.PublicKeyCredential; if (typeof P.isConditionalMediationAvailable !== 'function') return false; return !!(await P.isConditionalMediationAvailable()); } catch { return false; } }
// ★ 2026-12-25 trial830(本部「ホーム画面のアプリにするとパスキーが使えない・スマホも iPad も」):
//   Safari(iPhone・iPad・Mac)は「押した直後」でないと端末のパスキーを呼べない(ホーム画面のアプリでは断られる・Safari の画面では確かめの画面が 1 枚増える)。
//   前は押したあとにサーバーへ問いかけを取りに行ってから呼んでいた → 問いかけを前もって受け取っておき(ログイン画面・登録の欄を開いたとき)、押した瞬間に呼ぶ。
//   サーバーの問いかけの控えは読んで書く作りなので、問いかけの受け取りと確認は 1 本ずつ(同時だと片方の問いかけが消える)
let _pkQ = Promise.resolve();
const _pkSerial = (fn) => { const p = _pkQ.then(fn, fn); _pkQ = p.catch(() => {}); return p; };
let _pkPre = null, _pkPreP = null; // ログインの問いかけ(サーバーは 20 分 → 端末は 18 分まで使う)
export function tsuPkLoginPrefetch() {
  try { if (!tsuPasskeyAvailable()) return Promise.resolve(null); } catch { return Promise.resolve(null); }
  if (_pkPre && _pkPre.exp - 3 * 60 * 1000 > Date.now()) return Promise.resolve(_pkPre.options);
  if (_pkPreP) return _pkPreP;
  _pkPreP = _pkSerial(() => staffApi({ action: 'passkey_login_options', long: true })).then(j => { if (j && j.options && j.options.challenge) _pkPre = { options: j.options, exp: Date.now() + 18 * 60 * 1000 }; return _pkPre && _pkPre.options; }).catch(() => null).finally(() => { _pkPreP = null; });
  return _pkPreP;
}
const _pkPreTake = () => { const p = _pkPre; _pkPre = null; return p && p.exp > Date.now() ? { ...p.options, timeout: 60000 } : null; };
let _pkRegPre = null, _pkRegP = null; // 登録の問いかけ(サーバーは 5 分・1 人 1 つ → 端末は 4 分半まで使う)
export function tsuPkRegPrefetch(token) {
  try { if (!token || !tsuPasskeyAvailable()) return Promise.resolve(null); } catch { return Promise.resolve(null); }
  if (_pkRegPre && _pkRegPre.token === token && _pkRegPre.exp - 2 * 60 * 1000 > Date.now()) return Promise.resolve(_pkRegPre.options);
  if (_pkRegP) return _pkRegP;
  _pkRegP = staffApi({ action: 'passkey_reg_options', token }).then(j => { if (j && j.options && j.options.challenge) _pkRegPre = { token, options: j.options, exp: Date.now() + 4.5 * 60 * 1000 }; return _pkRegPre && _pkRegPre.options; }).catch(() => null).finally(() => { _pkRegP = null; });
  return _pkRegP;
}
// Safari の仲間(iPhone・iPad はどのブラウザでも Safari の仕組み・Mac の Safari): サーバーの返事のあとに自動でパスキーを呼ぶと断られる → ボタンを 1 回押してもらう
export const tsuPkNeedsTap = () => { try { const ua = navigator.userAgent || ''; if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return true; return /Safari\/[0-9]/.test(ua) && !/(Chrome|Edg|OPR|Firefox)\/[0-9]|Chromium/.test(ua); } catch { return false; } };
// 押してすぐ断られた(前の自動入力の問いかけが片づく前など・0.7 秒以内)ときだけ 1 回やり直す。取り消し(人が押す)はそれより遅いのでやり直さない
const _pkCall = async (fn, conditional) => { const t0 = Date.now(); try { return await fn(); } catch (e) { if (conditional || !e || e.name === 'AbortError' || Date.now() - t0 > 700) throw e; await new Promise(r => setTimeout(r, 400)); return await fn(); } };
export async function supabaseHqPasskeyRegister(token) {
  const _pre = (_pkRegPre && _pkRegPre.token === token && _pkRegPre.exp > Date.now()) ? _pkRegPre.options : null; _pkRegPre = null;
  const options = _pre || (await staffApi({ action: 'passkey_reg_options', token })).options; // ★ trial830: 受け取ってあればサーバーを待たずに(押した直後に)登録の画面を出す
  const _creq = { publicKey: { ...options, challenge: _pkU2B(options.challenge), user: { ...options.user, id: _pkU2B(options.user.id) }, excludeCredentials: (options.excludeCredentials || []).map(c => ({ ...c, id: _pkU2B(c.id) })) } };
  const cred = await _pkCall(() => navigator.credentials.create(_creq), false);
  const r = cred.response;
  const j = await staffApi({ action: 'passkey_reg_verify', token, device: _devName(), credential: { id: cred.id, type: cred.type, response: { clientDataJSON: _pkB2U(r.clientDataJSON), attestationObject: _pkB2U(r.attestationObject) } } });
  try { if (j && j.pk_uid && Array.isArray(j.pk_ids)) tsuPasskeySignalAccepted(options.rp && options.rp.id, j.pk_uid, j.pk_ids); } catch {} // ★ trial580: 登録のついでに端末の古い残りを片づける
  setTimeout(() => { tsuPkRegPrefetch(token); }, 0); // ★ trial830: 次の登録(別のパスキー)の分を受け取り直す
  return j;
}
// ★ 2026-11-01 trial496(ユーザー「他のサイトのように ID を自動入力する時点で顔・指紋が出てほしい」): conditional=true で「自動入力」の問いかけ
//   (ブラウザが ID 欄のそばに、この端末・iCloud キーチェーンにあるつむぎのパスキーを出す。選ぶと顔・指紋 → ログイン)。signal で中止できる(ボタンを押したとき・画面を離れるとき)
// ★ 2026-11-16 trial580: 端末に残った古いパスキーの片づけ(WebAuthn Signal API。対応ブラウザだけ・失敗しても何もしない)
//   signalUnknownCredential=「このパスキーはもう無い」・signalAllAcceptedCredentials=「この人の有効なパスキーはこれだけ」→ 端末(iCloud キーチェーン/Google)が古い方を候補から外す
export const tsuPasskeySignalStale = (rpId, credentialId) => { try { const P = window.PublicKeyCredential; if (P && typeof P.signalUnknownCredential === 'function' && rpId && credentialId) return P.signalUnknownCredential({ rpId, credentialId }).catch(() => {}); } catch {} };
export const tsuPasskeySignalAccepted = (rpId, userId, ids) => { try { const P = window.PublicKeyCredential; if (P && typeof P.signalAllAcceptedCredentials === 'function' && rpId && userId && Array.isArray(ids)) return P.signalAllAcceptedCredentials({ rpId, userId, allAcceptedCredentialIds: ids }).catch(() => {}); } catch {} };
// ★ trial580: allow=この人の登録済みパスキーの id 一覧(ID・パスワードのあとや、古いパスキーだったときのやり直し)→ 端末はその中からだけ出す。expectSid=入力した ID の人以外のパスキーは拒む
export async function supabaseHqPasskeyLogin(opts = {}) {
  try { return await _pkLoginRun(opts); }
  finally { if (!opts.conditional) setTimeout(() => { tsuPkLoginPrefetch(); }, 0); } // ★ trial830: 使った(取り消した)問いかけの代わりを受け取っておく(確認が済んでから)
}
async function _pkLoginRun({ conditional = false, signal, onAuth, allow = null, expectSid = '' } = {}) {
  const _pre = conditional ? null : _pkPreTake(); // ★ trial830: 受け取ってあれば、ここでサーバーを待たない(押した直後のまま端末のパスキーを呼ぶ)
  const options = _pre || (await _pkSerial(() => staffApi({ action: 'passkey_login_options', ...(conditional ? { long: true } : {}) }))).options;
  const _allow = Array.isArray(allow) && allow.length ? allow.map(id => ({ type: 'public-key', id: _pkU2B(id) })) : [];
  const _greq = { ...(conditional ? { mediation: 'conditional' } : {}), ...(signal ? { signal } : {}), publicKey: { ...options, challenge: _pkU2B(options.challenge), allowCredentials: _allow } };
  const cred = await _pkCall(() => navigator.credentials.get(_greq), conditional);
  try { if (onAuth) onAuth(); } catch {} // ★ 2026-11-01 trial497: 指紋・顔が終わった瞬間(サーバーの確認の前)に画面へ「ログインしています…」を出すため
  const r = cred.response;
  let j; try { j = await _pkSerial(() => staffApi({ action: 'passkey_login_verify', device: _devName(), expect_sid: expectSid || undefined, credential: { id: _pkB2U(cred.rawId), type: cred.type, response: { clientDataJSON: _pkB2U(r.clientDataJSON), authenticatorData: _pkB2U(r.authenticatorData), signature: _pkB2U(r.signature), userHandle: r.userHandle ? _pkB2U(r.userHandle) : '' } } })); }
  catch (e) { const d = e && e.data; if (d && d.pk_stale) { tsuPasskeySignalStale(options.rpId, d.pk_stale); if (d.pk_uid && Array.isArray(d.pk_allow)) tsuPasskeySignalAccepted(options.rpId, d.pk_uid, d.pk_allow); e.pkAllow = d.pk_allow || []; e.pkSid = d.pk_sid || ''; e.pkStale = true; } throw e; } // ★ trial580: 古いパスキー → 端末に知らせ、登録済みの一覧を呼び元へ
  try { if (j.pk_uid && Array.isArray(j.pk_ids)) tsuPasskeySignalAccepted(options.rpId, j.pk_uid, j.pk_ids); } catch {} // ★ trial580: 入れたついでに端末の古い残りを片づける
  if (j.sb_token) setSbAccessToken(j.sb_token, j.sb_exp);
  _hqTrustKeep(j); // ★ 2026-10-26: パスキーで入れた端末も30分は確認なし
  return { ...(j.staff || {}), _token: j.token || '' };
}
export async function supabaseHqPasskeyList(token) { return (await staffApi({ action: 'passkey_list', token })).passkeys || []; }
export async function supabaseHqPasskeyDelete(token, id) { return (await staffApi({ action: 'passkey_delete', token, id })).passkeys || []; }
// ★ 2026-11-01 段階4: 本部のアカウント(1人1つ)
export async function supabaseHqAccountsList(token) { return (await staffApi({ action: 'hq_list', token })).accounts || []; }
export async function supabaseHqAccountCreate(token, { username, password, last_name, first_name, email }) { const password_hash = await hashPassword(password); return (await staffApi({ action: 'hq_create', token, username, password_hash, last_name, first_name, email })).accounts || []; }
export async function supabaseHqAccountSetActive(token, staffId, active) { return (await staffApi({ action: 'hq_set_active', token, staff_id: String(staffId), active: !!active })).accounts || []; }

// ★ 2026-10-17 データ保護(段階1): ログインの証から Supabase の証を取り直す(起動時・12時間ごと)。サーバーに秘密が無ければ null(従来どおり)
export async function supabaseStaffRefreshSbToken(staffToken) {
  if (!supabase || !staffToken) return { ok: false };
  // ★ 2026-11-24 trial628(ログインの待ち): ログインの返事で受け取った証がまだ 20 時間以上残っていれば取り直さない(ログイン直後に 2〜3 秒の呼び出しが 1 本減る。12 時間ごとの更新はそのまま)
  if (_sbJwt && _sbJwtExp && (_sbJwtExp - Date.now()) > 20 * 60 * 60 * 1000) return { ok: true, configured: true, skipped: true };
  try { const j = await staffApi({ action: 'sb_token', token: staffToken }); if (j.sb_token) { setSbAccessToken(j.sb_token, j.sb_exp); return { ok: true, configured: true }; } setSbAccessToken(null); return { ok: true, configured: !!j.configured }; }
  catch (e) { if (e && e.expired) return { ok: false, expired: true }; return { ok: false }; }
}
export async function supabaseStaffChangePassword(staffId, newPassword) {
  if (!supabase) throw new Error('Supabase 未接続');
  const password_hash = await hashPassword(newPassword);
  try { await staffApi({ action: 'change_password', token: _staffToken(), staff_id: staffId, password_hash }); return true; }
  catch (e) { if (_isNoServer(e)) throw new Error('サーバーに接続できません。しばらくしてからやり直してください'); throw e; } // ★ 2026-11-22 P0-2: staff 表への直接 update は削除
}

// =========================================================
// 店舗マスタ
// =========================================================
export async function supabaseListStores() {
  if (!supabase) return [];
  try {
    const { data } = await supabase
      .from('stores')
      .select('*')
      .eq('status', 'active')
      .order('name');
    return data || [];
  } catch { return []; }
}

export async function supabaseCreateStore({ id, name, short_name, org_name, zip_code, address, phone, fax, email, address_building }) {
  if (!supabase) throw new Error('Supabase 未接続');
  const base = { id, name, short_name, org_name, zip_code, address, phone, fax, email };
  const withBuilding = (address_building !== undefined && address_building !== null && address_building !== '')
    ? { ...base, address_building } : base;
  let { data, error } = await supabase.from('stores').insert(withBuilding).select().single();
  // ★ address_building 列がまだ無いDBでも店舗作成が失敗しないようフォールバック (14_add_store_address_building.sql 未適用時)
  if (error && withBuilding !== base && /address_building|column|schema/i.test(error.message || '')) {
    ({ data, error } = await supabase.from('stores').insert(base).select().single());
  }
  if (error) throw error;
  return data;
}

// ★ 家族/ケアマネ アカウントの更新 (ログインID(username)・パスワード 等を後から変更)。
//   username 変更時は重複チェック (削除済み除外・自分除外)。
export async function supabaseUpdateFamilyAccount(accountId, patch, opts = {}) {
  if (!supabase) throw new Error('Supabase 未接続');
  const fields = { ...(patch || {}) };
  if (_portalToken) { // ★ 2026-10-18: サーバー経由(本人が見てよい利用者のアカウントだけ)
    try { const f2 = { ...fields }; if (f2.password) { f2.password_hash = await hashPassword(f2.password); delete f2.password; }
      await portalApi({ action: 'update_account', account_id: accountId, patch: f2, match_username: opts.matchUsername || null }); return true; }
    catch (e) { if (!(e && e.noServer)) throw e; }
  }
  // 行の特定: 通常は id。 ローカルidとSupabase idが食い違う場合に備え、旧username(matchUsername)でも特定可。
  const matchUsername = opts.matchUsername || null;
  if (fields.username) {
    const { data: dups } = await supabase
      .from('family_accounts')
      .select('id,username').eq('username', fields.username).is('deleted_at', null);
    const conflict = (dups || []).some(d => matchUsername ? (d.username !== matchUsername) : (String(d.id) !== String(accountId)));
    if (conflict) throw new Error('このログインIDは既に使用されています');
  }
  // パスワード変更があれば hash 化して password_hash に
  if (fields.password) { fields.password_hash = await hashPassword(fields.password); delete fields.password; }
  let upd = supabase.from('family_accounts').update(fields);
  upd = matchUsername ? upd.eq('username', matchUsername).is('deleted_at', null) : upd.eq('id', accountId);
  const { error } = await upd;
  if (error) throw error;
  return true;
}

// ★ 店舗情報の更新 (店舗ID以外の 店舗名/短縮名/法人名/住所/電話/FAX 等を後から編集)
export async function supabaseUpdateStore(id, patch) {
  if (!supabase || !id) throw new Error('店舗IDが必要です');
  // id は変更不可 (ログインや app_state のキーになっているため)。 patch から除外。
  const { id: _omit, ...fields } = patch || {};
  const { data, error } = await supabase
    .from('stores')
    .update(fields)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// 家族アカウント削除 (username 即時解放)
// ★ 利用者を削除する際に、その利用者の家族アカウント + 招待を Supabase から物理削除
//   (削除しないと、別の利用者が同じ patient_id を再利用したときに古い家族情報が漏洩する)
export async function supabaseDeletePatientFamily(storeId, patientId) {
  if (!supabase || !storeId || !patientId) return false;
  try {
    // 1. 該当 family_invites を削除 (store_id AND patient_id でフィルタ)
    await _inviteDelete({ by: 'patient', patient_id: String(patientId), store_id: storeId },
      () => supabase.from('family_invites').delete().eq('store_id', storeId).eq('patient_id', String(patientId)));
    // 2. 該当 family_accounts を削除
    await supabase
      .from('family_accounts')
      .delete()
      .eq('store_id', storeId)
      .eq('patient_id', String(patientId));
    return true;
  } catch (e) {
    console.warn('[supabase] deletePatientFamily failed', e);
    return false;
  }
}

// 招待の削除(サーバー経由・サーバー無し/トークン無しは直接)。 失敗は例外
async function _inviteDelete(cond, direct, opts) {
  try {
    const j = await inviteApi({ action: 'delete', ..._inviteAuth(opts), ...cond });
    // ★ 2026-10-07: 対象はあったのに消せなかった(権限外として飛ばされた)ときは失敗にする(画面だけ消えて次の取得で復活するのを防ぐ)
    if (j && Number(j.deleted) === 0 && Number(j.skipped) > 0) throw new Error('招待を削除する権限がありません');
    return true;
  }
  catch (e) {
    if (!_inviteFallbackOk(e)) throw e;
    const r = await direct();
    if (r && r.error) throw r.error;
    return true;
  }
}

export async function supabaseDeleteFamilyAccount(accountId, opts) {
  if (!supabase) return false;
  if (_portalToken) { try { const j = await portalApi({ action: 'delete_account', account_id: accountId }); return !!j.ok; } catch (e) { if (!(e && e.noServer)) { console.warn('[portal] delete_account failed', e); return false; } } } // ★ 2026-10-18
  try {
    // ★ 関連 invite を物理削除 (used_by の解除ではなく、 招待自体を削除して
    //    同じメールアドレス/コードでの再使用を阻害しないようにする)
    await _inviteDelete({ by: 'used_by', used_by: accountId }, () => supabase.from('family_invites').delete().eq('used_by', accountId), opts);
    // アカウント自体を物理削除
    const { error } = await supabase.from('family_accounts').delete().eq('id', accountId);
    if (error) throw error;
    return true;
  } catch (e) {
    console.warn('[supabase] deleteFamilyAccount failed', e);
    return false;
  }
}

// ★ 未使用招待の単独削除 (id 指定)
//   家族画面で「取消」を押したとき、 ローカルだけでなく Supabase 側も削除
export async function supabaseDeleteInvite(inviteId) {
  if (!supabase || !inviteId) return false;
  try {
    await _inviteDelete({ by: 'id', id: inviteId }, () => supabase.from('family_invites').delete().eq('id', inviteId));
    return true;
  } catch (e) {
    console.warn('[supabase] deleteInvite failed', e);
    return false;
  }
}

// ★ 招待コード指定の削除 (code 指定) — local の招待 id しかない場合の fallback
export async function supabaseDeleteInviteByCode(code, opts) {
  if (!supabase || !code) return false;
  try {
    await _inviteDelete({ by: 'code', code }, () => supabase.from('family_invites').delete().eq('code', code), opts);
    return true;
  } catch (e) {
    console.warn('[supabase] deleteInviteByCode failed', e);
    return false;
  }
}

export async function supabaseDeleteStore(storeId) {
  if (!supabase) throw new Error('Supabase 未接続');
  // ★ 関連する家族アカウント・招待を完全削除 (この店舗 store_id で紐づくもの)
  //   削除しないと: 別店舗 (同じ患者ID) で登録した家族と被って違う利用者の情報が漏洩する原因に
  try { await _inviteDelete({ by: 'store', store_id: storeId }, () => supabase.from('family_invites').delete().eq('store_id', storeId)); } catch (e) { console.warn('[invite-api] delete store invites failed', e?.message); }
  await supabase.from('family_accounts').delete().eq('store_id', storeId);
  // 関連スタッフ削除(サーバー経由・本部のみ)
  try { await staffApi({ action: 'delete_store_staff', token: _staffToken(), store_id: storeId }); }
  catch (e) { if (_isNoServer(e)) throw new Error('サーバーに接続できません。しばらくしてからやり直してください'); throw e; } // ★ 2026-11-22 P0-2: staff 表への直接 delete は削除
  // app_state 削除
  await supabase.from('app_state').delete().eq('key', storeId);
  // 店舗削除
  const { error } = await supabase.from('stores').delete().eq('id', storeId);
  if (error) throw error;
  return true;
}

export async function supabaseCreateStaff({ store_id, username, password, role, last_name, first_name, email, phone }) {
  if (!supabase) throw new Error('Supabase 未接続');
  const password_hash = await hashPassword(password);
  try { const j = await staffApi({ action: 'create', token: _staffToken(), store_id, username, password_hash, role, last_name, first_name, email, phone }); return j.staff; }
  catch (e) { if (_isNoServer(e)) throw new Error('サーバーに接続できません。しばらくしてからやり直してください'); throw e; } // ★ 2026-11-22 P0-2: staff 表への直接 insert は削除
}

export async function supabaseListStaff(storeId = null) {
  if (!supabase) return [];
  try { const j = await staffApi({ action: 'list', token: _staffToken(), store_id: storeId || '' }); return j.staff || []; }
  catch (e) { console.warn('[staff-auth] list failed', e && e.message); return []; } // ★ 2026-11-22 P0-2: staff 表への直接 select は削除
}

// =========================================================
// Storage: 個人ファイル等の画像/PDF を Supabase Storage に保存
//   ★ 事前に Supabase 側で公開バケット (PF_BUCKET) の作成と
//     anon ロールの INSERT/SELECT ポリシー設定が必要。
//   base64 を app_state(jsonb) に積むのをやめ、URL だけ保持する。
// =========================================================
export const PF_BUCKET = 'personal-files';

// ★ 2026-10-19 データ保護(段階3c): 写真・書類の署名 URL とアップロード用署名をサーバー(/api/files)で発行してもらう。
//   職員は店舗IDとログインの証を App から受け取る(setFilesContext)。ポータルはポータルの証(_portalToken)。
//   バケットを非公開にしたあとも、直接の署名(authenticated)→ サーバー → 公開 URL の順で必ずどれかが通る
let _filesCtx = { storeId: null, staffToken: null };
export function setFilesContext(ctx) { _filesCtx = { storeId: (ctx && ctx.storeId) || null, staffToken: (ctx && ctx.staffToken) || null }; }
// ★ 2026-12-11 trial721: サーバーに職員の証を添える画面用(ケアプランの読み取り)
export function tsuFilesCtx() { return { storeId: (_filesCtx && _filesCtx.storeId) || null, staffToken: (_filesCtx && _filesCtx.staffToken) || null }; }
async function filesApi(action, path) {
  const storeId = _filesCtx.storeId || (() => { try { return sessionStorage.getItem('familyAuthStoreId') || null; } catch { return null; } })();
  if (!storeId || !path) return null;
  const body = { action, store_id: String(storeId), path: String(path) };
  if (_filesCtx.staffToken) body.token = _filesCtx.staffToken; else if (_portalToken) body.ptoken = _portalToken; else return null;
  const r = await fetch('/api/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await r.text().catch(() => ''); let j = null; try { j = text ? JSON.parse(text) : null; } catch { j = null; }
  if (r.status === 404 || (j == null && /<html/i.test(text))) { const e = new Error('no server'); e.noServer = true; throw e; }
  if (!r.ok) { const e = new Error((j && j.error) || `files ${r.status}`); e.status = r.status; throw e; }
  return j;
}
// Blob/File をアップロードして { path, url } を返す (失敗時 null)
export async function supabaseUploadFile(blob, opts = {}) {
  if (!supabase || !blob) return null;
  try {
    const contentType = opts.contentType || blob.type || 'application/octet-stream';
    // 拡張子推定
    let ext = '';
    if (opts.name && /\.[^.]+$/.test(opts.name)) ext = opts.name.match(/\.[^.]+$/)[0].toLowerCase();
    else if (/pdf/.test(contentType)) ext = '.pdf';
    else if (/png/.test(contentType)) ext = '.png';
    else if (/jpe?g/.test(contentType)) ext = '.jpg';
    const rand = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b=>b.toString(16).padStart(2,'0')).join('');
    const prefix = opts.prefix ? `${String(opts.prefix).replace(/^\/+|\/+$/g,'')}/` : '';
    const path = `${prefix}${rand}${ext}`;
    const { error } = await supabase.storage.from(PF_BUCKET).upload(path, blob, {
      contentType, upsert: false, cacheControl: '3600',
    });
    if (error) {
      // ★ 2026-10-19: 直接のアップロードが拒否された(非公開バケット・ポータル等) → サーバーの署名付きアップロード
      try {
        const su = await filesApi('sign_upload', path);
        if (su && su.token) {
          const { error: e2 } = await supabase.storage.from(PF_BUCKET).uploadToSignedUrl(path, su.token, blob, { contentType, upsert: false });
          if (!e2) return { path, url: '' };
          console.warn('[storage] signed upload error', e2?.message || e2);
        }
      } catch (e3) { if (!(e3 && e3.noServer)) console.warn('[storage] sign_upload failed', e3?.message || e3); }
      console.warn('[storage] upload error', error?.message || error); return null;
    }
    const { data } = supabase.storage.from(PF_BUCKET).getPublicUrl(path);
    return { path, url: data?.publicUrl || '' };
  } catch (e) {
    console.warn('[storage] upload exception', e?.message || e);
    return null;
  }
}

// 公開バケット用: storagePath から公開URLを返す (同期・ポリシー不要)
export function supabaseGetPublicUrl(path) {
  if (!supabase || !path) return null;
  try {
    const { data } = supabase.storage.from(PF_BUCKET).getPublicUrl(path);
    return data?.publicUrl || null;
  } catch { return null; }
}

// 非公開バケット用: storagePath から署名付きURL (時間制限) を発行
export async function supabaseGetSignedUrl(path, expiresIn = 900) {
  if (!supabase || !path) return null;
  // ★ 2026-10-19: ポータル(ポータルの証だけ)はサーバーで署名。職員は直接(証つき)→ だめならサーバー
  if (!_filesCtx.staffToken && _portalToken) { try { const j = await filesApi('sign', path); if (j && j.url) return j.url; } catch (e) { if (!(e && e.noServer)) return null; } }
  try {
    const { data, error } = await supabase.storage.from(PF_BUCKET).createSignedUrl(path, expiresIn);
    if (error) {
      try { const j = await filesApi('sign', path); if (j && j.url) return j.url; } catch {}
      console.warn('[storage] signedUrl error', error?.message || error); return null;
    }
    return data?.signedUrl || null;
  } catch (e) {
    console.warn('[storage] signedUrl exception', e?.message || e);
    return null;
  }
}

// 指定プレフィックス(フォルダ)配下のファイルを全削除 (利用者完全削除時など)
export async function supabaseDeleteFolder(prefix) {
  if (!supabase || !prefix) return false;
  try {
    const clean = String(prefix).replace(/^\/+|\/+$/g, '');
    const { data: list, error } = await supabase.storage.from(PF_BUCKET).list(clean, { limit: 1000 });
    if (error) { console.warn('[storage] deleteFolder list error', error?.message || error); return false; }
    if (list && list.length) {
      const paths = list.filter(f => f.name).map(f => `${clean}/${f.name}`);
      if (paths.length) await supabase.storage.from(PF_BUCKET).remove(paths);
    }
    return true;
  } catch (e) {
    console.warn('[storage] deleteFolder exception', e?.message || e);
    return false;
  }
}

// Storage 上のファイルを削除 (path 指定)
export async function supabaseDeleteFile(path) {
  if (!supabase || !path) return false;
  try {
    const { error } = await supabase.storage.from(PF_BUCKET).remove([path]);
    if (error) { console.warn('[storage] delete error', error?.message || error); return false; }
    return true;
  } catch (e) {
    console.warn('[storage] delete exception', e?.message || e);
    return false;
  }
}

// ★ 2026-10-13(ユーザー要望「提供記録も送迎表も、どの端末からでも元に戻せるように。容量の問題は解決したい」):
//   「元に戻す」の控えを app_state(店舗データ本体・約2.5MB)には入れず、別テーブル undo_snapshots に置く。
//   書込は RPC(push_undo_snapshot)経由で、同じ鍵(店舗・種類・skey)は新しい順に keep 件だけ残し、7日より古い控えはサーバーで消す。
//   テーブルが無い/通信が無いときは静かに諦めて端末内の控えだけで動く(sql/2026-10-13_undo_snapshots.sql を本部が実行して有効になる)。
export async function cloudUndoPush(storeId, kind, skey, t, label, data, keep = 25) {
  if (!supabase || !storeId || !kind || !skey) return null;
  try {
    const { data: id, error } = await supabase.rpc('push_undo_snapshot', { p_store_id: String(storeId), p_kind: String(kind), p_skey: String(skey), p_t: Number(t) || Date.now(), p_label: String(label || ''), p_data: data, p_keep: keep });
    if (error) throw error;
    return id;
  } catch (e) { try { console.warn('[undo] cloud push failed', e && e.message ? e.message : e); } catch {} return null; }
}
export async function cloudUndoList(storeId, kind, skey, limit = 25) {
  if (!supabase || !storeId || !kind || !skey) return [];
  try {
    const { data, error } = await supabase.from('undo_snapshots').select('id, t, label, data').eq('store_id', String(storeId)).eq('kind', String(kind)).eq('skey', String(skey)).order('t', { ascending: false }).limit(limit);
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  } catch (e) { try { console.warn('[undo] cloud list failed', e && e.message ? e.message : e); } catch {} return []; }
}
// ★ 2026-12-03 段 2(店舗データを軽くする設計): 新しい表 store_items(1 件 = 1 行・版 rev・消した印 deleted_at)の読み書き。
//   読む = store_items を直接(RLS: 自分の店舗だけ)・書く = 関数 put_store_items(証の店舗と一致しなければ書けない)。
//   表が無い・通信が無いときは null を返す(呼ぶ側は店舗データの中の控えだけで動く)。
//   opts.idPrefix: item_id がこの文字で始まる行だけ(利用者 1 人ぶん)・opts.cols: 取る列(既定は全部)
export async function storeItemsList(storeId, kind, opts = {}) {
  if (!supabase || !storeId || !kind) return null;
  try {
    const out = []; let from = 0;
    while (true) {
      let q = supabase.from('store_items').select(opts.cols || 'item_id, data, rev, deleted_at, saved_at, updated_at').eq('store_id', String(storeId)).eq('kind', String(kind));
      if (opts.idPrefix) q = q.like('item_id', String(opts.idPrefix).replace(/[%_\\]/g, (c) => '\\' + c) + '%');
      const { data, error } = await q.order('item_id', { ascending: true }).range(from, from + 999);
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];
      out.push(...rows); if (rows.length < 1000) break; from += 1000; // ★ 1 回 1000 行で切れる(tsumugi-fetch-limits)
    }
    return out;
  } catch (e) { try { console.warn('[store_items] list failed', e && e.message ? e.message : e); } catch {} return null; }
}
// rows: [{ kind, id, data, base_rev, saved_at, deleted, by }]。40 行ずつ送る。返事は行ごとの { kind, id, ok, rev, ... } を並べたもの(通信の失敗は null)
export async function storeItemsPut(storeId, rows) {
  if (!supabase || !storeId || !Array.isArray(rows) || !rows.length) return Array.isArray(rows) && !rows.length ? [] : null;
  const out = [];
  try {
    for (let i = 0; i < rows.length; i += 40) {
      const { data, error } = await supabase.rpc('put_store_items', { p_store_id: String(storeId), p_rows: rows.slice(i, i + 40) });
      if (error) throw error;
      if (Array.isArray(data)) out.push(...data);
    }
    return out;
  } catch (e) { try { console.warn('[store_items] put failed', e && e.message ? e.message : e); } catch {} return out.length ? out : null; }
}
export async function cloudUndoDelete(storeId, id) {
  if (!supabase || !storeId || id == null) return false;
  try { const { error } = await supabase.rpc('delete_undo_snapshot', { p_store_id: String(storeId), p_id: Number(id) }); if (error) throw error; return true; }
  catch (e) { try { console.warn('[undo] cloud delete failed', e && e.message ? e.message : e); } catch {} return false; }
}
