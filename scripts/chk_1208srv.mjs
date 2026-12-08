// 2026-12-08: ① 通知=届いた時刻で「◯分前」を数え直す(public/sw-push.js)・開始の時刻 at を持たせる・並べて送る・送った控え push_log
//             ② 同意の控えをサーバーに(api/portal.js update_account・api/family-invite.js signup)。列がまだ無い DB でも止まらない
//   偽の Supabase と偽の送り先で通す(本物へはつながない・メールは送らない)。
//   実行: PUSH_TEST_CERT_DIR=<自己署名の鍵の場所> NODE_TLS_REJECT_UNAUTHORIZED=0 node scripts/chk_1208srv.mjs
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import crypto from 'node:crypto'; import vm from 'node:vm';
import ece from 'http_ece';
const r = {};
const J = (y, m, d, hh, mm, ss = 0) => Date.UTC(y, m - 1, d, hh - 9, mm, ss); // 日本時間 → ms
const b64u = (x) => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// ---------- ① 通知を受ける側(sw-push.js)を、偽の端末で動かす ----------
let NOW = 0; class FDate extends Date { static now() { return NOW; } }
const shown = []; let live = []; const cacheMap = new Map(); const posted = []; const L = {};
class FResp { constructor(b) { this.b = String(b); } async json() { return JSON.parse(this.b); } async text() { return this.b; } clone() { return this; } }
const ctx = vm.createContext({ Date: FDate, URL, console, Response: FResp, fetch: async () => { throw new Error('no net'); },
  caches: { open: async () => ({ match: async (k) => cacheMap.get(k) || undefined, put: async (k, v) => { cacheMap.set(k, v); }, delete: async (k) => cacheMap.delete(k), keys: async () => [] }), keys: async () => [], delete: async () => true },
  self: { location: { origin: 'https://x.test' }, addEventListener: (n, f) => { L[n] = f; }, skipWaiting() {},
    clients: { claim: async () => {}, matchAll: async () => [{ postMessage: (m) => posted.push(m) }] },
    registration: { getNotifications: async (o) => live.filter(n => !o || !o.tag || n.tag === o.tag), showNotification: async (title, o) => { const n = { title, ...o, close() { live = live.filter(x => x !== n); } }; live = live.filter(x => !(o.tag && x.tag === o.tag)); live.push(n); shown.push(n); } } } });
vm.runInContext(fs.readFileSync(new URL('../public/sw-push.js', import.meta.url), 'utf8'), ctx);
const fit = (d, now) => vm.runInContext('tsuPushFit', ctx)(d, now);
const AT = J(2026, 12, 7, 14, 15), TS = J(2026, 12, 7, 13, 45, 3);
const B = { title: '予定30分前', body: '14:15 担当者会議', tag: 'tsumugi-b-e1-2026-12-07', at: AT, ts: TS };
{ const f = fit(B, TS + 5000); r.fit_onTime = f.title === '予定30分前' && f.tag === B.tag && f.lag === 5 && f.late === false; }
{ const f = fit(B, TS + 80000); r.fit_small_lag_kept = f.title === '予定30分前'; }
{ const f = fit(B, J(2026, 12, 7, 13, 57, 0)); r.fit_late12 = f.title === '予定18分前' && f.tag === B.tag && f.late === false && f.lag === 717; }
{ const f = fit(B, AT + 20000); r.fit_past_start = f.title === '予定の時刻' && f.tag === 'tsumugi-s-e1-2026-12-07' && f.late === true; }
{ const f = fit({ ...B, title: 'タスク15分前', ts: AT - 15 * 60000 }, AT + 1000); r.fit_task = f.title === 'タスクの時刻' && f.late === true; }
{ const f = fit({ title: '予定30分前', tag: B.tag }, AT + 99999); r.fit_old_server = f.title === '予定30分前' && f.lag === null && f.tag === B.tag; }
{ const f = fit({ title: '予定の時刻', tag: 'tsumugi-s-e1-2026-12-07', at: AT, ts: AT + 2000 }, AT + 400000); r.fit_start_unchanged = f.title === '予定の時刻' && f.late === false && f.lag === 398; }
const push = async (d) => { let p; L.push({ data: { json: () => d, text: () => '' }, waitUntil: (x) => { p = x; } }); await p; };
// 12 分遅れて届いた「30分前」→ 見出しは「18分前」・遅れを端末に控える
NOW = J(2026, 12, 7, 13, 57, 0); await push(B);
r.sw_late_title = shown.length === 1 && shown[0].title === '予定18分前' && shown[0].tag === B.tag && shown[0].renotify === true;
{ const lg = JSON.parse(cacheMap.get('/__tsu_push_log').b); r.sw_log = lg.length === 1 && lg[0].lag === 717 && lg[0].tag === B.tag && lg[0].late === 0; }
r.sw_post_lag = posted.some(m => m.type === 'tsu-push' && m.lag === 717);
// 開始の通知 → 「◯分前」を片付けて 1 つだけ
NOW = AT + 4000; await push({ title: '予定の時刻', body: '14:15 担当者会議', tag: 'tsumugi-s-e1-2026-12-07', at: AT, ts: AT + 2000 });
r.sw_start_closes_before = live.length === 1 && live[0].title === '予定の時刻' && shown[shown.length - 1].renotify === true;
// 開始を過ぎて届いた「30分前」→「予定の時刻」として出る。あとから来た本物の開始の通知は同じ印で置き換え・鳴らし直さない
live = []; shown.length = 0; NOW = AT + 30000; await push({ ...B, tag: 'tsumugi-b-e2-2026-12-07' });
r.sw_past_as_start = live.length === 1 && shown[0].title === '予定の時刻' && shown[0].tag === 'tsumugi-s-e2-2026-12-07' && shown[0].renotify === true;
NOW = AT + 40000; await push({ title: '予定の時刻', body: 'x', tag: 'tsumugi-s-e2-2026-12-07', at: AT, ts: AT + 39000 });
r.sw_no_double_ring = live.length === 1 && shown.length === 2 && shown[1].renotify === false;
// 古い形(at・ts なし)の通知・テスト通知はそのまま出る(控えには入れない)
{ const n0 = JSON.parse(cacheMap.get('/__tsu_push_log').b).length; live = []; shown.length = 0; await push({ title: 'つむぎ 通知のテスト', body: 'x', tag: 'tsumugi-test-1' });
  r.sw_plain = shown.length === 1 && shown[0].title === 'つむぎ 通知のテスト' && JSON.parse(cacheMap.get('/__tsu_push_log').b).length === n0; }

// ---------- 偽の Supabase ----------
const secrets = {}; const accounts = []; const invites = []; let colMissing = false; const patches = []; let insN = 0;
const state = { s1: { scheduleEvents: [{ id: 'e1', date: '2026-12-07', start: '14:15', title: '担当者会議', color: '#3b82f6' }], systemSettings: { pushNotify: { beforeMin: 30 } } } };
const sbSrv = http.createServer((q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
  const u = new URL(q.url, 'http://x'); const body = ch.length ? JSON.parse(Buffer.concat(ch).toString()) : null; const sp = u.searchParams; const kq = sp.get('key') || ''; const key = kq.replace(/^eq\./, '');
  const send = (code, j) => { s.writeHead(code, { 'Content-Type': 'application/json' }); s.end(j === undefined ? '' : JSON.stringify(j)); };
  const noCol = () => send(400, { code: 'PGRST204', message: "Could not find the 'consents' column of 'family_accounts' in the schema cache" });
  if (u.pathname === '/rest/v1/app_secrets') {
    if (q.method === 'GET') { if (kq.startsWith('like.')) { const pre = kq.slice(5).replace(/\*$/, ''); return send(200, Object.keys(secrets).filter(k => k.startsWith(pre)).map(k => ({ key: k, value: secrets[k] }))); } return send(200, secrets[key] != null ? [{ value: secrets[key], updated_at: 'u' }] : []); }
    if (q.method === 'PATCH') { if (secrets[key] == null) return send(200, []); secrets[key] = body.value; return send(200, [{ key }]); }
    if (q.method === 'POST') { const pref = String(q.headers.prefer || ''); if (secrets[body.key] != null && /ignore-duplicates/.test(pref)) return send(201); secrets[body.key] = body.value; return send(201); }
    if (q.method === 'DELETE') { delete secrets[key]; return send(204); }
  }
  if (u.pathname === '/rest/v1/app_state' && q.method === 'GET') { const d = state[key]; return send(200, d ? [{ ev: d.scheduleEvents, pn: d.systemSettings.pushNotify || null, cl: null, data: d }] : []); }
  if (u.pathname === '/rest/v1/family_invites') {
    if (q.method === 'GET') { const code = String(sp.get('code') || '').replace(/^eq\./, ''); return send(200, invites.filter(i => i.code === code)); }
    if (q.method === 'PATCH') { const id = String(sp.get('id') || '').replace(/^eq\./, ''); const hit = invites.filter(i => i.id === id && (sp.get('used_by') !== 'is.null' || !i.used_by)); hit.forEach(i => Object.assign(i, body)); return send(200, hit.map(i => ({ id: i.id }))); }
  }
  if (u.pathname === '/rest/v1/family_accounts') {
    const eq = (n) => { const v = sp.get(n); return v && v.startsWith('eq.') ? v.slice(3) : null; };
    if (q.method === 'GET') { let rows = accounts.filter(a => !a.deleted_at || sp.get('deleted_at') !== 'is.null'); ['id', 'username', 'password_hash', 'email'].forEach(n => { const v = eq(n); if (v != null) rows = rows.filter(a => String(a[n]) === v); }); return send(200, rows); }
    if (q.method === 'POST') { insN++; if (body && 'consents' in body && colMissing) return noCol(); if (accounts.some(a => a.username === body.username && !a.deleted_at)) return send(409, { code: '23505', message: 'dup' }); const row = { id: crypto.randomUUID(), deleted_at: null, ...body }; accounts.push(row); return send(201, [row]); }
    if (q.method === 'PATCH') { patches.push({ q: u.search, body }); if (body && 'consents' in body && colMissing) return noCol(); const idq = sp.get('id') || ''; const ids = idq.startsWith('in.(') ? idq.slice(4, -1).split(',') : [idq.replace(/^eq\./, '')]; accounts.filter(a => ids.includes(String(a.id))).forEach(a => Object.assign(a, body)); return send(204); }
    if (q.method === 'DELETE') { const id = eq('id'); const i = accounts.findIndex(a => String(a.id) === id); if (i >= 0) accounts.splice(i, 1); return send(204); }
  }
  send(404, { message: 'nf ' + u.pathname });
}); });
await new Promise(ok => sbSrv.listen(0, ok));
process.env.SUPABASE_URL = `http://127.0.0.1:${sbSrv.address().port}`; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'BREVO_API_KEY'].forEach(k => { delete process.env[k]; }); // メールは送らない

// ---------- ① 通知を送る側 ----------
const { planStore } = await import('../api/_push_plan.js');
{ const it = planStore({ storeId: 's1', events: state.s1.scheduleEvents, colorLabels: [], cfg: null }, J(2026, 12, 7, 13, 45), {});
  const b = it.find(x => x.kind === 'before'); r.plan_at = !!b && b.at === AT && b.ttl === 1800 && b.title === '予定30分前';
  const s2 = planStore({ storeId: 's1', events: state.s1.scheduleEvents, colorLabels: [], cfg: null }, J(2026, 12, 7, 14, 15), {}).find(x => x.kind === 'start'); r.plan_start_at = !!s2 && s2.at === AT; }
const CERT = process.env.PUSH_TEST_CERT_DIR; const got = [];
const pushSrv = https.createServer({ key: fs.readFileSync(CERT + '/key.pem'), cert: fs.readFileSync(CERT + '/cert.pem') }, (q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => { got.push({ url: q.url, ttl: q.headers.ttl, urgency: q.headers.urgency, body: Buffer.concat(ch) }); setTimeout(() => { s.writeHead(201); s.end(); }, 300); }); });
await new Promise(ok => pushSrv.listen(0, ok)); const pp = pushSrv.address().port;
const { runCron } = await import('../api/push.js');
const keysOf = {}; 
for (let i = 1; i <= 12; i++) { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16); keysOf[`d${i}`] = { e, auth };
  secrets[`push_sub_${String(i).padStart(32, '0')}`] = JSON.stringify({ endpoint: `https://127.0.0.1:${pp}/push/d${i}`, keys: { p256dh: b64u(e.getPublicKey()), auth: b64u(auth) }, storeId: 's1', origin: 'https://tsumugi.ones-style.co.jp', seen: new Date(J(2026, 12, 7, 9, 0)).toISOString() }); }
const nowC = J(2026, 12, 7, 13, 45, 2); const t0 = Date.now(); const c1 = await runCron(nowC); const el = Date.now() - t0;
r.cron_all_sent = c1.sent === 12 && got.length === 12;
r.cron_parallel = el < 2000; // 1 台 0.3 秒。順番なら 3.6 秒・8 台ずつなら 0.6 秒ほど
r.cron_ttl_until_start = got.every(g => Number(g.ttl) === 1800) && got.every(g => g.urgency === 'high');
{ const g = got.find(x => x.url === '/push/d3'); let pl = null; try { pl = JSON.parse(ece.decrypt(g.body, { version: 'aes128gcm', privateKey: keysOf.d3.e, authSecret: b64u(keysOf.d3.auth) }).toString('utf8')); } catch (e) { pl = { err: e.message }; }
  r.cron_payload_at_ts = !!pl && pl.at === AT && pl.ts === nowC && pl.title === '予定30分前' && pl.tag === 'tsumugi-b-e1-2026-12-07'; }
{ const lg = JSON.parse(secrets.push_log || '{}'); const x = (lg.list || [])[0]; r.cron_log = (lg.list || []).length === 1 && x.k === 's1|b|e1|2026-12-07' && x.kind === 'before' && x.ok === 12 && x.ng === 0 && x.t === nowC && x.ms >= 0; }
{ got.length = 0; const c2 = await runCron(nowC + 60000); r.cron_no_double = c2.sent === 0 && got.length === 0 && JSON.parse(secrets.push_log).list.length === 1; }
pushSrv.close();

// ---------- ② 同意の控え ----------
const { portalCleanConsents } = await import('../src/lib/portalLogic.js');
r.clean_ok = JSON.stringify(portalCleanConsents({ version: '3', acceptedAt: '2026-12-08T01:02:03.000Z', evil: 'x' })) === JSON.stringify({ version: '3', termsVersion: '3', privacyVersion: '3', acceptedAt: '2026-12-08T01:02:03.000Z' });
r.clean_src = portalCleanConsents({ version: '3', src: 'device' }).src === 'device' && !('src' in portalCleanConsents({ version: '3', src: 'x<y' }));
r.clean_junk = portalCleanConsents(null) === null && portalCleanConsents({}) === null && portalCleanConsents('3') === null && portalCleanConsents([1]) === null;
r.clean_bad_time = /^\d{4}-\d\d-\d\dT/.test(portalCleanConsents({ version: 2, acceptedAt: '<script>' }).acceptedAt) && portalCleanConsents({ version: 2 }).version === '2';
const call = (handler, body, headers = {}) => new Promise(ok => { const res = { code: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(j) { ok({ code: this.code, j }); }, end() { ok({ code: this.code, j: null }); } }; handler({ method: 'POST', body, query: {}, headers: { 'x-forwarded-for': '203.0.113.9', ...headers } }, res); });
const { default: portal } = await import('../api/portal.js'); const { default: invite } = await import('../api/family-invite.js');
const H = (s) => crypto.createHash('sha256').update(s).digest('hex'); const PW = H('kensa-' + crypto.randomUUID());
const ptok = (acc, links) => { const p = b64u(JSON.stringify({ acc, k: 'family', links, exp: Date.now() + 3600e3 })); return p + '.' + crypto.createHmac('sha256', 'tsumugi-portal-token|test-service-key').update(p).digest('hex'); };
const A1 = { id: crypto.randomUUID(), patient_id: '1', store_id: 's1', username: 'kensa_kazoku1', password_hash: PW, kind: 'family', email: '', display_name: '検査 家族', deleted_at: null };
const A2 = { id: crypto.randomUUID(), patient_id: '2', store_id: 's1', username: 'kensa_kazoku2', password_hash: PW, kind: 'family', email: '', deleted_at: null };
const A3 = { id: crypto.randomUUID(), patient_id: '3', store_id: 's1', username: 'kensa_hoka', password_hash: H('x'), kind: 'family', email: '', deleted_at: null };
accounts.push(A1, A2, A3);
const tk = ptok(A1.id, [{ s: 's1', p: '1', a: A1.id }, { s: 's1', p: '2', a: A2.id }]);
const CONS = { version: '5', termsVersion: '5', privacyVersion: '5', acceptedAt: '2026-12-08T02:00:00.000Z' };
// 端末の仮の番号(fam_…)で呼ばれても、本人のアカウント全部に書ける。ほかの人のアカウントには書かない
{ const x = await call(portal, { action: 'update_account', token: tk, account_id: 'fam_1765000000000', patch: { consents: CONS } });
  r.cons_saved_all_linked = x.code === 200 && x.j.ok === true && x.j.consentSaved === true && A1.consents && A1.consents.version === '5' && A2.consents && A2.consents.version === '5' && !A3.consents; }
// ログインで同意の控えが返る(別のブラウザ・別の端末でも聞き直さない)
{ const x = await call(portal, { action: 'login', username: 'kensa_kazoku1', password_hash: PW }); r.login_returns_consents = x.code === 200 && x.j.account && x.j.account.consents && x.j.account.consents.version === '5' && !('password_hash' in x.j.account); }
// ほかの項目と一緒でも両方書ける
{ const x = await call(portal, { action: 'update_account', token: tk, account_id: A1.id, patch: { display_name: '検査 家族2', consents: { ...CONS, version: '6' } } }); r.cons_with_fields = x.code === 200 && A1.display_name === '検査 家族2' && A1.consents.version === '6' && A2.consents.version === '6'; }
// 形の崩れた同意は書かない
{ const n0 = patches.length; const x = await call(portal, { action: 'update_account', token: tk, account_id: A1.id, patch: { consents: { foo: 1 } } }); r.cons_junk_skipped = x.code === 200 && x.j.skipped === true && patches.length === n0; }
// 証が無ければ書けない
{ const x = await call(portal, { action: 'update_account', token: 'x.y', account_id: A1.id, patch: { consents: CONS } }); r.cons_need_token = x.code === 401 || x.code === 403; }
// 列がまだ無い DB: エラーにしない(端末の控えだけで今までどおり)・ほかの項目は書ける
colMissing = true;
{ const x = await call(portal, { action: 'update_account', token: tk, account_id: A1.id, patch: { consents: { ...CONS, version: '7' } } }); r.nocol_ok = x.code === 200 && x.j.ok === true && x.j.consentSaved === false && x.j.skipped === true && A1.consents.version === '6'; }
{ const x = await call(portal, { action: 'update_account', token: tk, account_id: A1.id, patch: { display_name: '検査 家族3', consents: { ...CONS, version: '7' } } }); r.nocol_fields_ok = x.code === 200 && A1.display_name === '検査 家族3'; }
// 登録: 列が無ければ同意なしで書き直して登録できる
const mkInv = (code) => { const i = { id: crypto.randomUUID(), code, patient_id: '9', store_id: 's1', used_by: null, expires_at: null, facility_name: '検査事業所', patient_name: '検査 利用者' }; invites.push(i); return i; };
{ const iv = mkInv('KENSA-AAAA-1111'); const n0 = insN; const x = await call(invite, { action: 'signup', code: iv.code, username: 'kensa_new1', password_hash: PW, email: '', consents: CONS });
  const a = accounts.find(z => z.username === 'kensa_new1'); r.signup_nocol = x.code === 200 && !!a && !('consents' in a) && insN === n0 + 2 && iv.used_by === a.id; r._signup_nocol_code = x.code + ' ' + JSON.stringify(x.j).slice(0, 120); }
colMissing = false;
{ const iv = mkInv('KENSA-BBBB-2222'); const n0 = insN; const x = await call(invite, { action: 'signup', code: iv.code, username: 'kensa_new2', password_hash: PW, email: '', consents: { ...CONS, evil: 1 } });
  const a = accounts.find(z => z.username === 'kensa_new2'); r.signup_with_consents = x.code === 200 && !!a && a.consents && a.consents.version === '5' && !('evil' in a.consents) && insN === n0 + 1; r._signup_code = x.code + ' ' + JSON.stringify(x.j).slice(0, 120); }
{ const iv = mkInv('KENSA-CCCC-3333'); const x = await call(invite, { action: 'signup', code: iv.code, username: 'kensa_new3', password_hash: PW, email: '' }); const a = accounts.find(z => z.username === 'kensa_new3'); r.signup_without_consents = x.code === 200 && !!a && !('consents' in a); }
{ const iv = mkInv('KENSA-DDDD-4444'); const x = await call(invite, { action: 'signup', code: iv.code, username: 'kensa_new2', password_hash: PW, email: '', consents: CONS }); r.signup_dup_409 = x.code === 409 && x.j.reason === 'username_taken' && !iv.used_by; }
sbSrv.close();
const bad = Object.keys(r).filter(k => !k.startsWith('_') && r[k] !== true);
console.log(JSON.stringify(r, null, 1)); console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL PASS (${Object.keys(r).filter(k => !k.startsWith('_')).length})`);
process.exit(bad.length ? 1 : 0);
