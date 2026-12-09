// 2026-12-09 trial712: 「管理者だけ」の予定・タスクの通知を、管理者が入れた端末にだけ送る
//   ① 決める側(api/_push_plan.js): みんなの通知は前と同じ・管理者の通知は別の鍵と見出し・中身は みんなの通知と同じ決まりで出す(trial713)
//   ② 今も管理者か(isStoreAdminNow): スタッフ切替の名簿・日誌の担当職員(役職の履歴)・一時的な譲り先
//   ③ 送る側(api/push.js): 入れた端末にだけ届く・管理者を外れたら届かない・入れる/外す/状態/テスト
//   偽の Supabase と偽の送り先で通す(本物へはつながない)。
//   実行(repo の直下で): PUSH_TEST_CERT_DIR=<自己署名の鍵の場所> NODE_TLS_REJECT_UNAUTHORIZED=0 node scripts/chk_1209admpush.mjs
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import crypto from 'node:crypto';
import ece from 'http_ece';
const r = {};
const J = (y, m, d, hh, mm, ss = 0) => Date.UTC(y, m - 1, d, hh - 9, mm, ss); // 日本時間 → ms
const b64u = (x) => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const { planStore, isStoreAdminNow } = await import('../api/_push_plan.js');

// ---------- ① 決める側 ----------
const E1 = { id: 'e1', date: '2026-12-07', start: '14:15', title: '担当者会議', color: '#3b82f6', patientId: 3 };
const A1 = { id: 'a1', date: '2026-12-07', start: '14:15', title: '賞与の面談', color: '#ef4444', patientId: 5, adminOnly: true };
const T1 = { id: 't1', kind: 'task', date: '2026-12-07', start: '14:15', title: '給与の締め', adminOnly: true };
const M1 = { id: 'm9', kind: 'memo', date: '2026-12-07', title: '申し送り', adminOnly: true };
const base = { storeId: 's1', colorLabels: [], cfg: null };
const strip = (a) => JSON.stringify(a.filter(x => !x.adminOnly && !String(x.key).includes('|adm|')));
const times = [J(2026, 12, 6, 17, 0), J(2026, 12, 7, 9, 0), J(2026, 12, 7, 13, 45), J(2026, 12, 7, 14, 15), J(2026, 12, 7, 12, 0)];
r.plan_normal_unchanged = times.every(t => strip(planStore({ ...base, events: [E1, A1, T1, M1] }, t, {})) === JSON.stringify(planStore({ ...base, events: [E1] }, t, {})));
{ const it = planStore({ ...base, events: [E1, A1, T1, M1] }, J(2026, 12, 7, 13, 45), {}); const ad = it.filter(x => x.adminOnly);
  const b = ad.find(x => x.key === 's1|adm|b|a1|2026-12-07'), t = ad.find(x => x.key === 's1|adm|b|t1|2026-12-07');
  r.plan_adm_before = !!b && b.title === '管理者の予定30分前' && /^14:15 /.test(b.body) && !/賞与|様/.test(b.body) && b.tag === 'tsumugi-b-a1-2026-12-07' && b.ttl === 1800 && b.at === J(2026, 12, 7, 14, 15) && !!b.full && b.full.title === '管理者の予定30分前' && /^14:15 .*賞与の面談/.test(b.full.body) && b.needNames === true && b.kind === 'before';
  r.plan_adm_task = !!t && t.title === '管理者のタスク30分前' && t.body === '14:15 タスク' && !!t.full && t.full.title === '管理者のタスク30分前' && t.full.body === '14:15 タスク：給与の締め';
  r.plan_adm_content = ad.length === 3 && ad.some(x => x.kind === 'taskMorning') && !/申し送り/.test(JSON.stringify(ad)) && !/賞与|給与/.test(JSON.stringify(ad.map(x => [x.title, x.body])));
  { const wn = planStore({ ...base, events: [A1], names: { 5: '見本 五郎' } }, J(2026, 12, 7, 13, 45), {}).find(x => x.key === 's1|adm|b|a1|2026-12-07'); r.plan_adm_name = !!wn && /賞与の面談（見本 五郎様）$/.test(wn.full.body) && !/見本/.test(wn.body); }
  { const nd = planStore({ ...base, events: [A1, T1], cfg: { detail: false } }, J(2026, 12, 7, 13, 45), {}).filter(x => x.adminOnly); r.plan_adm_detail_off = nd.length === 3 && nd.every(x => !x.full) && !/賞与|給与/.test(JSON.stringify(nd)); } // 30分前 2 つ + 朝のタスクのまとめ(9 時を過ぎていてまだ送っていない)
  r.plan_normal_has_no_admin = !/賞与|給与/.test(strip(it)) && it.filter(x => !x.adminOnly && !x.skip).length === 1; }
{ const it = planStore({ ...base, events: [E1, A1, T1] }, J(2026, 12, 7, 14, 15), {}).filter(x => x.adminOnly);
  r.plan_adm_start = it.some(x => x.title === '管理者の予定の時刻' && x.tag === 'tsumugi-s-a1-2026-12-07' && x.ttl === 900) && it.some(x => x.title === '管理者のタスクの時刻'); }
{ const it = planStore({ ...base, events: [E1, A1, T1] }, J(2026, 12, 6, 17, 0), {}); const n = it.find(x => x.kind === 'dayBefore' && !x.adminOnly), a = it.find(x => x.kind === 'dayBefore' && x.adminOnly);
  r.plan_adm_daybefore = !!n && !!a && /^あすの予定 1件/.test(n.title) && n.tag === 'tsumugi-d-2026-12-07' && /^管理者のあすの予定 1件/.test(a.title) && a.tag === 'tsumugi-da-2026-12-07' && /^14:15 /.test(a.body) && !/賞与/.test(a.body) && /^管理者のあすの予定 1件/.test(a.full.title) && /^14:15 .*賞与の面談/.test(a.full.body) && a.key === 's1|adm|d|2026-12-07' && !/賞与/.test(JSON.stringify(n)); }
{ const it = planStore({ ...base, events: [E1, A1, T1] }, J(2026, 12, 7, 9, 0), {}); const a = it.find(x => x.kind === 'taskMorning');
  r.plan_adm_taskmorning = !!a && a.adminOnly === true && a.title === '管理者の今日のタスク 1件' && a.tag === 'tsumugi-tma-2026-12-07' && !/給与/.test(a.title + a.body) && a.full.title === '管理者の今日のタスク 1件' && a.full.body === '給与の締め' && !it.some(x => x.kind === 'taskMorning' && !x.adminOnly); }
{ const it = planStore({ ...base, events: [E1, A1, T1], cfg: { offColors: ['#EF4444'] } }, J(2026, 12, 7, 13, 45), {}).filter(x => x.adminOnly);
  r.plan_adm_offcolor = !it.some(x => /予定/.test(x.title)) && it.some(x => x.title === '管理者のタスク30分前'); }
r.plan_adm_off = planStore({ ...base, events: [A1], cfg: { on: false } }, J(2026, 12, 7, 13, 45), {}).length === 0;
r.plan_adm_night = planStore({ ...base, events: [{ ...A1, start: '06:30' }] }, J(2026, 12, 7, 6, 10), {}).length === 0;
r.plan_adm_sent_once = planStore({ ...base, events: [A1] }, J(2026, 12, 7, 13, 45), { 's1|adm|b|a1|2026-12-07': 1 }).filter(x => x.adminOnly).length === 0;
r.plan_adm_done_task = planStore({ ...base, events: [{ ...T1, done: { '2026-12-07': { by: 'x', at: 1 } } }] }, J(2026, 12, 7, 13, 45), {}).filter(x => x.adminOnly && !x.skip).length === 0;
r.plan_adm_before_off = planStore({ ...base, events: [A1], cfg: { before: false } }, J(2026, 12, 7, 13, 45), {}).filter(x => x.adminOnly).length === 0;

// ---------- ② 今も管理者か ----------
const D = (o) => ({ storeMembers: [], staff: [], adminDelegate: null, ...o });
r.adm_member_label = isStoreAdminNow('m1', D({ storeMembers: [{ id: 'm1', name: '検査 管理', roleLabel: '管理者' }] }), '2026-12-07') === true;
r.adm_member_flag = isStoreAdminNow('m1', D({ storeMembers: [{ id: 'm1', name: '検査 管理', roleLabel: '介護職員', isAdmin: true }] }), '2026-12-07') === true;
r.adm_member_not = isStoreAdminNow('m2', D({ storeMembers: [{ id: 'm1', name: '検査 管理', roleLabel: '管理者' }, { id: 'm2', name: '検査 職員A', roleLabel: '介護職員' }] }), '2026-12-07') === false;
r.adm_number_id = isStoreAdminNow(12, D({ storeMembers: [{ id: 12, name: '検査 管理', roleLabel: '管理者' }] }), '2026-12-07') === true;
r.adm_staff = isStoreAdminNow('ds1', D({ staff: [{ id: 'ds1', name: '検査 管理', role: '管理者' }] }), '2026-12-07') === true;
r.adm_staff_left = isStoreAdminNow('ds1', D({ staff: [{ id: 'ds1', name: '検査 管理', role: '管理者', _to: '2026-12-01' }] }), '2026-12-07') === false;
{ const st = [{ id: 'ds1', name: '検査 管理', role: '介護職員', _roles: [{ role: '管理者', until: '2026-12-01' }] }];
  r.adm_staff_history = isStoreAdminNow('ds1', D({ staff: st }), '2026-11-30') === true && isStoreAdminNow('ds1', D({ staff: st }), '2026-12-07') === false;
  // スタッフ切替の札は「管理者」のままでも、担当職員の今日の役職が変わっていれば 管理者ではない
  r.adm_member_stale_label = isStoreAdminNow('m1', D({ storeMembers: [{ id: 'm1', name: '検査　管理', roleLabel: '管理者' }], staff: [{ ...st[0], name: '検査 管理' }] }), '2026-12-07') === false; }
{ const d = D({ storeMembers: [{ id: 'm2', name: '検査 職員A', roleLabel: '介護職員' }], adminDelegate: { memberId: 'm2', from: '2026-12-01', until: '2026-12-10' } });
  r.adm_delegate = isStoreAdminNow('m2', d, '2026-12-07') === true && isStoreAdminNow('m2', d, '2026-12-11') === false && isStoreAdminNow('m2', d, '2026-11-30') === false; }
r.adm_junk = isStoreAdminNow('hq_viewer', D({ storeMembers: [{ id: 'hq_viewer', name: '管理局', roleLabel: '管理者' }] }), '2026-12-07') === false && isStoreAdminNow('', D({}), '2026-12-07') === false && isStoreAdminNow('m1', null, '2026-12-07') === false && isStoreAdminNow('zz', D({ storeMembers: [{ id: 'm1', roleLabel: '管理者', name: 'x' }] }), '2026-12-07') === false;

// ---------- 偽の Supabase ----------
const secrets = {}; let stateFail = false;
const state = { s1: { scheduleEvents: [E1, A1], systemSettings: { pushNotify: { beforeMin: 30, detail: false } }, storeMembers: [{ id: 'm1', name: '検査 管理', roleLabel: '管理者' }, { id: 'm2', name: '検査 職員A', roleLabel: '介護職員' }], diarySettings: { staff: [] } } };
const sbSrv = http.createServer((q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
  const u = new URL(q.url, 'http://x'); const body = ch.length ? JSON.parse(Buffer.concat(ch).toString()) : null; const sp = u.searchParams; const kq = sp.get('key') || ''; const key = kq.replace(/^eq\./, '');
  const send = (code, j) => { s.writeHead(code, { 'Content-Type': 'application/json' }); s.end(j === undefined ? '' : JSON.stringify(j)); };
  if (u.pathname === '/rest/v1/app_secrets') {
    if (q.method === 'GET') { if (kq.startsWith('like.')) { const pre = kq.slice(5).replace(/\*$/, ''); return send(200, Object.keys(secrets).filter(k => k.startsWith(pre)).map(k => ({ key: k, value: secrets[k] }))); } return send(200, secrets[key] != null ? [{ value: secrets[key], updated_at: 'u' }] : []); }
    if (q.method === 'PATCH') { if (secrets[key] == null) return send(200, []); secrets[key] = body.value; return send(200, [{ key }]); }
    if (q.method === 'POST') { const pref = String(q.headers.prefer || ''); if (secrets[body.key] != null && /ignore-duplicates/.test(pref)) return send(201); secrets[body.key] = body.value; return send(201); }
    if (q.method === 'DELETE') { delete secrets[key]; return send(204); }
  }
  if (u.pathname === '/rest/v1/app_state' && q.method === 'GET') { const d = state[key]; const sel = sp.get('select') || '';
    if (/sm:data/.test(sel)) { if (stateFail) return send(500, { message: 'x' }); return send(200, d ? [{ sm: d.storeMembers, st: d.diarySettings.staff, ad: d.systemSettings.adminDelegate || null }] : []); }
    return send(200, d ? [{ ev: d.scheduleEvents, pn: d.systemSettings.pushNotify || null, cl: null, cd: [0], hol: [], pt: [] }] : []); }
  send(404, { message: 'nf ' + u.pathname });
}); });
await new Promise(ok => sbSrv.listen(0, ok));
process.env.SUPABASE_URL = `http://127.0.0.1:${sbSrv.address().port}`; process.env.SUPABASE_SERVICE_ROLE_KEY = 'kensa-service-key';

// ---------- ③ 送る側 ----------
const CERT = process.env.PUSH_TEST_CERT_DIR; const got = [];
const pushSrv = https.createServer({ key: fs.readFileSync(CERT + '/key.pem'), cert: fs.readFileSync(CERT + '/cert.pem') }, (q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => { got.push({ url: q.url, ttl: q.headers.ttl, body: Buffer.concat(ch) }); s.writeHead(201); s.end(); }); });
await new Promise(ok => pushSrv.listen(0, ok)); const pp = pushSrv.address().port;
const { runCron, default: handler } = await import('../api/push.js');
const subId = (endpoint, storeId) => crypto.createHash('sha256').update(String(endpoint) + '|' + String(storeId)).digest('hex').slice(0, 32);
const keysOf = {}; const epOf = (n) => `https://127.0.0.1:${pp}/push/${n}`;
const mkSub = (n, extra) => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16); keysOf[n] = { e, auth, keys: { p256dh: b64u(e.getPublicKey()), auth: b64u(auth) } };
  secrets[`push_sub_${subId(epOf(n), 's1')}`] = JSON.stringify({ endpoint: epOf(n), keys: keysOf[n].keys, storeId: 's1', origin: 'https://tsumugi.ones-style.co.jp', seen: new Date(J(2026, 12, 7, 9, 0)).toISOString(), ...(extra || {}) }); };
mkSub('d1'); mkSub('d2', { admin: { member: 'm1', at: 'x' } }); mkSub('d3', { admin: { member: 'm2', at: 'x' } }); mkSub('d4', { admin: { member: 'gone', at: 'x' } });
const dec = (g) => { const n = g.url.split('/').pop(); try { return JSON.parse(ece.decrypt(g.body, { version: 'aes128gcm', privateKey: keysOf[n].e, authSecret: b64u(keysOf[n].auth) }).toString('utf8')); } catch (e) { return { err: e.message }; } };
const titlesOf = (n) => got.filter(g => g.url === `/push/${n}`).map(g => dec(g).title).sort();
{ const c = await runCron(J(2026, 12, 7, 13, 45, 2));
  r.cron_counts = c.sent === 5 && got.length === 5;
  r.cron_admin_only_to_admin_device = JSON.stringify(titlesOf('d2')) === JSON.stringify(['予定30分前', '管理者の予定30分前'].sort());
  r.cron_others_normal_only = ['d1', 'd3', 'd4'].every(n => JSON.stringify(titlesOf(n)) === JSON.stringify(['予定30分前']));
  const pl = got.filter(g => g.url === '/push/d2').map(dec).find(x => /管理者/.test(x.title)); r.cron_admin_payload = !!pl && /^14:15 /.test(pl.body) && pl.tag === 'tsumugi-b-a1-2026-12-07' && pl.at === J(2026, 12, 7, 14, 15) && !/賞与/.test(JSON.stringify(pl));
  const lg = JSON.parse(secrets.push_log || '{}').list || []; const la = lg.find(x => x.adm === 1), ln = lg.find(x => !x.adm);
  r.cron_log = lg.length === 2 && !!la && la.ok === 1 && la.k === 's1|adm|b|a1|2026-12-07' && !!ln && ln.ok === 4; }
// 管理者を外れた → 開始の通知は みんなの分だけ
state.s1.storeMembers[0].roleLabel = '介護職員'; got.length = 0;
{ const c = await runCron(J(2026, 12, 7, 14, 15, 2)); r.cron_demoted_stops = c.sent === 4 && ['d1', 'd2', 'd3', 'd4'].every(n => JSON.stringify(titlesOf(n)) === JSON.stringify(['予定の時刻'])); }
// 名簿が読めないときは、管理者の通知は どこにも送らない(みんなの分は送る)
state.s1.storeMembers[0].roleLabel = '管理者'; state.s1.scheduleEvents = [{ ...E1, id: 'e2', start: '15:00' }, { ...A1, id: 'a2', start: '15:00' }]; stateFail = true; got.length = 0;
{ const c = await runCron(J(2026, 12, 7, 14, 30, 2)); r.cron_read_fail_safe = c.sent === 4 && !got.map(dec).some(x => /管理者/.test(x.title)); }
stateFail = false;

// 端末からの操作(入れる・外す・状態・テスト)
const tokenOf = (o) => { const p = b64u(JSON.stringify({ sid: 'st1', role: 'manager', store_id: 's1', exp: Date.now() + 3600e3, ...o })); return p + '.' + crypto.createHmac('sha256', 'tsumugi-staff-token|kensa-service-key').update(p).digest('hex'); };
const call = (body) => new Promise(ok => { const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(j) { ok({ code: this.code, j }); }, end() { ok({ code: this.code, j: null }); } }; handler({ method: 'POST', body, query: {}, headers: {} }, res); });
const tk = tokenOf({}); const subRow = (n) => JSON.parse(secrets[`push_sub_${subId(epOf(n), 's1')}`] || 'null');
{ const a = await call({ action: 'status', token: tk, endpoint: epOf('d1') }); r.api_status_plain = a.code === 200 && a.j.registered === true && a.j.admin === false && a.j.adminSet === false && a.j.count === 4; }
{ const a = await call({ action: 'status', token: tk, endpoint: epOf('d2') }), b = await call({ action: 'status', token: tk, endpoint: epOf('d3') }); r.api_status_admin = a.j.admin === true && a.j.adminSet === true && b.j.admin === false && b.j.adminSet === true; }
{ const a = await call({ action: 'admin', token: tk, endpoint: epOf('d1'), on: true, member_id: 'm2' }); r.api_admin_refuse_non_admin = a.code === 403 && !subRow('d1').admin; }
{ const a = await call({ action: 'admin', token: tk, endpoint: epOf('d1'), on: true }); r.api_admin_refuse_no_member = a.code === 403 && !subRow('d1').admin; }
{ const a = await call({ action: 'admin', token: tk, endpoint: epOf('nope'), on: true, member_id: 'm1' }); r.api_admin_unregistered = a.code === 404; }
{ const a = await call({ action: 'admin', token: '', endpoint: epOf('d1'), on: true, member_id: 'm1' }); r.api_admin_needs_login = a.code === 401; }
{ const a = await call({ action: 'admin', token: tokenOf({ store_id: 's2' }), endpoint: epOf('d1'), on: true, member_id: 'm1' }); r.api_admin_other_store = a.code === 404 && !subRow('d1').admin; }
{ const a = await call({ action: 'admin', token: tk, endpoint: epOf('d1'), on: true, member_id: 'm1' }); const row = subRow('d1'); r.api_admin_on = a.code === 200 && a.j.admin === true && !!row.admin && row.admin.member === 'm1' && row.endpoint === epOf('d1') && row.keys.auth === keysOf.d1.keys.auth; }
{ const a = await call({ action: 'subscribe', token: tk, sub: { endpoint: epOf('d1'), keys: keysOf.d1.keys }, device: '検査の端末', origin: 'https://tsumugi.ones-style.co.jp' }); const row = subRow('d1'); r.api_resubscribe_keeps_admin = a.code === 200 && !!row.admin && row.admin.member === 'm1' && row.device === '検査の端末'; }
got.length = 0;
{ const a = await call({ action: 'test', token: tk, endpoint: epOf('d1'), admin: true }); const pl = got.map(dec)[0] || {}; r.api_test_admin = a.code === 200 && got.length === 1 && pl.title === '管理者の予定30分前' && /^tsumugi-test-/.test(pl.tag); }
got.length = 0;
{ const a = await call({ action: 'test', token: tk, endpoint: epOf('d3'), admin: true }); r.api_test_admin_refused = a.code === 403 && got.length === 0; }
{ const a = await call({ action: 'test', token: tk, endpoint: epOf('d1') }); const pl = got.map(dec)[0] || {}; r.api_test_plain_same = a.code === 200 && pl.title === 'つむぎ 通知のテスト'; }
{ const a = await call({ action: 'admin', token: tk, endpoint: epOf('d1'), on: false }); const s2 = await call({ action: 'status', token: tk, endpoint: epOf('d1') }); r.api_admin_off = a.code === 200 && a.j.admin === false && !subRow('d1').admin && s2.j.admin === false && s2.j.adminSet === false; }
// ★ trial713: 店舗の設定が「中身を出す」のとき、管理者あての通知にも題名が入る。長く開いていない端末は伏せた文(みんなの通知と同じ決まり)
state.s1.systemSettings.pushNotify = { beforeMin: 30 }; state.s1.scheduleEvents = [{ ...A1, id: 'a5', start: '16:30', patientId: null }];
{ const k = `push_sub_${subId(epOf('d4'), 's1')}`; const row = JSON.parse(secrets[k]); row.admin = { member: 'm1', at: 'x' }; row.seen = new Date(J(2026, 11, 20, 9, 0)).toISOString(); secrets[k] = JSON.stringify(row); }
got.length = 0;
{ const c = await runCron(J(2026, 12, 7, 16, 0, 2)); const p2 = got.filter(g => g.url === '/push/d2').map(dec)[0] || {}, p4 = got.filter(g => g.url === '/push/d4').map(dec)[0] || {};
  r.cron_admin_detail = c.sent === 2 && got.length === 2 && p2.title === '管理者の予定30分前' && /^16:30 .*賞与の面談/.test(p2.body) && p4.title === '管理者の予定30分前' && /^16:30 /.test(p4.body) && !/賞与/.test(p4.body); }
pushSrv.close(); sbSrv.close();
const bad = Object.keys(r).filter(k => r[k] !== true);
console.log(JSON.stringify(r, null, 1)); console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
process.exit(bad.length ? 1 : 0);
