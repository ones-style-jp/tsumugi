// つむぎ: カレンダーを iPhone・Google のカレンダーに出す(★ 2026-12-12 trial735・11/27 本部の決定: URL は店舗ごとに 1 つ・名前と題名は出す(対策つき))
//
// GET  /cal/<店舗>/<鍵>.ics (= /api/calendar?s=<店舗>&k=<鍵>)   → 予定とタスク(text/calendar)。ログインなしで読める(カレンダーのアプリが読みに来るため)
// GET  /cal/<店舗>/<鍵>/<指定>.ics (= ...&o=<指定>)              ★ 2026-12-12 trial737。指定は「.」でつなぐ:
//        a<管理者の番号(base64url)>  管理者用(「管理者だけ」の予定・タスクも出す)。鍵は その方だけのもの。読むたびに 今も管理者かを確かめ、管理者でなければ全員用と同じ中身
//        c<色 6 桁> / task / rest    色分け用(そのラベルの予定だけ・タスクだけ・ラベルに無い色の予定だけ)
// GET  /cal/<店舗>/<鍵>.mobileconfig ・ /cal/<店舗>/<鍵>/a<番号>.mobileconfig   ★ 2026-12-15 trial755
//        iPhone・iPad・Mac の構成プロファイル(色分けの照会カレンダーを まとめて 1 回で入れる)。中の URL は上の色分けの .ics と同じ鍵
// POST /api/calendar { action, token, store_id?, member_id? }
//   status                 → { on, url?, adminUrl?, at?, admin }   職員ならだれでも(スマホに入れるのは職員それぞれ)。adminUrl は 今 管理者の方にだけ返す
//   issue  (管理者・本部)   → { on:true, url }           出しはじめる(もうあれば同じ URL)
//   renew  (管理者・本部)   → { on:true, url }           URL を作り直す(前の URL は止まる)
//   stop   (管理者・本部)   → { on:false }               出すのをやめる
//
// 鍵: 店舗ごとに 乱数(n)を app_secrets 'cal_feed_<店舗>' に置き、URL の鍵は HMAC(サーバーの鍵, 店舗|n)。表には URL そのものを置かない。
//   作り直す=乱数を替える・やめる=行を消す。
// 対策: 出すのは 今日の 31 日前〜92 日先 だけ／申し送り・「管理者だけ」は出さない／店舗の保存が 14 日間 無ければ 題名と名前を伏せる(_ics.js)
// 本部の作業は要らない(既存の app_secrets を使う)。画面: 各種設定 → システム「端末のカレンダーに出す」(trial744 で名前を変えた・前は「スマホのカレンダーに出す」)(App.jsx TsuCalFeedCard)
import crypto from 'crypto';
import { isStoreAdminNow, JST_OFF, isoOfJst } from './_push_plan.js';
import { buildIcs, buildProfile, calPartsOf, CAL_MASK_DAYS, CAL_PAST_DAYS, CAL_AHEAD_DAYS } from './_ics.js';

const SUPA_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hdrs = () => ({ apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' });
const unb64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const sign = (payload) => crypto.createHmac('sha256', 'tsumugi-staff-token|' + SERVICE_KEY).update(payload).digest('hex'); // staff-auth.js と同じ
function readToken(token) {
  try {
    const [payload, sig] = String(token || '').split('.'); if (!payload || !sig) return null;
    const expect = sign(payload);
    if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    const t = JSON.parse(unb64u(payload)); if (!t || !t.sid || !t.exp || Date.now() > Number(t.exp)) return null;
    return t;
  } catch { return null; }
}
async function sb(path, init) {
  const r = await fetch(`${SUPA_URL}/rest/v1/${path}`, { ...(init || {}), headers: { ...hdrs(), ...((init && init.headers) || {}) } });
  const text = await r.text().catch(() => ''); let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!r.ok) { const e = new Error((json && (json.message || json.error)) || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return json;
}
const STORE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const feedKey = (storeId) => 'cal_feed_' + storeId;
async function feedLoad(storeId) { const rows = await sb(`app_secrets?select=value&key=eq.${encodeURIComponent(feedKey(storeId))}&limit=1`); if (!Array.isArray(rows) || !rows.length) return null; try { const v = JSON.parse(rows[0].value || '{}'); return (v && v.n) ? v : null; } catch { return null; } }
async function feedSave(storeId, v) {
  const value = JSON.stringify(v), updated_at = new Date().toISOString(), key = feedKey(storeId);
  const r = await sb(`app_secrets?key=eq.${encodeURIComponent(key)}&select=key`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at, updated_by: 'calendar' }) });
  if (Array.isArray(r) && r.length) return;
  await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify({ key, value, updated_at, updated_by: 'calendar' }) });
}
async function feedDel(storeId) { await sb(`app_secrets?key=eq.${encodeURIComponent(feedKey(storeId))}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); }
const b64u = (s) => Buffer.from(String(s), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// 鍵: 全員用は 店舗|乱数。管理者用は 店舗|乱数|adm|番号(全員用の鍵からは作れない)
const keyOf = (storeId, n, admMid) => crypto.createHmac('sha256', 'tsumugi-cal-feed|' + SERVICE_KEY).update(storeId + '|' + n + (admMid ? '|adm|' + admMid : '')).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sameKey = (a, b) => { try { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); } catch { return false; } };
const PROD_HOST = 'tsumugi.ones-style.co.jp';
const hostOf = (req) => { const h = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '').split(',')[0].trim(); return /^[A-Za-z0-9.-]+(:\d+)?$/.test(h) ? h : PROD_HOST; };
const baseOf = (req) => { const h = hostOf(req); return `${/^localhost(:\d+)?$/.test(h) ? 'http' : 'https'}://${h}`; };
const urlOf = (req, storeId, n) => `${baseOf(req)}/cal/${storeId}/${keyOf(storeId, n)}.ics`;
const adminUrlOf = (req, storeId, n, mid) => `${baseOf(req)}/cal/${storeId}/${keyOf(storeId, n, mid)}/a${b64u(mid)}.ics`;
// 指定(o): { mid, only } か null(読めない指定)
const parseOpt = (o) => { const out = { mid: '', only: '' }; const s = String(o || '').replace(/\.ics$/i, ''); if (!s) return out;
  for (const t of s.split('.')) {
    if (/^a[A-Za-z0-9_-]{1,120}$/.test(t) && !out.mid) { try { out.mid = unb64u(t.slice(1)); } catch { return null; } if (!out.mid) return null; }
    else if (/^c[0-9a-fA-F]{6}$/.test(t) && !out.only) out.only = '#' + t.slice(1).toLowerCase();
    else if ((t === 'task' || t === 'rest') && !out.only) out.only = t;
    else return null;
  }
  return out; };

async function storeAll(storeId) {
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=updated_at,ev:data->scheduleEvents,cl:data->systemSettings->scheduleColorLabels,cd:data->systemSettings->facilityInfo->closedDays,hol:data->holidays,nm:data->systemSettings->facilityInfo->name,pt:data->patients&limit=1`);
  const r = (Array.isArray(rows) && rows[0]) || null; if (!r) return null;
  const names = {}; (Array.isArray(r.pt) ? r.pt : []).forEach(p => { if (p && p.id != null && p.name) names[String(p.id)] = String(p.name); });
  return { updatedAt: r.updated_at || '', events: Array.isArray(r.ev) ? r.ev : [], colorLabels: Array.isArray(r.cl) ? r.cl : [], closedDays: Array.isArray(r.cd) ? r.cd : [0], holidays: Array.isArray(r.hol) ? r.hol : [], storeName: typeof r.nm === 'string' ? r.nm : '', names };
}
async function storeAdminData(storeId) {
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=sm:data->storeMembers,st:data->diarySettings->staff,ad:data->systemSettings->adminDelegate&limit=1`);
  const r = (Array.isArray(rows) && rows[0]) || {};
  return { storeMembers: Array.isArray(r.sm) ? r.sm : [], staff: Array.isArray(r.st) ? r.st : [], adminDelegate: (r.ad && typeof r.ad === 'object') ? r.ad : null };
}
const plain = (res, code, text) => { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); return res.status(code).send(text); };

export default async function handler(req, res) {
  if (!SUPA_URL || !SERVICE_KEY) return res.status(500).json({ error: 'サーバーの設定が足りません（本部へ連絡してください）' });
  try {
    if (req.method === 'GET') {
      const q = req.query || {}; const storeId = String(q.s || '');
      const prof = q.o != null && q.o !== '' ? /\.mobileconfig$/i.test(String(q.o)) : /\.mobileconfig$/i.test(String(q.k || ''));
      const k = String(q.k || '').replace(/\.(ics|mobileconfig)$/i, ''); const oRaw = String(q.o || '').replace(/\.mobileconfig$/i, '');
      if (!STORE_RE.test(storeId) || !/^[A-Za-z0-9_-]{20,64}$/.test(k)) return plain(res, 404, 'not found');
      const f = await feedLoad(storeId);
      const op = parseOpt(oRaw); if (!op || (prof && op.only)) return plain(res, 404, 'not found');
      if (!f || !sameKey(k, keyOf(storeId, f.n, op.mid))) return plain(res, 404, 'not found');
      const d = await storeAll(storeId); if (!d) return plain(res, 404, 'not found');
      if (prof) { // 構成プロファイル: 中身(予定)は入れない。色分けの URL だけ
        const url = op.mid ? adminUrlOf(req, storeId, f.n, op.mid) : urlOf(req, storeId, f.n);
        const xml = buildProfile({ url, storeId, storeName: d.storeName, admin: !!op.mid, seed: storeId + '|' + (op.mid ? 'adm|' + op.mid : 'all'), parts: calPartsOf(d, !!op.mid) });
        res.setHeader('Content-Type', 'application/x-apple-aspen-config'); res.setHeader('Content-Disposition', 'attachment; filename="tsumugi-calendar.mobileconfig"');
        res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        return res.status(200).send(xml);
      }
      // 管理者用: 読むたびに 今も管理者かを確かめる(交代・退職のあとは 全員用と同じ中身になる)
      let admin = false; if (op.mid) { try { admin = isStoreAdminNow(op.mid, await storeAdminData(storeId), isoOfJst(new Date(Date.now() + JST_OFF))); } catch { admin = false; } }
      const now = Date.now(); const last = Date.parse(d.updatedAt) || 0;
      const masked = !(last > 0 && (now - last) <= CAL_MASK_DAYS * 86400000);
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return res.status(200).send(buildIcs(d, now, { masked, admin, only: op.only }));
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const t = readToken(body.token); if (!t) return res.status(401).json({ error: 'ログインし直してください' });
    const isHq = t.role === 'super_admin'; const storeId = String((isHq ? body.store_id : t.store_id) || '');
    if (!STORE_RE.test(storeId)) return res.status(400).json({ error: '店舗が分かりません' });
    const action = String(body.action || 'status');
    const mid = String(body.member_id == null ? '' : body.member_id).slice(0, 80);
    const today = isoOfJst(new Date(Date.now() + JST_OFF));
    const isAdmin = async () => { if (isHq) return true; if (!mid) return false; try { return isStoreAdminNow(mid, await storeAdminData(storeId), today); } catch { return false; } };
    const info = { pastDays: CAL_PAST_DAYS, aheadDays: CAL_AHEAD_DAYS, maskDays: CAL_MASK_DAYS };
    if (action === 'status') {
      const f = await feedLoad(storeId); const adm = await isAdmin(); const memAdm = adm && !!mid && !isHq ? true : (adm && !!mid && isHq ? await (async () => { try { return isStoreAdminNow(mid, await storeAdminData(storeId), today); } catch { return false; } })() : false);
      return res.status(200).json({ ...info, on: !!f, ...(f ? { url: urlOf(req, storeId, f.n), at: f.at || '', ...(memAdm ? { adminUrl: adminUrlOf(req, storeId, f.n, mid) } : {}) } : {}), admin: adm });
    }
    if (action === 'issue' || action === 'renew' || action === 'stop') {
      if (!(await isAdmin())) return res.status(403).json({ error: '管理者の方だけが変えられます。スタッフ切替で管理者の方を選んでから、もう一度押してください' });
      if (action === 'stop') { await feedDel(storeId); return res.status(200).json({ ...info, on: false, admin: true }); }
      let f = await feedLoad(storeId);
      if (!f || action === 'renew') { f = { n: crypto.randomBytes(24).toString('hex'), at: new Date().toISOString(), by: String(t.sid).slice(0, 80) }; await feedSave(storeId, f); }
      const memAdm2 = !!mid && (!isHq || await (async () => { try { return isStoreAdminNow(mid, await storeAdminData(storeId), today); } catch { return false; } })());
      return res.status(200).json({ ...info, on: true, url: urlOf(req, storeId, f.n), ...(memAdm2 ? { adminUrl: adminUrlOf(req, storeId, f.n, mid) } : {}), at: f.at || '', admin: true });
    }
    return res.status(400).json({ error: '分からない操作です' });
  } catch (e) {
    if (req.method === 'GET') return plain(res, 503, 'temporarily unavailable');
    return res.status(500).json({ error: 'カレンダーの設定に失敗しました。少し待ってから、もう一度お試しください' });
  }
}
