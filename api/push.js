// つむぎ: Web プッシュ通知(2026-10-27・第1段階=カレンダーの予定を、その店舗で通知を許可した端末へ)
//
// POST /api/push { action, ... }
//   key                                   → { publicKey }          送信の鍵(公開)。初回に作って app_secrets 'push_vapid' に保存(以後変えない)
//   subscribe   { token, store_id?, sub, device, origin } → { ok, count }  この端末を店舗の通知先に登録(app_secrets 'push_subs')
//   unsubscribe { token, store_id?, endpoint }           → { ok }
//   test        { token, store_id?, endpoint }           → { ok }   この端末へテスト通知
//   status      { token, store_id? }                     → { count } 店舗の通知先の端末数
//   preview     { token(本部), store_id }                → { items } いま送るもの(送らない・確認用)
//   admin       { token, store_id?, endpoint, on, member_id } → { ok, admin }  ★ 2026-12-09 trial712: 「管理者だけ」の予定・タスクの通知を、この端末にも届ける/届けない。
//                 入れられるのは、今 その店舗の管理者の方(member_id = スタッフ切替で選んだ方)だけ。外すのはだれでも。送る前にも毎回 管理者かを確かめる
// GET  /api/push (Vercel Cron・1分おき)     → 送る時刻になった予定の通知を送る(api/_push_plan.js)
//
// 本部の作業は要らない: 鍵・通知先・送信済みの控えは、すべて既存の app_secrets(サーバーだけが読める表)に保存する。
// 通知の文: 2026-11-27 trial645 から、店舗の設定(既定 on)で予定の中身(ラベル・題名・利用者名)を出す。つむぎを N 日(既定 7)開いていない端末には
//   今までどおりラベルと時刻だけ(_push_plan.js payloadFor)。ロック中に隠すのは端末の設定。押すとつむぎ(ログインを通る)のカレンダーが開く。
import crypto from 'crypto';
import webpush from 'web-push';
import { planStore, payloadFor, JST_OFF, isStoreAdminNow, isoOfJst, planDueWanted, planDueItem } from './_push_plan.js';
import { planDueNotice } from '../src/lib/planDues.js'; // ★ trial803: 計画書の見直しの時期(画面の作成予定と同じ数え方)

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
async function kvLoad(key) { try { const rows = await sb(`app_secrets?select=value&key=eq.${encodeURIComponent(key)}&limit=1`); const v = rows && rows[0] && rows[0].value; const j = v ? JSON.parse(v) : {}; return (j && typeof j === 'object') ? j : {}; } catch { return {}; } }
async function kvSave(key, g) {
  const value = JSON.stringify(g), updated_at = new Date().toISOString();
  try { const r = await sb(`app_secrets?key=eq.${encodeURIComponent(key)}&select=key`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at, updated_by: 'push' }) }); if (Array.isArray(r) && r.length) return; } catch {}
  try { await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value, updated_at, updated_by: 'push' }) }); } catch {}
}
// 送信の鍵: 初回だけ作る。鍵を変えると全端末の登録が使えなくなるので、ある限り作り直さない・上書きしない
//   (読めなかったときに作り直すと上書きになるため、読み出しの失敗は失敗として返す)
async function vapid() {
  const rd = async () => { const rows = await sb('app_secrets?select=value&key=eq.push_vapid&limit=1'); if (!Array.isArray(rows) || !rows.length) return { none: true }; let v = null; try { v = JSON.parse(rows[0].value || '{}'); } catch {} return (v && v.publicKey && v.privateKey) ? v : { broken: true }; };
  let v = await rd(); if (v.publicKey) return v;
  if (v.broken) throw new Error('通知の送信の鍵が読めません（本部へ連絡してください）');
  const k = webpush.generateVAPIDKeys(); const now = new Date().toISOString();
  try { await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify({ key: 'push_vapid', value: JSON.stringify({ publicKey: k.publicKey, privateKey: k.privateKey, at: now }), updated_at: now, updated_by: 'push' }) }); } catch {}
  v = await rd(); if (v.publicKey) return v; // 同時に作られた場合も、保存された方を使う
  throw new Error('通知の送信の鍵を作れませんでした');
}
const subId = (endpoint, storeId) => crypto.createHash('sha256').update(String(endpoint) + '|' + String(storeId)).digest('hex').slice(0, 32);
const SUB_PREFIX = 'push_sub_';
async function loadSubs() {
  const out = {};
  const rows = await sb(`app_secrets?select=key,value&key=like.${SUB_PREFIX}*`);
  (Array.isArray(rows) ? rows : []).forEach(r => { try { const v = JSON.parse(r.value || '{}'); if (v && v.endpoint && v.storeId) out[String(r.key).slice(SUB_PREFIX.length)] = v; } catch {} });
  const legacy = await kvLoad('push_subs'); // 2026-10-27 の最初の形(1行にまとめていた)
  Object.values(legacy).forEach(v => { if (v && v.endpoint && v.storeId) { const id = subId(v.endpoint, v.storeId); if (!out[id]) out[id] = { ...v, _legacy: true }; } });
  return out;
}
async function saveSub(id, v) {
  const value = JSON.stringify({ ...v, _legacy: undefined }), updated_at = new Date().toISOString(), key = SUB_PREFIX + id;
  const r = await sb(`app_secrets?key=eq.${encodeURIComponent(key)}&select=key`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at, updated_by: 'push' }) });
  if (Array.isArray(r) && r.length) return;
  await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify({ key, value, updated_at, updated_by: 'push' }) });
}
async function delSub(id) { try { await sb(`app_secrets?key=eq.${encodeURIComponent(SUB_PREFIX + id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); } catch {} }
// 前の形の控えを1行ずつに移して空にする(書き込みのついでに1回)
async function migrateLegacy(subs) { const L = Object.entries(subs).filter(([, v]) => v._legacy); if (!L.length) return; for (const [id, v] of L) { try { await saveSub(id, v); } catch {} delete v._legacy; } await kvSave('push_subs', {}); }
const PROD = 'https://tsumugi.ones-style.co.jp';
const okOrigin = (o) => { const s = String(o || ''); return s === PROD || /^https:\/\/tsumugi[a-z0-9-]*\.vercel\.app$/.test(s) || /^http:\/\/localhost(:\d+)?$/.test(s); };
async function sendTo(sub, payload, v, ttl) {
  webpush.setVapidDetails(PROD, v.publicKey, v.privateKey);
  // ★ 2026-12-07: 預かってもらう時間は通知ごと(30分前の通知は開始の時刻まで・開始の通知は 15 分。ほかは 1 時間)
  const T = Math.max(60, Math.min(3600, Number(ttl) || 3600));
  // ★ 2026-12-08: 1 通ごとに 8 秒で打ち切る(返事をしない送り先が 1 つあると、後ろの端末が待たされていた)
  try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: T, urgency: 'high', timeout: 8000 }); return { ok: true }; }
  catch (e) { const st = e && e.statusCode; return { ok: false, status: st || 0, gone: st === 404 || st === 410 }; }
}
async function storeData(storeId) {
  // ★ 2026-10-30: タスクの繰り返し(毎月（最終営業日）・毎日は営業日だけ)のため、定休日と休業日も読む
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=ev:data->scheduleEvents,pn:data->systemSettings->pushNotify,cl:data->systemSettings->scheduleColorLabels,cd:data->systemSettings->facilityInfo->closedDays,hol:data->holidays&limit=1`);
  const r = (Array.isArray(rows) && rows[0]) || {};
  return { events: Array.isArray(r.ev) ? r.ev : [], cfg: r.pn || null, colorLabels: Array.isArray(r.cl) ? r.cl : [], closedDays: Array.isArray(r.cd) ? r.cd : [0], holidays: Array.isArray(r.hol) ? r.hol : [] };
}
// ★ 2026-11-27 trial645: 利用者名(中身つきの通知に出す)。利用者の一覧は大きいので、送る通知に利用者つきの予定があるときだけ読む
async function storeNames(storeId) {
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=pt:data->patients&limit=1`);
  const pt = (Array.isArray(rows) && rows[0] && Array.isArray(rows[0].pt)) ? rows[0].pt : [];
  const m = {}; pt.forEach(p => { if (p && p.id != null && p.name) m[String(p.id)] = String(p.name); }); return m;
}
// ★ 2026-12-23 trial803: 計画書の見直しの時期の数(朝の通知)。利用者と計画書の一覧は大きいので、店舗が この通知を入れていて 送る時刻になったときだけ 1 日 1 回読む
async function storePlanNotice(storeId, nowMs) {
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=pt:data->patients,tk:data->tsushoKeikakuRecords,kk:data->kinouKeikakuRecords,uk:data->undoukiRecords,adl:data->adlRecords,ps:data->planSigns,ad:data->systemSettings->addons,us:data->systemSettings->undoukiSeparate&limit=1`);
  const r = (Array.isArray(rows) && rows[0]) || null; if (!r) return null;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const j = new Date(nowMs + JST_OFF); // 日本の今日(サーバーの時計は UTC)
  return planDueNotice({ patients: arr(r.pt), tsushoKeikakuRecords: arr(r.tk), kinouKeikakuRecords: arr(r.kk), undoukiRecords: arr(r.uk), adlRecords: arr(r.adl), planSigns: arr(r.ps),
    systemSettings: { addons: (r.ad && typeof r.ad === 'object') ? r.ad : {}, undoukiSeparate: !!r.us } }, new Date(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()));
}
// ★ 2026-12-09 trial712: 管理者かどうかを確かめる材料(スタッフ切替の名簿・日誌の担当職員・管理者の一時的な譲り先)。「管理者だけ」の通知を送るときと、端末で入れるときだけ読む
async function storeAdminData(storeId) {
  const rows = await sb(`app_state?key=eq.${encodeURIComponent(storeId)}&select=sm:data->storeMembers,st:data->diarySettings->staff,ad:data->systemSettings->adminDelegate&limit=1`);
  const r = (Array.isArray(rows) && rows[0]) || {};
  return { storeMembers: Array.isArray(r.sm) ? r.sm : [], staff: Array.isArray(r.st) ? r.st : [], adminDelegate: (r.ad && typeof r.ad === 'object') ? r.ad : null };
}
const todayJst = (nowMs) => isoOfJst(new Date(nowMs + JST_OFF));
const subAdminOk = (s, ad, nowMs) => !!(s && s.admin && s.admin.member != null && isStoreAdminNow(s.admin.member, ad, todayJst(nowMs)));

async function runCron(nowMs, dryStore) {
  // ★ 2026-10-28(ユーザー「30分前にはちゃんと通知が来るように1分おきに」): 定時は5分おき→1分おき(vercel.json)。
  //   毎分動くので、夜(20時〜7時・送るものが無い)は何も読まずに終え、送った控えは変わったときだけ保存する
  if (!dryStore) { const jh = new Date(nowMs + JST_OFF).getUTCHours(); if (jh < 7 || jh >= 20) return { stores: 0, sent: 0, night: true }; }
  const subs = await loadSubs(); const sent = await kvLoad('push_sent'); if (!dryStore) await migrateLegacy(subs);
  let changed = false;
  Object.keys(sent).forEach(k => { if (nowMs - Number(sent[k] || 0) > 3 * 86400000) { delete sent[k]; changed = true; } });
  const byStore = {}; Object.entries(subs).forEach(([id, s]) => { if (s && s.storeId && s.endpoint) (byStore[s.storeId] = byStore[s.storeId] || []).push([id, s]); });
  const stores = dryStore ? [dryStore] : Object.keys(byStore);
  // 1) 送るものを決める
  const todo = []; const preview = []; const admOk = {}; // ★ trial712: 店舗ごとの「管理者だけの通知を届けてよい端末」
  for (const storeId of stores) {
    let d; try { d = await storeData(storeId); } catch { continue; }
    let items = planStore({ storeId, ...d }, nowMs, sent);
    if (items.some(it => !it.skip && it.needNames)) { try { const names = await storeNames(storeId); items = planStore({ storeId, ...d, names }, nowMs, sent); } catch {} } // ★ trial645
    if (planDueWanted({ storeId, cfg: d.cfg }, nowMs, sent)) { let nt = null; try { nt = await storePlanNotice(storeId, nowMs); } catch {} items.push(planDueItem({ storeId, notice: nt }, nowMs)); } // ★ trial803: 計画書の見直しの時期(読めなかった日は 送らずに控えだけ)
    if (dryStore) { preview.push(...items); continue; }
    for (const it of items) { sent[it.key] = nowMs; changed = true; if (!it.skip) todo.push([storeId, it]); }
    // ★ trial712: 「管理者だけ」の通知があるときだけ、届けてよい端末(入れた方が今も管理者)を確かめる。読めなければ どの端末にも送らない
    if (items.some(it => !it.skip && it.adminOnly) && (byStore[storeId] || []).some(([, s]) => s && s.admin)) {
      try { const ad = await storeAdminData(storeId); admOk[storeId] = new Set((byStore[storeId] || []).filter(([, s]) => subAdminOk(s, ad, nowMs)).map(([id]) => id)); } catch { admOk[storeId] = new Set(); }
    }
  }
  if (dryStore) return { items: preview };
  // 2) 送る前に控えを保存する(1分おきなので、次の回と重ねて送らないため)。鍵が読めないときは控えも残さない(次の回に送り直す)
  const v = todo.length ? await vapid() : null;
  if (changed) await kvSave('push_sent', sent);
  // 3) 送る
  // ★ 2026-12-08(本部「電波のある iPhone・Apple Watch でも、30分前の通知が開始の時刻に一緒に来た」):
  //   ・1 台ずつ順番に送っていた → 8 台ずつ並べて送る(端末が多い店舗で、後ろの端末ほど遅くなる・途中で時間切れになるのを防ぐ)
  //   ・通知に「開始の時刻 at」「決めた時刻 ts」を入れる。端末が届いた時刻で「◯分前」を数え直し、どれだけ遅れて届いたかを控える(public/sw-push.js)
  //   ・いつ・何台に・何ミリ秒で送ったかを app_secrets 'push_log' に控える(新しい 300 件・送ったときだけ書く)。次に遅れたとき、送る側か届ける側かを本部の SQL で見分ける
  let n = 0; const gone = new Set(); const t0 = Date.now(); const stat = new Map();
  const jobs = []; for (const [storeId, it] of todo) for (const [id, s] of (byStore[storeId] || [])) { if (it.adminOnly && !(admOk[storeId] && admOk[storeId].has(id))) continue; jobs.push({ storeId, it, id, s }); } // ★ trial712: 「管理者だけ」は入れた端末にだけ
  let ji = 0;
  const worker = async () => {
    while (ji < jobs.length) {
      const { storeId, it, id, s } = jobs[ji++];
      const pl = payloadFor(it, s, nowMs); // ★ trial645: 中身つきか伏せた文かは端末ごと
      const r = await sendTo(s, { title: pl.title, body: pl.body, tag: it.tag, url: (okOrigin(s.origin) ? s.origin : PROD) + it.path, ...(it.at ? { at: it.at } : {}), ts: nowMs }, v, it.ttl);
      const st = stat.get(it.key) || { t: nowMs, k: it.key, kind: it.kind, ok: 0, ng: 0, ms: 0, ...(it.adminOnly ? { adm: 1 } : {}) }; stat.set(it.key, st);
      if (r.ok) { n++; st.ok++; } else { st.ng++; if (r.gone) gone.add(id); else st.err = r.status || 0; }
      st.ms = Date.now() - t0;
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, jobs.length) }, worker));
  for (const id of gone) await delSub(id); // 1行ずつ消す(ほかの登録には触れない)
  if (stat.size) { try { const lg = await kvLoad('push_log'); const list = Array.isArray(lg.list) ? lg.list : []; list.push(...stat.values()); await kvSave('push_log', { list: list.slice(-300) }); } catch {} }
  return { stores: stores.length, sent: n };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!SUPA_URL || !SERVICE_KEY) return res.status(500).json({ error: 'サーバーの設定が不足しています' });
  let body = {};
  if (req.method === 'POST') { try { body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}'); } catch { body = {}; } }
  const action = String(body.action || (req.query && req.query.action) || '');
  try {
    // ★ Vercel Cron(GET・1分おき・2026-10-28 までは5分おき)。CRON_SECRET を設定しているときはそれを確かめる
    if (req.method === 'GET' && (!action || action === 'cron')) {
      const secret = process.env.CRON_SECRET;
      const ua = String(req.headers['user-agent'] || '');
      if (secret ? req.headers.authorization !== `Bearer ${secret}` : !/vercel-cron/i.test(ua)) return res.status(401).json({ error: 'Unauthorized' });
      return res.status(200).json(await runCron(Date.now()));
    }
    if (action === 'key') { const v = await vapid(); return res.status(200).json({ publicKey: v.publicKey }); }
    const t = readToken(body.token); if (!t) return res.status(401).json({ error: 'ログインし直してください' });
    const isHq = t.role === 'super_admin';
    const storeId = String((isHq ? body.store_id : t.store_id) || '');
    if (!storeId) return res.status(400).json({ error: '店舗に入ってから設定してください' });
    if (action === 'preview') { if (!isHq) return res.status(403).json({ error: '本部だけが使えます' }); return res.status(200).json(await runCron(Number(body.now) || Date.now(), storeId)); }
    const subs = await loadSubs(); await migrateLegacy(subs);
    const mineCount = () => Object.values(subs).filter(x => x && x.storeId === storeId).length;
    if (action === 'status') { const ep = String(body.endpoint || ''); const me = ep ? subs[subId(ep, storeId)] : null;
      // ★ trial712: この端末に「管理者だけ」の通知が届くか(入れてあって、入れた方が今も管理者)。adminSet = 入れてあるか
      let admin = false; if (me && me.admin) { try { admin = subAdminOk(me, await storeAdminData(storeId), Date.now()); } catch {} }
      return res.status(200).json({ count: mineCount(), registered: ep ? !!me : null, admin, adminSet: !!(me && me.admin) }); }
    if (action === 'admin') {
      const id = subId(body.endpoint, storeId); const sv = subs[id]; if (!sv) return res.status(404).json({ error: 'この店舗では、この端末はまだ通知先になっていません。先に「この端末に通知を届ける」を押してください', notRegistered: true });
      if (body.on === true) {
        const mid = String(body.member_id == null ? '' : body.member_id).slice(0, 80);
        const ad = await storeAdminData(storeId);
        if (!mid || !isStoreAdminNow(mid, ad, todayJst(Date.now()))) return res.status(403).json({ error: '管理者の方だけが入れられます。スタッフ切替で管理者の方を選んでから、もう一度押してください' });
        sv.admin = { member: mid, at: new Date().toISOString() };
      } else delete sv.admin;
      await saveSub(id, sv);
      return res.status(200).json({ ok: true, admin: !!sv.admin });
    }
    if (action === 'subscribe') {
      const sv = body.sub || {}; const ep = String(sv.endpoint || ''); const k = sv.keys || {};
      if (!/^https:\/\//.test(ep) || ep.length > 1000 || !k.p256dh || !k.auth) return res.status(400).json({ error: '通知の登録の形が正しくありません' });
      const origin = okOrigin(body.origin) ? String(body.origin) : PROD;
      const id = subId(ep, storeId); const prev = subs[id] || {};
      const v = { endpoint: ep, keys: { p256dh: String(k.p256dh).slice(0, 200), auth: String(k.auth).slice(0, 100) }, storeId, staffId: String(t.sid), device: String(body.device || '').slice(0, 40), origin, at: prev.at || new Date().toISOString(), seen: new Date().toISOString(), ...(prev.admin ? { admin: prev.admin } : {}) }; // ★ trial712: 「管理者だけも届ける」は登録し直しても残す
      await saveSub(id, v); subs[id] = v;
      // 1店舗の端末は 60 台まで(古いものから外す)
      const mine = Object.entries(subs).filter(([, x]) => x && x.storeId === storeId).sort((a2, b2) => String(a2[1].seen || '').localeCompare(String(b2[1].seen || '')));
      while (mine.length > 60) { const [rid] = mine.shift(); await delSub(rid); delete subs[rid]; }
      return res.status(200).json({ ok: true, count: mineCount() });
    }
    if (action === 'unsubscribe') {
      const ep = String(body.endpoint || ''); const id = subId(ep, storeId); if (subs[id]) { await delSub(id); delete subs[id]; }
      return res.status(200).json({ ok: true, remaining: Object.values(subs).filter(x => x && x.endpoint === ep).length });
    }
    if (action === 'test') {
      const id = subId(body.endpoint, storeId); const sv = subs[id]; if (!sv) return res.status(404).json({ error: 'この店舗では、この端末はまだ通知先になっていません。「この端末に通知を届ける」を押してください', notRegistered: true });
      // ★ trial712: 「管理者だけ」の通知の見本(この端末に入れてあって、入れた方が今も管理者のときだけ)
      if (body.admin === true) {
        let ok = false; try { ok = subAdminOk(sv, await storeAdminData(storeId), Date.now()); } catch {}
        if (!ok) return res.status(403).json({ error: 'この端末には「管理者だけ」の通知を届ける設定が入っていません' });
        const r2 = await sendTo(sv, { title: '管理者の予定30分前', body: '10:00 予定：ここに題名が出ます（テスト）', tag: `tsumugi-test-${Date.now()}`, url: (okOrigin(sv.origin) ? sv.origin : PROD) + '/' }, await vapid());
        if (r2.gone) await delSub(id);
        return r2.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: `通知を送れませんでした(${r2.status || '通信'})。もう一度「この端末に通知を届ける」を押してください` });
      }
      // 2026-10-27: 印(tag)は毎回ちがうものにする(同じ印だと前のテストの通知に上書きされ、音も表示も出ない端末がある)
      const r = await sendTo(sv, { title: 'つむぎ 通知のテスト', body: 'この端末に予定のお知らせが届きます。例: 予定30分前　10:00 担当者会議：ご自宅で（○○様）', tag: `tsumugi-test-${Date.now()}`, url: (okOrigin(sv.origin) ? sv.origin : PROD) + '/' }, await vapid());
      if (r.gone) await delSub(id);
      return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: `通知を送れませんでした(${r.status || '通信'})。もう一度「この端末に通知を届ける」を押してください` });
    }
    return res.status(400).json({ error: '不明な操作です' });
  } catch (e) {
    return res.status(500).json({ error: (e && e.message) || '通知の処理に失敗しました' });
  }
}
export { runCron }; // 検査用(scripts/chk_1027push_api.mjs)
