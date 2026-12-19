// Vercel Serverless Function: 職員(本部/店舗)アカウントの認証と管理をサーバー側で行う (2026-09-21)
//
// ★ なぜ必要か
//   これまで staff テーブル(ログインID・パスワードのハッシュ)はブラウザが公開キーで直接読み書きしていた。
//   つまりアプリのURLと公開キーを知る人は、全店の職員のハッシュ一覧を取り出せる状態だった。
//   このエンドポイントに移すことで、staff テーブルは RLS を有効化しポリシー無し(=ブラウザからは一切見えない)にできる。
//   サーバーだけが service_role キーで読み書きする(app_secrets と同じ守り方)。
//
// 環境変数: SUPABASE_URL(または VITE_SUPABASE_URL) / SUPABASE_SERVICE_ROLE_KEY
//
// POST /api/staff-auth  { action, ... }
//   sb_status            {}                                                 → { configured, ok, reason }  ログイン不要(証の発行状態の確認)
//   login                { username, password_hash }                          → { staff, token }
//   list                 { token, store_id? }                                 → { staff:[...] }   本部=全店 / 店舗管理者=自店
//   create               { token, store_id, username, password_hash, role, last_name, first_name, email, phone } → { staff }
//   change_password      { token, staff_id, password_hash }                   → { ok }           本人 または 本部
//   delete_store_staff   { token, store_id }                                  → { ok, deleted }  本部のみ(店舗削除時)
//   ★ 2026-10-19 段階4(従業員ごとのログイン・docs/sql/staff_accounts_v2.sql 適用後に使える):
//   invite_create        { token, store_id, member_id, name, role, email? }   → { invite:{code, expires_at} }  店舗管理者 or 本部
//   invite_lookup        { code }                                             → { invite:{store_id, store_name, name, role} }  ログイン不要(400ms 遅延)
//   invite_accept        { code, username, password_hash, pin_hash?, device? }→ { staff, token, sb_token... }  本人アカウント作成＋ログイン
//   pin_set              { token, pin_hash }                                  → { ok }           本人(person)だけ。★ 2026-12-10 trial715: 本人が自分で決める(本人のログインのとき・今の PIN は聞かない)
//   pin_change           { token, member_id, old_pin_hash, pin_hash }         → { ok }           ★ trial715: みんなで使う端末で、今の PIN を入れて自分の PIN を変える
//   pin_verify           { token, member_id, pin_hash, device? }              → { ok, staff }    店舗共通ログイン中に操作者を PIN で切替
//   pin_login            { token, pin_hash, device? }                         → { ok, staff }    PIN だけで本人を特定(店舗内で PIN は重複しないので名前のタップが要らない)
//   pin_unlock           { token, store_id }                                  → { ok }           PIN の停止(15回失敗)を管理者が解除
//   pin_guard_status     { token, store_id }                                  → { hard, minutes } PIN の停止状態
//   members_status       { token, store_id }                                  → { accounts:[{member_id, staff_id, name, is_active, has_pin, last_login, username}], invites:[...] }
//   set_active           { token, staff_id, active }                          → { ok }           退職(false)/復帰(true)。店舗管理者 or 本部
//   logins_list          { token, store_id, limit? }                          → { logins:[...] } 店舗管理者 or 本部
//   login には device(端末名) を添えられる → staff_logins に記録
//   shared_device        { token(本人・管理者), device? }                    → { token, session } 「この端末をみんなで使う」: 店舗共通と同じ働きの証(shared)を発行
//   renew                { token }                                            → { token }        証の延長(30日)。退職・削除なら 401
//   店舗の設定 systemSettings.security.storeLoginDisabled=true なら、店舗共通(kind=store)の login は拒否(従業員ごとのログインへ切替済み)
//   ★ 2026-10-19 本部の2段階認証: super_admin の login は、ID・パスワードが合ったら登録メールへ6桁の確認コードを送り { need_code: true, hint }。
//     login に code を添えて再送すると証を発行。コードは5分有効・3回間違いで無効(2026-10-19 ユーザー指示で厳しく)。本部にメールが無ければ従来どおり
//   ★ 2026-10-19 監視: ログイン失敗が 15分に10回(同じID)続いたら本部(super_admin のメール)へ通知。状態は app_secrets 'guard_login'
//   ★ 2026-10-23 本部のパスキー(Touch ID・Face ID)(ユーザー指示「毎回の確認コードが手間。安全はそのままでマスターキーのように」):
//   passkey_reg_options  { token(本部) }              → { options }   登録の問いかけ(5分)
//   passkey_reg_verify   { token, credential, device } → { ok, passkeys }  指紋・顔で本人を確かめた鍵だけ登録(最大10)
//   passkey_list / passkey_delete { token, id? }       → { passkeys }
//   passkey_login_options { long? }                     → { options }   ログインの問いかけ(2分・1回だけ。long=自動入力用で 20分)
//   passkey_login_verify { credential, device }         → login と同じ { staff, token, sb_token… }  ID・パスワード・確認コードは要らない
//   鍵は app_secrets 'hq_passkeys'(本部の職員ID → 公開鍵の一覧)。秘密の鍵は端末から出ない。使えるのは super_admin だけ。
//   アドレス(サイト)ごとの鍵なので、試験版と安定版はそれぞれ登録する。
//
// token = 署名付きの短い文字列(HMAC-SHA256・30日)。DBに列を増やさずに済み、偽造できない。
//   パスワードのハッシュ方式(SHA-256+固定ソルト)は従来どおりブラウザ側で計算して送る(平文は送らない)。
import crypto from 'crypto';
import { getSecret } from './_secrets.js';
import { sendMailAny, mailConfig } from './_mail.js';
import { verifyRegistration, verifyAuthentication, b64u as wb64u, unb64u as wunb64u } from './_webauthn.js';
import { pinWeakReason } from '../src/lib/pinRule.js'; // ★ trial715: 使えない PIN の決まり(画面と同じもの)

const SUPA_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
// ★ 2026-10-17 データ保護(段階1): Supabase 形式の「証」(JWT)に署名する秘密(Supabase の Project Settings → API → JWT Secret)。
//   未設定なら証は発行せず、アプリは従来どおり公開キーで動く(段階3で RLS をかけるまでは動きは同じ)
const JWT_SECRET = process.env.SUPABASE_JWT_SECRET || '';
const SB_TOKEN_TTL_SEC = 24 * 60 * 60;
// 職員の情報から Supabase の証(HS256 JWT)を作る。claims: role=authenticated(RLS で auth.jwt() が読める)・store_id・staff_role・staff_id
function mintSbToken(staff) {
  if (!JWT_SECRET) return null;
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64u(JSON.stringify({ aud: 'authenticated', role: 'authenticated', iss: 'tsumugi', sub: `staff:${staff.id}`, iat: now, exp: now + SB_TOKEN_TTL_SEC,
    store_id: staff.store_id ? String(staff.store_id) : null, staff_role: String(staff.role || ''), staff_id: String(staff.id) }));
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(header + '.' + payload).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${header}.${payload}.${sig}`;
}
// 発行した証を Supabase が受け付けるか確かめる(秘密の貼り間違いで全端末が読めなくなるのを防ぐ)。受け付けないときは証を渡さない(従来どおり公開キーで動く)
let _mintCheck = { at: 0, ok: null };
async function mintSbTokenChecked(staff) {
  const tok = mintSbToken(staff); if (!tok) return { tok: null, ok: false, reason: 'no_secret' };
  if (_mintCheck.ok === true && Date.now() - _mintCheck.at < 10 * 60 * 1000) return { tok, ok: true };
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/stores?select=id&limit=1`, { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + tok } });
    if (r.status === 401) { _mintCheck = { at: Date.now(), ok: false }; return { tok: null, ok: false, reason: 'bad_secret' }; }
    _mintCheck = { at: Date.now(), ok: true }; return { tok, ok: true };
  } catch { return { tok: null, ok: false, reason: 'check_failed' }; }
}
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const FAIL_DELAY = 400;
const SAFE_COLS = 'id,store_id,username,role,last_name,first_name,display_name,email,phone,is_active,last_login,created_at,deleted_at';

const hdrs = () => ({ apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' });
const b64u = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
const sign = (payload) => crypto.createHmac('sha256', 'tsumugi-staff-token|' + SERVICE_KEY).update(payload).digest('hex');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// ★ 段階4: PIN の総当たり対策(店舗ごと・段階的)。失敗5回→15分停止、さらに5回→60分、さらに5回(計15回)→管理者が解除するまで停止＋店舗/管理者へメール。
//   状態は app_secrets の1行 'guard_pin'(サーバー専用)に JSON で保存(サーバーの実行単位をまたいでも効く)
const PIN_GUARD_KEY = 'guard_pin';
async function pinGuardLoad() { try { const rows = await sb(`app_secrets?select=value&key=eq.${encodeURIComponent(PIN_GUARD_KEY)}&limit=1`); const v = rows && rows[0] && rows[0].value; const j = v ? JSON.parse(v) : {}; return (j && typeof j === 'object') ? j : {}; } catch { return {}; } }
async function pinGuardSave(g) {
  const value = JSON.stringify(g), updated_at = new Date().toISOString();
  try { const r = await sb(`app_secrets?key=eq.${encodeURIComponent(PIN_GUARD_KEY)}&select=key`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at, updated_by: 'staff-auth' }) }); if (Array.isArray(r) && r.length) return; } catch {}
  try { await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: PIN_GUARD_KEY, value, updated_at, updated_by: 'staff-auth' }) }); } catch {}
}
// 返り値: 0=使える / 分=あと何分停止 / -1=管理者の解除待ち
async function pinGuardCheck(sid) { const g = (await pinGuardLoad())[sid]; if (!g) return 0; if (g.hard) return -1; if (g.lockUntil && Date.now() < g.lockUntil) return Math.ceil((g.lockUntil - Date.now()) / 60000); return 0; }
async function pinGuardFail(sid) {
  const all = await pinGuardLoad(); const now = Date.now(); const g = all[sid] || { fails: [], locks: 0 };
  g.fails = (g.fails || []).filter(t => now - t < 15 * 60 * 1000); g.fails.push(now);
  let locked = null;
  if (g.fails.length >= 5) { g.locks = (g.locks || 0) + 1; g.fails = []; if (g.locks >= 3) { g.hard = true; g.hardAt = now; locked = 'hard'; } else { g.lockUntil = now + (g.locks === 1 ? 15 : 60) * 60 * 1000; locked = g.locks; } }
  all[sid] = g; await pinGuardSave(all);
  if (locked === 'hard') { try { await notifyPinHardLock(sid); } catch {} }
  return locked;
}
async function pinGuardOk(sid) { const all = await pinGuardLoad(); if (all[sid] && !all[sid].hard) { delete all[sid]; await pinGuardSave(all); } }
async function pinGuardUnlock(sid) { const all = await pinGuardLoad(); delete all[sid]; await pinGuardSave(all); }
// メール送信(Brevo)。送れなくても処理は止めない
async function sendMail(to, subject, html) {
  // ★ 2026-11-02: 共通部品 _mail.js へ(Google Workspace 優先・Brevo 控え)。Brevo の共有IPが名簿に載って Google に拒否された件の対策
  const list = [...new Set((to || []).filter(e => e && /@/.test(e)))]; if (!list.length) return false;
  _lastMailErr = '';
  const r = await sendMailAny({ to: list, subject, html, senderName: 'つむぎ' });
  if (!r.ok) _lastMailErr = r.error || 'メールを送れませんでした';
  _lastMailVia = r.via || '';
  return r.ok;
}
let _lastMailVia = ''; // ★ 2026-11-02: 直前の sendMail の経路('gmail'|'brevo')
let _lastMailErr = ''; // ★ 2026-10-26: 直前の sendMail の失敗理由
async function hqEmails() { try { const rows = await sb(`staff?select=email&role=eq.super_admin&is_active=eq.true&deleted_at=is.null`); return (rows || []).map(r => r.email).filter(e => e && /@/.test(e)); } catch { return []; } }
// 汎用の控え(app_secrets の1行・JSON)
async function kvLoad(key) { try { const rows = await sb(`app_secrets?select=value&key=eq.${encodeURIComponent(key)}&limit=1`); const v = rows && rows[0] && rows[0].value; const j = v ? JSON.parse(v) : {}; return (j && typeof j === 'object') ? j : {}; } catch { return {}; } }
async function kvSave(key, g) {
  const value = JSON.stringify(g), updated_at = new Date().toISOString();
  try { const r = await sb(`app_secrets?key=eq.${encodeURIComponent(key)}&select=key`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value, updated_at, updated_by: 'staff-auth' }) }); if (Array.isArray(r) && r.length) return; } catch {}
  try { await sb('app_secrets', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, value, updated_at, updated_by: 'staff-auth' }) }); } catch {}
}
// ★ 監視: ログイン失敗の記録(ID ごと・15分に10回で本部へ通知・通知は1時間に1回まで)
async function loginFailNote(username) {
  const g = await kvLoad('guard_login'); const now = Date.now(); const u = g[username] || { fails: [] };
  u.fails = (u.fails || []).filter(t => now - t < 15 * 60 * 1000); u.fails.push(now);
  let notify = false; if (u.fails.length >= 10 && (!u.notifiedAt || now - u.notifiedAt > 60 * 60 * 1000)) { u.notifiedAt = now; notify = true; }
  g[username] = u; Object.keys(g).forEach(k => { if (g[k] && (!g[k].fails || !g[k].fails.length) && (!g[k].notifiedAt || now - g[k].notifiedAt > 24 * 3600 * 1000)) delete g[k]; });
  await kvSave('guard_login', g);
  if (notify) { try { await sendMail(await hqEmails(), `【つむぎ】ログインの失敗が続いています（ID: ${String(username).slice(0, 40)}）`, `<p>ログインID「${String(username).slice(0, 40)}」で、パスワードの間違いが 15 分に 10 回以上続いています。</p><p>総当たり攻撃の可能性があります。心当たりが無い場合は、そのIDのパスワード変更をご検討ください。</p><p>— つむぎ(自動送信)</p>`); } catch {} }
}
// ★ 2026-10-26(ユーザー決定「ログインしてから30分以内の再ログインは確認コードなし」): 確認コードかパスキーで入れた端末に「信頼の印」(乱数)を渡し、30分以内はID・パスワードだけで通す
const HQ_TRUST_MS = 30 * 60 * 1000;
const hqTrustHash = (t) => crypto.createHash('sha256').update(String(t) + '|trust|' + SERVICE_KEY).digest('hex');
async function hqTrustIssue(staff, device) {
  const t = wb64u(crypto.randomBytes(24)); const g = await kvLoad('guard_hq_trust'); const now = Date.now();
  const list = (Array.isArray(g[staff.id]) ? g[staff.id] : []).filter(x => x && x.exp > now).slice(-9);
  list.push({ h: hqTrustHash(t), exp: now + HQ_TRUST_MS, device: String(device || '').slice(0, 40), at: new Date(now).toISOString() });
  g[staff.id] = list; await kvSave('guard_hq_trust', g); return { token: t, exp: now + HQ_TRUST_MS };
}
async function hqTrustCheck(staff, t) {
  if (!t || typeof t !== 'string' || t.length > 64) return false;
  const g = await kvLoad('guard_hq_trust'); const list = Array.isArray(g[staff.id]) ? g[staff.id] : []; const h = hqTrustHash(t); const now = Date.now();
  return list.some(x => x && x.h === h && x.exp > now);
}
// ★ 本部の2段階認証: 6桁コードをメールへ(5分・3回まで)
async function hqCodeIssue(staff) {
  if (!staff.email || !/@/.test(staff.email)) return { skipped: true };
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const g = await kvLoad('guard_hq2fa'); g[staff.id] = { hash: crypto.createHash('sha256').update(code + '|' + SERVICE_KEY).digest('hex'), exp: Date.now() + 5 * 60 * 1000, tries: 0 }; await kvSave('guard_hq2fa', g);
  _lastMailErr = ''; const ok = await sendMail([staff.email], '【つむぎ】管理局ログインの確認コード', `<p>つむぎ管理局のログインの確認コードです。</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>5分間有効です（間違いは3回まで）。心当たりが無い場合は、このメールを無視し、パスワードの変更をご検討ください。</p><p>— つむぎ(自動送信)</p>`);
  return { ok, hint: staff.email.replace(/^(.{2}).*(@.*)$/, '$1***$2'), err: ok ? '' : (_lastMailErr || 'メール送信の設定がありません（管理局の外部サービス設定）'), at: new Date().toISOString() };
}
async function hqCodeVerify(staff, code) {
  const g = await kvLoad('guard_hq2fa'); const e = g[staff.id]; if (!e) return false;
  if (Date.now() > e.exp || (e.tries || 0) >= 3) { delete g[staff.id]; await kvSave('guard_hq2fa', g); return false; }
  const ok = crypto.createHash('sha256').update(String(code).replace(/[^0-9]/g, '') + '|' + SERVICE_KEY).digest('hex') === e.hash;
  if (ok) delete g[staff.id]; else e.tries = (e.tries || 0) + 1;
  await kvSave('guard_hq2fa', g); return ok;
}
// 停止(管理者解除待ち)になったら店舗のメールと管理者(本人アカウント)のメールへ知らせる。送れなくても処理は止めない
async function notifyPinHardLock(sid) {
  const st = await sb(`stores?select=name,email&id=eq.${encodeURIComponent(sid)}&limit=1`); const store = (st && st[0]) || {};
  const mgrs = await sb(`staff?select=email,display_name&store_id=eq.${encodeURIComponent(sid)}&role=eq.manager&is_active=eq.true&deleted_at=is.null`);
  const to = [...new Set([store.email, ...(mgrs || []).map(m => m.email)].filter(e => e && /@/.test(e)))].map(email => ({ email }));
  if (!to.length) return;
  const name = store.name || '店舗';
  const html = `<p>${name} の「どなたですか」(PIN)で、PIN の間違いが 15 回続いたため、PIN の入力を止めました。</p><p>心当たりが無い場合は、端末が第三者の手に渡っていないかをご確認ください。</p><p>解除は、管理者が つむぎ の「各種設定 → システム → ログインとロックの設定」の「PIN の停止を解除」から行えます。</p><p>— つむぎ(自動送信)</p>`;
  await sendMailAny({ to: to.map(x => x.email), subject: `【つむぎ】${name}: PIN の間違いが続いたため停止しました`, html, senderName: 'つむぎ' }); // ★ 2026-11-02: 共通部品へ
}
// ★ 段階4: 店舗のログイン設定(各種設定→システム・systemSettings.security)。読めなければ既定
// ★ 2026-11-01: 証 t が「店舗共通ログイン」で、その店舗が共通ログインを止めていれば true(shared・本部・本人は false)
async function storeLoginNowDisabled(t, row) {
  try { if (!t || t.shared || t.role === 'super_admin' || !t.store_id) return false;
    const r = row || (Array.isArray(await sb(`staff?select=id,kind&id=eq.${encodeURIComponent(t.sid)}&limit=1`)) ? (await sb(`staff?select=id,kind&id=eq.${encodeURIComponent(t.sid)}&limit=1`))[0] : null);
    if (!r || (r.kind || 'store') !== 'store') return false;
    return !!(await storeSecurity(t.store_id)).storeLoginDisabled; } catch { return false; }
}
async function storeSecurity(storeId) {
  try { const rows = await sb(`app_state?select=sec:data->systemSettings->security&key=eq.${encodeURIComponent(storeId)}&limit=1`); const sec = rows && rows[0] && rows[0].sec; return (sec && typeof sec === 'object') ? sec : {}; } catch { return {}; }
}
// ★ 2026-11-01: 招待メールの送信(店舗名を引いて URL を組む)。URL はこの API を呼んだアプリのアドレス(origin)。origin が無い/違うときは host から https で組む
async function sendInviteMail(req, storeId, inv) {
  let storeName = ''; try { const st = await sb(`stores?select=name,short_name&id=eq.${encodeURIComponent(storeId)}&limit=1`); storeName = (st && st[0] && (st[0].name || st[0].short_name)) || ''; } catch {}
  const rp = rpOf(req); const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = (rp && rp.origin) || (host ? `https://${host}` : '');
  const url = `${origin}/?staffinvite=${inv.code}`;
  _lastMailErr = '';
  const ok = await sendMail([inv.email], `【つむぎ】本人登録のご案内（${storeName || 'つむぎ'}）`, inviteMailHtml({ storeName, name: inv.name, url, code: inv.code, expiresAt: inv.expires_at }));
  return { ok: !!ok, err: ok ? '' : (_lastMailErr || 'メールを送れませんでした（送信の設定を確認してください）') };
}
// ★ 2026-10-19 段階4: ログイン記録(staff_logins が無い間は黙って何もしない)
async function logLogin(staff, kind, device) {
  try { await sb('staff_logins', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ store_id: staff.store_id || null, staff_id: staff.id, member_id: staff.member_id || null, name: staff.display_name || `${staff.last_name || ''} ${staff.first_name || ''}`.trim(), kind, device: String(device || '').slice(0, 60) || null }) }); } catch {}
}
// ★ 2026-10-23 パスキー: 画面のアドレス(origin)と、この窓口のアドレス(host)が同じときだけ使う
const PK_KEY = 'hq_passkeys', PK_CHAL = 'guard_passkey_chal', PK_CHAL_REG = 'guard_passkey_chal_reg'; // ★ 2026-11-16 trial580: 登録の問いかけは別の鍵(ログイン画面が同じ値を書き戻して登録中の問いかけを消していた→端末だけに残る古いパスキーの元)
// ★ trial580: パスキーの控えを書き換える前の読み込みは「読めなければ止める」(読めなかったときに {} を保存して全員のパスキーを消さないため)
async function kvLoadStrict(key) { const rows = await sb(`app_secrets?select=value&key=eq.${encodeURIComponent(key)}&limit=1`); if (!Array.isArray(rows)) throw new Error('読めませんでした'); const v = rows[0] && rows[0].value; const j = v ? JSON.parse(v) : {}; return (j && typeof j === 'object') ? j : {}; }
function rpOf(req) {
  let u; try { u = new URL(String(req.headers.origin || '')); } catch { return null; }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().split(':')[0];
  if (!host || u.hostname !== host) return null;
  if (u.protocol !== 'https:' && u.hostname !== 'localhost') return null;
  return { id: host, origin: u.origin };
}
function pkPrune(ch) { const now = Date.now(); Object.keys(ch || {}).forEach(k => { if (!ch[k] || !(ch[k].exp > now)) delete ch[k]; }); return ch || {}; }
// ★ 2026-11-01 従業員のパスキー: パスキーを持てるのは 本部(super_admin) と 本人アカウント(kind=person)。店舗共通(kind=store・role manager)は持てない
async function pkStaffById(id) {
  const rows = await sb(`staff?select=*,stores(id,name,short_name)&id=eq.${encodeURIComponent(id)}&is_active=eq.true&deleted_at=is.null&limit=1`);
  const s = Array.isArray(rows) ? rows[0] : null; return s && (s.role === 'super_admin' || s.kind === 'person') ? s : null;
}
async function hqStaffById(id) {
  const rows = await sb(`staff?select=*,stores(id,name,short_name)&id=eq.${encodeURIComponent(id)}&is_active=eq.true&deleted_at=is.null&limit=1`);
  const s = Array.isArray(rows) ? rows[0] : null; return s && s.role === 'super_admin' ? s : null;
}
function makeToken(staff) {
  const payload = b64u(JSON.stringify({ sid: staff.id, role: staff.role, store_id: staff.store_id || null, exp: Date.now() + TOKEN_TTL_MS }));
  return payload + '.' + sign(payload);
}
function readToken(token) {
  try {
    const [payload, sig] = String(token || '').split('.');
    if (!payload || !sig) return null;
    const expect = sign(payload);
    if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    const t = JSON.parse(unb64u(payload));
    if (!t || !t.sid || !t.exp || Date.now() > Number(t.exp)) return null;
    return t;
  } catch { return null; }
}
// ★ 2026-11-01 段階4(10/23 ユーザー決定): PIN はつむぎが乱数4桁を作る(本人は決めない・変えられない・忘れたら管理者が作り直す)。
//   分かりやすい並び(同じ数字・2桁の繰り返し・連番・19xx/20xx)は避け、同じ店舗の中で重ならない。ハッシュは端末の hashPin と同じ(sha256('tsumugi_v1_pin:'+pin))
const pinHashOf = (pin) => crypto.createHash('sha256').update('tsumugi_v1_pin:' + String(pin)).digest('hex');
// ★ 2026-12-10 trial715(本部「PIN は自分で決められる方がよい。生年月日や 0000・1234 など かぶりそうな数字は無しに。店舗と PIN はしっかり結び付けて、別の店舗で同じ PIN でも混ざらないように」):
//   ・使えない番号の決まりは src/lib/pinRule.js の 1 か所(画面と同じ)。つむぎが作る PIN も同じ決まりで避ける
//   ・端末は PIN をハッシュで送る。4 桁は 1 万通りなので、サーバーは表を作ってハッシュから番号に戻し、決まりを確かめる(番号は保存しない・記録にも出さない)
//   ・PIN は必ず「その店舗の中」で探す(pin_login / pin_verify / pin_change は store_id を条件に入れる)。別の店舗に同じ番号の方がいても関係しない
//   ・同じ店舗の中では重ねられない(PIN だけで本人を決めるため)。ただ「その番号は ほかの方が使っています」と答えると、その番号で その方として入れてしまう。
//     そこで、店舗ごとに決まった約 1 割の番号を わざと使えなくし(pinDecoy)、重なったときと同じ文で断る(断られた番号が だれかの PIN とは限らない)
function pinWeak(t) { return pinWeakReason(t) !== ''; }
let _pinTable = null;
const pinFromHash = (h) => { if (!_pinTable) { _pinTable = new Map(); for (let i = 0; i < 10000; i++) { const pn = String(i).padStart(4, '0'); _pinTable.set(pinHashOf(pn), pn); } } return _pinTable.get(String(h || '')) || null; };
const pinDecoy = (storeId, pin) => crypto.createHmac('sha256', 'tsumugi-pin-decoy|' + SERVICE_KEY).update(String(storeId) + '|' + String(pin)).digest()[0] < 26;
const PIN_NG = 'この番号は使えません。別の番号にしてください';
// 自分で決めた PIN(ハッシュ)を確かめる。使えるなら null・使えないなら { code, error }
async function pinSelfCheck(storeId, selfId, hash) {
  const pin = pinFromHash(hash); if (!pin) return { code: 400, error: 'PIN は数字 4 桁で入れてください' };
  const why = pinWeakReason(pin); if (why) return { code: 400, error: why };
  if (pinDecoy(storeId, pin)) return { code: 409, error: PIN_NG };
  const pd = await sb(`staff?select=id&store_id=eq.${encodeURIComponent(storeId)}&pin_hash=eq.${encodeURIComponent(hash)}&deleted_at=is.null&limit=2`);
  if (Array.isArray(pd) && pd.some(x => String(x.id) !== String(selfId))) return { code: 409, error: PIN_NG };
  return null;
}
// ★ 2026-12-19 trial784(本部「応援の方には、何日まで使える PIN を つむぎが自動で。期間中は同じ番号を出しておきたい。管理者が休みの日も困らないように」):
//   応援の方の PIN。本人のログイン(ID・パスワード)は作らず、PIN だけの行(staff・username は ouen.<乱数>・パスワードは誰も知らない乱数)を作る。
//   番号と期限は app_secrets(サーバーだけが読める)に控え、管理者のログインと本部にだけ返す(期間中は同じ番号を見せられる)。期限を過ぎた番号は通さない
const OUEN_KEY = (sid) => 'ouen_pin_' + String(sid);
const OUEN_MAX_DAYS = 93;
const jstDay = (ms) => new Date((ms == null ? Date.now() : ms) + 9 * 3600 * 1000).toISOString().slice(0, 10);
const isOuenRow = (row) => /^ouen\./.test(String((row && row.username) || ''));
async function ouenOff(staffId) { try { await sb(`staff?id=eq.${encodeURIComponent(staffId)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ is_active: false, pin_hash: null }) }); } catch {} }
// PIN が合ったあとに呼ぶ: 応援用の行なら期限を確かめる。使えるなら null・使えないなら { code, error }
async function ouenGate(sid, st) {
  if (!isOuenRow(st)) return null;
  let kv; try { kv = await kvLoadStrict(OUEN_KEY(sid)); } catch { return { code: 503, error: '応援用の PIN の期限を確かめられませんでした。少し待ってからもう一度お試しください' }; }
  const e = kv[String(st.member_id || '')];
  if (e && String(e.staff_id) === String(st.id) && e.until && e.until >= jstDay()) return null;
  await ouenOff(st.id);
  return { code: 401, error: 'この PIN は期限が切れています。管理者に出し直してもらってください', ouen_expired: true };
}
async function genStorePin(storeId, exceptId) {
  for (let i = 0; i < 60; i++) {
    const pin = String(crypto.randomInt(0, 10000)).padStart(4, '0'); if (pinWeak(pin)) continue; const h = pinHashOf(pin);
    const pd = await sb(`staff?select=id&store_id=eq.${encodeURIComponent(storeId)}&pin_hash=eq.${encodeURIComponent(h)}&deleted_at=is.null&limit=2`);
    if (Array.isArray(pd) && pd.some(x => String(x.id) !== String(exceptId || ''))) continue;
    return { pin, hash: h };
  }
  throw new Error('PIN を作れませんでした。もう一度お試しください');
}
// ★ 2026-11-01: 職員への招待メール(本人登録の URL とコード)。送れなくても招待は作る
function inviteMailHtml({ storeName, name, url, code, expiresAt }) {
  const esc = (v) => String(v || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const exp = expiresAt ? new Date(expiresAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric' }) : '';
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"></head><body style="font-family:-apple-system,'Hiragino Sans','Yu Gothic',sans-serif;color:#1e293b;line-height:1.8;font-size:15px">
<p>${esc(name)} 様</p>
<p>${esc(storeName)} の記録アプリ「つむぎ」に、あなた専用のログインを作る案内です。<br>下のボタン（またはURL）を開き、ログインIDとパスワードを決めてください。所要時間は2分ほどです。</p>
<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:#5e8030;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">本人登録をはじめる</a></p>
<p style="font-size:13px;color:#475569;word-break:break-all">URL: ${esc(url)}<br>招待コード: <b style="font-size:18px;letter-spacing:2px">${esc(code)}</b>（URLが開けないときは、つむぎのログイン画面で入力）<br>有効期限: ${esc(exp)} まで</p>
<p style="background:#f0f7e0;border:1px solid #c5dea0;border-radius:10px;padding:10px 14px;font-size:14px"><b>登録の流れ</b><br>1. ログインIDとパスワードを決めます<br>2. 登録が終わると <b>4桁のPIN</b> が一度だけ表示されます。みんなで使う iPad で「自分に切り替える」ときの番号です。必ず控えてください（忘れたときは店舗の管理者が作り直せます）</p>
<p style="font-size:12px;color:#64748b">このメールに心当たりがない場合は、そのまま破棄してください。本メールは送信専用です。</p>
</body></html>`;
}
const strip = (row) => { if (!row) return row; const { password_hash, pin_hash, ...rest } = row; return { ...rest, has_pin: !!pin_hash }; };
// ★ 2026-11-22 trial608(計画書 P1-6・データ保護の仕上げ): パスワードの保存は scrypt(塩つき・Node 標準)。端末からは従来どおり SHA-256(64桁)が届く。
//   保存値が 'scrypt$<塩>$<値>' なら照合、旧形式(64桁)なら一致したときに通して、その場で scrypt に書き換える(ログインのたびに段階的に移行)。
const pwStore = (hash64) => { const salt = crypto.randomBytes(16).toString('hex'); const dk = crypto.scryptSync(String(hash64), salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex'); return `scrypt$${salt}$${dk}`; };
const pwMatch = (hash64, stored) => { const s = String(stored || ''); if (!s) return false;
  if (s.startsWith('scrypt$')) { const [, salt, dk] = s.split('$'); if (!salt || !dk) return false; try { const got = crypto.scryptSync(String(hash64), salt, 32, { N: 16384, r: 8, p: 1 }); const want = Buffer.from(dk, 'hex'); return got.length === want.length && crypto.timingSafeEqual(got, want); } catch { return false; } }
  try { const a = Buffer.from(String(hash64)), b = Buffer.from(s); return a.length === b.length && crypto.timingSafeEqual(a, b); } catch { return false; } };
const pwIsLegacy = (stored) => /^[0-9a-f]{64}$/.test(String(stored || ''));

async function sb(path, init) {
  const r = await fetch(`${SUPA_URL}/rest/v1/${path}`, { ...(init || {}), headers: { ...hdrs(), ...((init && init.headers) || {}) } });
  const text = await r.text().catch(() => '');
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!r.ok) { const e = new Error((json && (json.message || json.error)) || `HTTP ${r.status}`); e.status = r.status; throw e; }
  return json;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!SUPA_URL || !SERVICE_KEY) return res.status(500).json({ error: 'サーバー設定エラー: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が未設定です' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const action = String(body.action || '');

  try {
    // ★ 2026-10-17 データ保護(段階1): 証の発行状態の確認(ログイン不要・本部が Vercel に秘密を入れた後の確認用)。
    //   返すのは「秘密が設定されているか」「その秘密で作った証を Supabase が受け付けるか」だけ。証そのものや秘密は返さない
    // ★ 2026-11-07 trial529(ユーザー「iPhone で何日か経つとまた端末名を聞かれる」): 端末の印を、サーバーが付ける Cookie(HttpOnly・400日)にも控える。
    //   iPhone の Safari は、7日ほどそのサイトを開かないと、ページの中から保存したもの(localStorage・IndexedDB・JS の Cookie)を消す。
    //   サーバーが付けた Cookie はその対象外なので、消えたあとでも同じ端末の印に戻せる(→ 前に付けた端末名がそのまま使える)。ログイン不要・印のほかは何も返さない
    if (action === 'device_id') {
      const okId = (s) => /^[A-Za-z0-9_-]{8,64}$/.test(String(s || ''));
      const m = String(req.headers.cookie || '').match(/(?:^|;\s*)tsu_did=([^;]+)/); let cur = ''; try { cur = m ? decodeURIComponent(m[1]) : ''; } catch { cur = ''; }
      const id = okId(cur) ? cur : (okId(body.device_id) ? String(body.device_id) : '');
      if (id) res.setHeader('Set-Cookie', `tsu_did=${encodeURIComponent(id)}; Path=/api; Max-Age=${400 * 24 * 3600}; HttpOnly; Secure; SameSite=Lax`);
      return res.status(200).json({ device_id: id || null, from_cookie: okId(cur) });
    }
    if (action === 'sb_status') {
      const mc = await mintSbTokenChecked({ id: 'probe', role: '', store_id: null });
      return res.status(200).json({ configured: !!JWT_SECRET, ok: !!mc.ok, reason: mc.ok ? undefined : mc.reason });
    }
    if (action === 'login') {
      const username = String(body.username || '').trim();
      const hash = String(body.password_hash || '').trim();
      if (!username || !/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'IDまたはパスワードが違います' });
      let rows = await sb(`staff?select=*,stores(id,name,short_name)&username=eq.${encodeURIComponent(username)}&is_active=eq.true&deleted_at=is.null&limit=2`);
      rows = (Array.isArray(rows) ? rows : []).filter(r => pwMatch(hash, r.password_hash)); // ★ 2026-11-22 P1-6: 照合はサーバーで(scrypt/旧形式の両対応)
      // ★ 2026-11-19 trial591(ユーザー「メールアドレスがIDになる方が楽では」): ID の欄にメールアドレスを入れたら、メールでも探す(ID で見つからなかったときだけ・パスワードも一致する人)。同じメールが複数いても、パスワードまで一致する人が1人だけなら通す
      if (!(Array.isArray(rows) && rows.length) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)) {
        const byMail0 = await sb(`staff?select=*,stores(id,name,short_name)&email=ilike.${encodeURIComponent(username.replace(/[\\%_]/g, (c) => '\\' + c))}&is_active=eq.true&deleted_at=is.null&limit=20`);
        const byMail = (Array.isArray(byMail0) ? byMail0 : []).filter(r => pwMatch(hash, r.password_hash)); // ★ 2026-11-22 P1-6
        rows = (byMail.length === 1) ? byMail : [];
      }
      const staff = Array.isArray(rows) ? rows[0] : null;
      if (!staff) { await loginFailNote(username); await sleep(FAIL_DELAY); return res.status(401).json({ error: 'IDまたはパスワードが違います' }); }
      // ★ 2026-10-19 本部の2段階認証(super_admin): メールの確認コード
      let _trustOut = null; // ★ 2026-10-26: 返事に付ける信頼の印(本部がコードで入れたとき)
      if (staff.role === 'super_admin') {
        const code = String(body.code || '').replace(/[^0-9]/g, '');
        const _trusted = !code && (await hqTrustCheck(staff, body.hq_trust)); // ★ 2026-10-26: 30分以内に確認コード/パスキーで入れた端末 → コードなし
        if (_trusted) { /* そのまま通す(印は延長しない=確認してから30分) */ }
        else if (!code) {
          // ★ 2026-10-26(ユーザー: パスキーが登録されていても確認コードのメールが届く): 端末にパスキーがある端末は no_mail で来る → メールは送らず「コード待ち」だけ返し、端末側でパスキーを先に試す(失敗したら no_mail なしでもう一度来てメールを送る)
          // ★ 2026-10-26: サーバーで「この本部ユーザーにパスキーの登録があるか」を見る。あればメールを送らず端末にパスキーを先に試させる。無ければ従来どおりメールを送る
          if (body.no_mail === true) { try { const allPk = await kvLoad(PK_KEY); if (Array.isArray(allPk[staff.id]) && allPk[staff.id].length > 0) { const _rp = rpOf(req); return res.status(200).json({ need_code: true, hint: '', sent: false, passkey_first: true, pk_allow: allPk[staff.id].filter(c => _rp && c.rp === _rp.id).map(c => c.id), pk_sid: String(staff.id) }); } } catch {} } // ★ trial580: この人の登録済みパスキーだけを端末に出す(古い残りを選ばせない)
          const r2 = await hqCodeIssue(staff);
          if (!r2.skipped) return res.status(200).json({ need_code: true, hint: r2.hint, sent: !!r2.ok, mail_err: r2.err || '', sent_at: r2.at }); // ★ 2026-10-26: 送れたか・理由・時刻も返す
          // 本部にメールが無い → 従来どおり通す(警告)
        } else if (!(await hqCodeVerify(staff, code))) { await sleep(FAIL_DELAY); return res.status(401).json({ error: '確認コードが違うか、期限が切れています。もう一度ログインしてコードを受け取ってください', code_invalid: true }); }
        else { try { _trustOut = await hqTrustIssue(staff, body.device); } catch {} }
      }
      // ★ 段階4: 店舗の設定で「店舗IDでのログインを止める」が入っていれば、店舗共通ログインは拒否(本人のログインへ)
      // ★ 2026-11-24 trial628(ログインの待ち): DB の呼び出しを直列 5 回→3 段に。店舗の設定と証の確認は同時に、最終ログインの記録とログイン記録も同時に
      const _needSec = (staff.kind || 'store') === 'store' && staff.role !== 'super_admin' && !!staff.store_id;
      const [_sec, mc] = await Promise.all([_needSec ? storeSecurity(staff.store_id) : Promise.resolve({}), mintSbTokenChecked(staff)]);
      if (_needSec && _sec.storeLoginDisabled) {
        return res.status(403).json({ error: 'この店舗は「従業員ごとのログイン」に切り替わりました。ご自身のログインIDとパスワードでログインしてください。', store_login_disabled: true });
      }
      await Promise.all([
        sb(`staff?id=eq.${encodeURIComponent(staff.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: new Date().toISOString(), ...(pwIsLegacy(staff.password_hash) ? { password_hash: pwStore(hash) } : {}) }) }).catch(() => {}),
        logLogin(staff, staff.kind === 'person' ? 'person' : 'store', body.device), // ★ 段階4: ログイン記録(表が無ければ何もしない)
      ]);
      return res.status(200).json({ staff: strip(staff), token: makeToken(staff), sb_token: mc.tok, sb_exp: mc.tok ? Date.now() + SB_TOKEN_TTL_SEC * 1000 : null, sb_reason: mc.ok ? undefined : mc.reason, hq_trust: _trustOut ? _trustOut.token : undefined, hq_trust_exp: _trustOut ? _trustOut.exp : undefined });
    }
    // ★ 2026-10-23 本部のパスキー
    if (action === 'passkey_reg_options' || action === 'passkey_reg_verify' || action === 'passkey_list' || action === 'passkey_delete') {
      // ★ 2026-11-01: 本部に加えて、職員の本人アカウントも登録できる(店舗共通のログイン・みんなで使う端末の証からは不可)
      const t = readToken(body.token); if (!t || t.shared) return res.status(403).json({ error: '本人のログイン(本部または職員の本人アカウント)だけが使えます' });
      const staff = await pkStaffById(t.sid); if (!staff) return res.status(403).json({ error: '本人のログイン(本部または職員の本人アカウント)だけが使えます' });
      let all; try { all = await kvLoadStrict(PK_KEY); } catch { return res.status(503).json({ error: 'パスキーの控えを読めませんでした。少し待ってからもう一度お試しください' }); } const mine = Array.isArray(all[staff.id]) ? all[staff.id] : []; // ★ trial580: 読めないときは書かない
      const view = (list) => list.map(c => ({ id: c.id, rp: c.rp, device: c.device || '', at: c.at, lastUsed: c.lastUsed || null }));
      if (action === 'passkey_list') return res.status(200).json({ passkeys: view(mine) });
      if (action === 'passkey_delete') { const next = mine.filter(c => c.id !== String(body.id || '')); all[staff.id] = next; await kvSave(PK_KEY, all); return res.status(200).json({ ok: true, passkeys: view(next) }); }
      const rp = rpOf(req); if (!rp) return res.status(400).json({ error: 'この画面からは登録できません（アドレスを確かめてください）' });
      const ch = pkPrune(await kvLoad(PK_CHAL_REG)); // ★ trial580: 登録の問いかけは別の鍵
      if (action === 'passkey_reg_options') {
        const challenge = wb64u(crypto.randomBytes(32)); ch['reg:' + staff.id] = { c: challenge, exp: Date.now() + 5 * 60 * 1000, rp: rp.id }; await kvSave(PK_CHAL_REG, ch);
        return res.status(200).json({ options: { challenge, rp: { name: staff.role === 'super_admin' ? 'つむぎ管理局' : 'つむぎ', id: rp.id }, user: { id: wb64u(Buffer.from('staff:' + staff.id)), name: staff.username, displayName: staff.display_name || staff.username },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
          authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, excludeCredentials: mine.filter(c => c.rp === rp.id).map(c => ({ type: 'public-key', id: c.id })) } });
      }
      const e = ch['reg:' + staff.id]; delete ch['reg:' + staff.id]; await kvSave(PK_CHAL_REG, ch);
      if (!e || e.rp !== rp.id) return res.status(400).json({ error: '登録の時間が切れました。もう一度押してください' });
      let cred; try { cred = verifyRegistration((body.credential && body.credential.response) || {}, { challenge: e.c, origin: rp.origin, rpId: rp.id }); }
      catch (err) { return res.status(400).json({ error: 'パスキーを登録できませんでした（' + String((err && err.message) || err).slice(0, 40) + '）' }); }
      const next = [...mine.filter(c => c.id !== cred.id), { ...cred, rp: rp.id, device: String(body.device || '').slice(0, 40), at: new Date().toISOString(), lastUsed: null }].slice(-10);
      all[staff.id] = next; await kvSave(PK_KEY, all);
      return res.status(200).json({ ok: true, passkeys: view(next), pk_ids: next.filter(c => c.rp === rp.id).map(c => c.id), pk_uid: wb64u(Buffer.from('staff:' + staff.id)) }); // ★ trial580: 端末に「今有効なパスキー一覧」を知らせる材料
    }
    if (action === 'passkey_login_options') {
      const rp = rpOf(req); if (!rp) return res.status(400).json({ error: 'この画面からは使えません' });
      const ch = pkPrune(await kvLoad(PK_CHAL)); const challenge = wb64u(crypto.randomBytes(32));
      const longMs = body.long ? 20 * 60 * 1000 : 2 * 60 * 1000; // ★ 2026-11-01 trial496: 自動入力(ID 欄に触れたときのパスキー)は欄に触れるまで待つので 20分。ボタンは 2分
      ch['auth:' + challenge] = { exp: Date.now() + longMs, rp: rp.id };
      const ak = Object.keys(ch).filter(k => k.startsWith('auth:')); if (ak.length > 200) ak.slice(0, ak.length - 200).forEach(k => { delete ch[k]; });
      await kvSave(PK_CHAL, ch);
      return res.status(200).json({ options: { challenge, rpId: rp.id, timeout: body.long ? 20 * 60 * 1000 : 60000, userVerification: 'required', allowCredentials: [] } });
    }
    if (action === 'passkey_login_verify') {
      const fail = async (msg) => { await sleep(FAIL_DELAY); return res.status(401).json({ error: msg || 'パスキーで入れませんでした' }); };
      const rp = rpOf(req); if (!rp) return fail('この画面からは使えません');
      const c = body.credential || {}; const resp = c.response || {};
      let challenge = ''; try { challenge = JSON.parse(wunb64u(resp.clientDataJSON).toString('utf8')).challenge || ''; } catch {}
      const ch = pkPrune(await kvLoad(PK_CHAL)); const e = challenge ? ch['auth:' + challenge] : null;
      if (e) { delete ch['auth:' + challenge]; await kvSave(PK_CHAL, ch); }   // 問いかけは1回だけ
      if (!e || e.rp !== rp.id) return fail('時間が切れました。もう一度押してください');
      const uh = wunb64u(resp.userHandle || '').toString('utf8'); const sid = uh.startsWith('staff:') ? uh.slice(6) : '';
      if (!sid) return fail();
      if (body.expect_sid && String(body.expect_sid) !== sid) { await loginFailNote('passkey'); return fail('別の人のパスキーが選ばれました。入力した ID の方のパスキーを選んでください'); } // ★ trial580: ID・パスワードを入れた人と違う人のパスキーでは入れない
      let all; try { all = await kvLoadStrict(PK_KEY); } catch { return res.status(503).json({ error: 'パスキーの控えを読めませんでした。少し待ってからもう一度お試しください' }); } const mine = Array.isArray(all[sid]) ? all[sid] : [];
      const cred = mine.find(x => x.id === String(c.id || '') && x.rp === rp.id);
      if (!cred) { await loginFailNote('passkey'); const _mine = mine.filter(x => x.rp === rp.id); await sleep(FAIL_DELAY); return res.status(401).json({ error: `このパスキーは古いものです（登録済み: ${_mine.length}件）`, pk_stale: String(c.id || ''), pk_allow: _mine.map(x => x.id), pk_sid: sid, pk_uid: wb64u(Buffer.from('staff:' + sid)) }); } // ★ 2026-11-13 1113c → trial580: 端末に残った古いパスキーは端末に「もう無い」と知らせ、登録済みのものだけでやり直す
      let out; try { out = verifyAuthentication(resp, cred, { challenge, origin: rp.origin, rpId: rp.id }); } catch { await loginFailNote('passkey'); return fail(); }
      const staff = await pkStaffById(sid); if (!staff) return fail(); // ★ 2026-11-01: 本部または職員の本人アカウント
      cred.signCount = out.signCount; cred.lastUsed = new Date().toISOString(); all[sid] = mine; await kvSave(PK_KEY, all);
      try { await sb(`staff?id=eq.${encodeURIComponent(staff.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: new Date().toISOString() }) }); } catch {}
      const mc = await mintSbTokenChecked(staff);
      await logLogin(staff, 'passkey', body.device);
      let _tr = null; if (staff.role === 'super_admin') { try { _tr = await hqTrustIssue(staff, body.device); } catch {} } // ★ 2026-10-26: パスキーで入れた端末も30分は確認なし(本部だけ)
      return res.status(200).json({ staff: strip(staff), token: makeToken(staff), sb_token: mc.tok, sb_exp: mc.tok ? Date.now() + SB_TOKEN_TTL_SEC * 1000 : null, sb_reason: mc.ok ? undefined : mc.reason, hq_trust: _tr ? _tr.token : undefined, hq_trust_exp: _tr ? _tr.exp : undefined, pk_ids: mine.filter(x => x.rp === rp.id).map(x => x.id), pk_uid: wb64u(Buffer.from('staff:' + sid)) }); // ★ trial580: 今有効なパスキー一覧(端末の古い残りを片づける材料)
    }
    // ★ 2026-10-19 段階4: 招待コードの確認と本人アカウントの作成(ログイン不要)
    if (action === 'invite_lookup' || action === 'invite_accept') {
      await sleep(400); // 総当たり対策(8桁)
      const code = String(body.code || '').replace(/[^0-9]/g, '');
      if (code.length !== 8) return res.status(400).json({ error: '招待コードが違います' });
      const fmt = code.slice(0, 4) + '-' + code.slice(4);
      let invs; try { invs = await sb(`staff_invites?select=*&code=eq.${encodeURIComponent(fmt)}&limit=1`); } catch (e) { return res.status(503).json({ error: '従業員ごとのログインはまだ有効になっていません(本部が docs/sql/staff_accounts_v2.sql を実行してください)', not_ready: true }); }
      const inv = Array.isArray(invs) ? invs[0] : null;
      if (!inv) return res.status(404).json({ error: '招待コードが見つかりません' });
      if (inv.used_by) return res.status(409).json({ error: 'この招待コードは使用済みです' });
      if (inv.expires_at && new Date(inv.expires_at) < new Date()) return res.status(410).json({ error: '招待コードの有効期限が切れています(店舗の管理者に発行し直してもらってください)' });
      let storeName = ''; try { const st = await sb(`stores?select=name,short_name&id=eq.${encodeURIComponent(inv.store_id)}&limit=1`); storeName = (st && st[0] && (st[0].name || st[0].short_name)) || ''; } catch {}
      if (action === 'invite_lookup') return res.status(200).json({ invite: { store_id: inv.store_id, store_name: storeName, name: inv.name || '', role: inv.role || 'member', member_id: inv.member_id || null, email: inv.email || '' } }); // ★ 2026-11-19 trial592: 招待のメールを返す(本人登録で ID の初期値に)
      const username = String(body.username || '').trim(); const hash = String(body.password_hash || '').trim();
      if (!/^[A-Za-z0-9_.@\-]{4,64}$/.test(username)) return res.status(400).json({ error: 'ログインIDは4文字以上の半角英数字(. _ @ -)で入力してください' });
      if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'パスワードが不正です' });
      const dup = await sb(`staff?select=id&username=eq.${encodeURIComponent(username)}&deleted_at=is.null&limit=1`);
      if (Array.isArray(dup) && dup.length) return res.status(409).json({ error: 'このログインIDは既に使われています' });
      // ★ 2026-11-01(10/23 ユーザー決定): PIN は本人が決めず、つむぎが乱数4桁を作って登録の返事で一度だけ渡す(端末が表示・保存はハッシュだけ)
      let gp; try { gp = await genStorePin(inv.store_id, null); } catch (e) { return res.status(503).json({ error: (e && e.message) || 'PIN を作れませんでした' }); }
      const nm = String(inv.name || '').trim(); const sp = nm.split(/[\s\u3000]+/);
      const rec = { store_id: inv.store_id, username, password_hash: pwStore(hash), role: (inv.role === 'manager' ? 'manager' : 'staff') /* ★ 2026-11-01 実機で判明: staff.role の許容値は super_admin/manager/staff(member は制約違反) */, last_name: sp[0] || nm, first_name: sp.slice(1).join(' ') || '', email: inv.email || null, is_active: true, kind: 'person', member_id: inv.member_id || null, pin_hash: gp.hash }; // ★ 2026-11-01 実機で判明: display_name は DB の自動生成列(入れると『cannot insert a non-DEFAULT value』で登録できない)ので入れない
      const created = await sb('staff?select=*,stores(id,name,short_name)', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(rec) });
      const staff = Array.isArray(created) ? created[0] : created;
      try { await sb(`staff_invites?id=eq.${encodeURIComponent(inv.id)}&used_by=is.null`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ used_by: staff.id, used_at: new Date().toISOString() }) }); } catch {}
      const mc = await mintSbTokenChecked(staff);
      await logLogin(staff, 'person', body.device);
      return res.status(200).json({ staff: strip(staff), token: makeToken(staff), sb_token: mc.tok, sb_exp: mc.tok ? Date.now() + SB_TOKEN_TTL_SEC * 1000 : null, pin: gp.pin /* ★ 一度だけ */ });
    }

    // 以降は token 必須
    const t = readToken(body.token);
    if (!t) return res.status(401).json({ error: 'ログインの有効期限が切れています。もう一度ログインしてください。', expired: true });
    const isHq = t.role === 'super_admin';

    // ★ 2026-10-17 データ保護(段階1): ログインの証(token)から Supabase の証を発行し直す(起動時・24時間ごと)。秘密が未設定なら null
    if (action === 'sb_token') {
      // ★ 2026-10-19 段階4: 退職(is_active=false)・削除済みならログインの証も失効させる(アプリはログアウトして入り直し)
      try { const cur = await sb(`staff?select=id,is_active,deleted_at&id=eq.${encodeURIComponent(t.sid)}&limit=1`); const row = Array.isArray(cur) ? cur[0] : null; if (row && (row.is_active === false || row.deleted_at)) return res.status(401).json({ error: 'このアカウントは使えなくなりました。管理者にご確認ください。', expired: true }); } catch {}
      // ★ 2026-11-01: 店舗共通(kind=store)の証は、店舗の設定「店舗IDでのログインを止める」が入ったら失効(ログイン中の端末も入り直し)。「この端末をみんなで使う」(shared)と本部は対象外
      if (await storeLoginNowDisabled(t)) return res.status(401).json({ error: 'この店舗は「従業員ごとのログイン」に切り替わりました。ご自身のログインIDとパスワードでログインしてください。', expired: true, store_login_disabled: true });
      const mc = await mintSbTokenChecked({ id: t.sid, role: t.role, store_id: t.store_id });
      return res.status(200).json({ sb_token: mc.tok, sb_exp: mc.tok ? Date.now() + SB_TOKEN_TTL_SEC * 1000 : null, configured: !!JWT_SECRET, reason: mc.ok ? undefined : mc.reason });
    }

    // ★ 2026-11-09 1109d(テスト店舗が空になった): 店舗のデータの行(app_state)が本当に無いか(=新規店舗)を、権限(RLS)に左右されないサーバー側で確かめる。
    //   端末は pull で行が読めないとき「行が無い=新規店舗」と誤認して空(BLANK)で上書きしていた。行の有無だけ返す(中身は返さない)
    if (action === 'state_exists') {
      const key = String(body.store_id || t.store_id || ''); if (!key) return res.status(400).json({ error: 'store_id が要ります' });
      if (!isHq && String(t.store_id) !== key) return res.status(403).json({ error: '別の店舗の行は確かめられません' });
      const rows = await sb(`app_state?select=key&key=eq.${encodeURIComponent(key)}&limit=1`);
      return res.status(200).json({ exists: Array.isArray(rows) && rows.length > 0 });
    }

    // ★ 2026-10-19 段階4 ----------------------------------------------------------
    const canManageStore = (sid) => isHq || (t.role === 'manager' && t.store_id && String(t.store_id) === String(sid));
    if (action === 'renew') {
      // 証の延長(使っている限り切れない)。退職・削除なら失効
      const cur = await sb(`staff?select=id,role,store_id,is_active,deleted_at,kind,member_id&id=eq.${encodeURIComponent(t.sid)}&limit=1`); const row = Array.isArray(cur) ? cur[0] : null;
      if (!row || row.is_active === false || row.deleted_at) return res.status(401).json({ error: 'このアカウントは使えなくなりました。管理者にご確認ください。', expired: true });
      if (await storeLoginNowDisabled(t, row)) return res.status(401).json({ error: 'この店舗は「従業員ごとのログイン」に切り替わりました。ご自身のログインIDとパスワードでログインしてください。', expired: true, store_login_disabled: true }); // ★ 2026-11-01
      const payload = b64u(JSON.stringify({ sid: row.id, role: t.role, store_id: t.store_id || row.store_id || null, shared: !!t.shared, exp: Date.now() + TOKEN_TTL_MS }));
      return res.status(200).json({ token: payload + '.' + sign(payload) });
    }
    if (action === 'shared_device') {
      // 「この端末をみんなで使う」: 本人(管理者)のログインから、店舗共通と同じ働きの証を発行する(端末に残す)。誰が設定したかは記録に残る
      const cur = await sb(`staff?select=*,stores(id,name,short_name)&id=eq.${encodeURIComponent(t.sid)}&limit=1`); const me = Array.isArray(cur) ? cur[0] : null;
      if (!me || me.is_active === false || me.deleted_at) return res.status(401).json({ error: 'ログインし直してください', expired: true });
      if (!(me.role === 'manager' || me.role === 'super_admin') || !t.store_id) return res.status(403).json({ error: '管理者の本人ログインからだけ設定できます' });
      const payload = b64u(JSON.stringify({ sid: me.id, role: 'manager', store_id: t.store_id, shared: true, exp: Date.now() + TOKEN_TTL_MS }));
      await logLogin({ ...me, store_id: t.store_id }, 'shared', body.device);
      const st = me.stores || null;
      return res.status(200).json({ token: payload + '.' + sign(payload), session: { staffId: me.id, username: me.username, role: 'manager', storeId: t.store_id, storeName: (st && st.name) || '', storeShortName: (st && st.short_name) || '', displayName: `共有端末（設定: ${me.display_name || me.username}）`, kind: 'store', shared: true, sharedBy: me.display_name || me.username, memberId: null, hasPin: false } });
    }
    if (action === 'invite_create') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '権限がありません' });
      const name = String(body.name || '').trim(); if (!name) return res.status(400).json({ error: '名前が必要です' });
      const role = body.role === 'manager' ? 'manager' : 'member';
      let code; for (let i = 0; i < 5; i++) { const n = String(crypto.randomInt(0, 100000000)).padStart(8, '0'); code = n.slice(0, 4) + '-' + n.slice(4); try { const ex = await sb(`staff_invites?select=id&code=eq.${encodeURIComponent(code)}&limit=1`); if (!ex.length) break; } catch (e) { return res.status(503).json({ error: '従業員ごとのログインはまだ有効になっていません(本部が docs/sql/staff_accounts_v2.sql を実行してください)', not_ready: true }); } }
      const expires_at = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      const rec = { store_id: sid, member_id: body.member_id ? String(body.member_id) : null, name, role, email: body.email ? String(body.email).trim() : null, code, created_by: String(t.sid), expires_at };
      // 同じ職員の未使用の招待は消して1つにする
      if (rec.member_id) { try { await sb(`staff_invites?store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(rec.member_id)}&used_by=is.null`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); } catch {} }
      const ins = await sb('staff_invites?select=*', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(rec) });
      const inv = Array.isArray(ins) ? ins[0] : ins;
      // ★ 2026-11-01: メールアドレスがあれば招待メール(本人登録の URL とコード)を送る。送れなくても招待は有効(URL をコピーして渡せる)
      let mailed = false, mail_err = '';
      if (rec.email && /@/.test(rec.email)) { const m = await sendInviteMail(req, sid, inv); mailed = m.ok; mail_err = m.err; }
      return res.status(200).json({ invite: { code: inv.code, expires_at: inv.expires_at, name: inv.name, role: inv.role, member_id: inv.member_id, email: inv.email || '' }, mailed, mail_err, sent_at: mailed ? new Date().toISOString() : null });
    }
    if (action === 'invite_mail') {
      // ★ 2026-11-01: 招待メールを(もう一度)送る。宛先を入れ直せる
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '権限がありません' });
      const mid = String(body.member_id || ''); if (!mid) return res.status(400).json({ error: 'member_id' });
      const rows = await sb(`staff_invites?select=*&store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(mid)}&used_by=is.null&order=created_at.desc&limit=1`);
      const inv = Array.isArray(rows) ? rows[0] : null; if (!inv) return res.status(404).json({ error: '有効な招待がありません。先に招待コードを発行してください' });
      if (inv.expires_at && new Date(inv.expires_at) < new Date()) return res.status(410).json({ error: '招待コードの有効期限が切れています。発行し直してください' });
      const email = String(body.email || inv.email || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'メールアドレスを入力してください' });
      if (email !== inv.email) { try { await sb(`staff_invites?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ email }) }); } catch {} inv.email = email; }
      const m = await sendInviteMail(req, sid, inv);
      return res.status(200).json({ mailed: m.ok, mail_err: m.err, sent_at: m.ok ? new Date().toISOString() : null, email });
    }
    if (action === 'invite_mail_status') {
      // ★ 2026-11-01: 招待メールが届いたか(Brevo の配信記録: 受付→配信済み/ブロック/エラー/遅延)。管理者が自店の招待の宛先だけ見られる
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '権限がありません' });
      const mid = String(body.member_id || ''); if (!mid) return res.status(400).json({ error: 'member_id' });
      const rows = await sb(`staff_invites?select=email,created_at&store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(mid)}&order=created_at.desc&limit=1`);
      const inv = Array.isArray(rows) ? rows[0] : null; const email = String(body.email || (inv && inv.email) || '').trim();
      if (!/@/.test(email)) return res.status(404).json({ error: '宛先のメールアドレスがありません' });
      { const cfg = await mailConfig(); if (cfg.gmail) return res.status(200).json({ email, events: [], via: 'gmail', from: cfg.gmail.user, reason: '' }); } // ★ 2026-11-02: Google Workspace から送っているときは配信記録が無い
      const apiKey = await getSecret('BREVO_API_KEY', 'brevo_api_key'); if (!apiKey) return res.status(200).json({ email, events: [], reason: 'メール送信の設定がありません' });
      let events = [], reason = '';
      try { const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?email=${encodeURIComponent(email)}&limit=100&sort=desc`, { headers: { accept: 'application/json', 'api-key': apiKey } });
        const j = await r.json().catch(() => ({})); if (!r.ok) reason = `Brevo ${r.status} ${JSON.stringify(j).slice(0, 160)}`;
        events = (j.events || []).filter(e => /本人登録/.test(String(e.subject || ''))).slice(0, 20).map(e => ({ at: e.date, event: e.event, reason: e.reason || '', subject: e.subject || '', messageId: e.messageId || '' }));
      } catch (e) { reason = 'Brevo に接続できません(' + ((e && e.message) || '') + ')'; }
      return res.status(200).json({ email, events, reason });
    }
    if (action === 'pin_reset') {
      // ★ 2026-11-01(10/23 ユーザー決定): PIN を忘れた職員には、管理者が新しい乱数4桁を作る(返事で一度だけ渡す・本人は変えられない)
      const target = await sb(`staff?select=id,store_id,kind,is_active,deleted_at,display_name,username&id=eq.${encodeURIComponent(String(body.staff_id || ''))}&limit=1`); const row = Array.isArray(target) ? target[0] : null;
      if (!row || !canManageStore(row.store_id) || row.kind !== 'person') return res.status(403).json({ error: '権限がありません' });
      if (isOuenRow(row)) return res.status(409).json({ error: '応援用の PIN は、従業員名簿のその方の行の「出し直す」から作り直してください' }); // ★ trial784
      if (row.is_active === false || row.deleted_at) return res.status(409).json({ error: '退職にしている方の PIN は作れません(先に復帰させてください)' });
      let gp; try { gp = await genStorePin(row.store_id, row.id); } catch (e) { return res.status(503).json({ error: (e && e.message) || 'PIN を作れませんでした' }); }
      await sb(`staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pin_hash: gp.hash }) });
      try { await pinGuardUnlock(row.store_id); } catch {}
      return res.status(200).json({ ok: true, pin: gp.pin });
    }
    if (action === 'pin_set') {
      // ★ 2026-12-10 trial715(本部「忘れてしまうので自分で決められる方がよい」): 本人のログイン(ご自身の ID・パスワード / パスキー)のときは、今の PIN を聞かずに決め直せる。
      //   (11/1 に「本人は決めない」にして止めていた。)「この端末をみんなで使う」の証(shared)は、設定した管理者の番号で動いているので使わせない
      if (t.shared || isHq) return res.status(403).json({ error: 'ご自身のログイン（ID・パスワード）で入っているときだけ、この画面で PIN を決められます' });
      const hash = String(body.pin_hash || '').trim(); if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'PIN は数字 4 桁で入れてください' });
      const me = await sb(`staff?select=id,store_id,kind,is_active,deleted_at&id=eq.${encodeURIComponent(t.sid)}&limit=1`); const row = Array.isArray(me) ? me[0] : null;
      if (!row || row.kind !== 'person' || row.is_active === false || row.deleted_at || !row.store_id) return res.status(403).json({ error: 'ご自身のログイン（ID・パスワード）で入っているときだけ、この画面で PIN を決められます' });
      const ng = await pinSelfCheck(row.store_id, row.id, hash); if (ng) return res.status(ng.code).json({ error: ng.error });
      await sb(`staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pin_hash: hash }) });
      return res.status(200).json({ ok: true });
    }
    if (action === 'pin_change') {
      // ★ trial715: みんなで使う端末(店舗の ID で入っている)で、今の PIN を入れて自分の PIN を変える。今の PIN の確かめは pin_verify と同じ(その店舗の中だけ・間違いが続くと止める)
      await sleep(300);
      const sid = String(t.store_id || body.store_id || ''); const mid = String(body.member_id || ''); const oldH = String(body.old_pin_hash || '').trim(); const hash = String(body.pin_hash || '').trim();
      if (!sid || !mid || !/^[0-9a-f]{64}$/.test(oldH)) return res.status(400).json({ error: '今の PIN が違います' });
      if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'PIN は数字 4 桁で入れてください' });
      { const lk = await pinGuardCheck(sid); if (lk === -1) return res.status(423).json({ error: 'PIN の間違いが続いたため、管理者が解除するまで PIN は使えません(各種設定 → システム)', hard: true }); if (lk) return res.status(429).json({ error: `PIN の間違いが続いたため、${lk} 分ほど待ってからやり直してください` }); }
      const rows = await sb(`staff?select=id,store_id&store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(mid)}&kind=eq.person&pin_hash=eq.${encodeURIComponent(oldH)}&is_active=eq.true&deleted_at=is.null&limit=1`);
      const st = Array.isArray(rows) ? rows[0] : null;
      if (!st) { const lk = await pinGuardFail(sid); return res.status(lk === 'hard' ? 423 : 401).json({ error: lk === 'hard' ? 'PIN の間違いが続いたため停止しました。管理者が解除するまで PIN は使えません' : '今の PIN が違います', hard: lk === 'hard', old_ng: true }); }
      await pinGuardOk(sid);
      const ng = await pinSelfCheck(sid, st.id, hash); if (ng) return res.status(ng.code).json({ error: ng.error });
      await sb(`staff?id=eq.${encodeURIComponent(st.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pin_hash: hash }) });
      return res.status(200).json({ ok: true });
    }
    if (action === 'pin_verify') {
      await sleep(300);
      const sid = String(t.store_id || body.store_id || ''); const mid = String(body.member_id || ''); const pin = String(body.pin_hash || '').trim();
      if (!sid || !mid || !/^[0-9a-f]{64}$/.test(pin)) return res.status(400).json({ error: 'PIN が違います' });
      { const lk = await pinGuardCheck(sid); if (lk === -1) return res.status(423).json({ error: 'PIN の間違いが続いたため、管理者が解除するまで PIN は使えません(各種設定 → システム)', hard: true }); if (lk) return res.status(429).json({ error: `PIN の間違いが続いたため、${lk} 分ほど待ってからやり直してください` }); }
      const rows = await sb(`staff?select=${SAFE_COLS},member_id,kind&store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(mid)}&kind=eq.person&pin_hash=eq.${encodeURIComponent(pin)}&is_active=eq.true&deleted_at=is.null&limit=1`);
      const st = Array.isArray(rows) ? rows[0] : null;
      if (!st) { const lk = await pinGuardFail(sid); return res.status(lk === 'hard' ? 423 : 401).json({ error: lk === 'hard' ? 'PIN の間違いが続いたため停止しました。管理者が解除するまで PIN は使えません' : 'PIN が違います', hard: lk === 'hard' }); }
      await pinGuardOk(sid);
      { const og = await ouenGate(sid, st); if (og) return res.status(og.code).json({ error: og.error, ouen_expired: !!og.ouen_expired }); } // ★ trial784: 応援用の PIN は期限まで
      await logLogin(st, 'pin', body.device);
      return res.status(200).json({ ok: true, staff: strip(st) });
    }
    if (action === 'pin_login') {
      await sleep(300);
      const sid = String(t.store_id || body.store_id || ''); const pin = String(body.pin_hash || '').trim();
      if (!sid || !/^[0-9a-f]{64}$/.test(pin)) return res.status(400).json({ error: 'PIN が違います' });
      { const lk = await pinGuardCheck(sid); if (lk === -1) return res.status(423).json({ error: 'PIN の間違いが続いたため、管理者が解除するまで PIN は使えません(各種設定 → システム)', hard: true }); if (lk) return res.status(429).json({ error: `PIN の間違いが続いたため、${lk} 分ほど待ってからやり直してください` }); }
      const rows = await sb(`staff?select=${SAFE_COLS},member_id,kind&store_id=eq.${encodeURIComponent(sid)}&kind=eq.person&pin_hash=eq.${encodeURIComponent(pin)}&is_active=eq.true&deleted_at=is.null&limit=2`);
      if (!Array.isArray(rows) || rows.length !== 1 || !rows[0].member_id) { const lk = await pinGuardFail(sid); return res.status(lk === 'hard' ? 423 : 401).json({ error: lk === 'hard' ? 'PIN の間違いが続いたため停止しました。管理者が解除するまで PIN は使えません' : 'PIN が違います', hard: lk === 'hard' }); }
      await pinGuardOk(sid);
      { const og = await ouenGate(sid, rows[0]); if (og) return res.status(og.code).json({ error: og.error, ouen_expired: !!og.ouen_expired }); } // ★ trial784
      await logLogin(rows[0], 'pin', body.device);
      return res.status(200).json({ ok: true, staff: strip(rows[0]) });
    }
    if (action === 'pin_unlock') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '権限がありません' });
      await pinGuardUnlock(sid); return res.status(200).json({ ok: true });
    }
    if (action === 'pin_guard_status') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid) return res.status(400).json({ error: 'store_id' });
      const lk = await pinGuardCheck(sid); return res.status(200).json({ hard: lk === -1, minutes: lk > 0 ? lk : 0 });
    }
    // ★ trial784: 応援用の PIN(出す・期限を合わせる・出し直す / 一覧 / 止める)。管理者のログインと本部だけ
    if (action === 'ouen_pin_issue' || action === 'ouen_pin_list' || action === 'ouen_pin_revoke') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '応援用の PIN は、管理者のログインで開いたときに扱えます' });
      let kv; try { kv = await kvLoadStrict(OUEN_KEY(sid)); } catch { return res.status(503).json({ error: '応援用の PIN の控えを読めませんでした。少し待ってからもう一度お試しください' }); }
      const today = jstDay();
      if (action === 'ouen_pin_list') {
        let ch = false; for (const k of Object.keys(kv)) { const e = kv[k]; if (!e || !e.until || e.until < today) { if (e && e.staff_id) await ouenOff(e.staff_id); delete kv[k]; ch = true; } }
        if (ch) await kvSave(OUEN_KEY(sid), kv);
        return res.status(200).json({ pins: Object.keys(kv).map(k => ({ member_id: k, name: kv[k].name || '', pin: kv[k].pin, until: kv[k].until })) });
      }
      const mid = String(body.member_id || '').trim(); if (!mid) return res.status(400).json({ error: '従業員名簿の行が分かりません' });
      if (action === 'ouen_pin_revoke') {
        const e = kv[mid]; if (e) { if (e.staff_id) await ouenOff(e.staff_id); delete kv[mid]; await kvSave(OUEN_KEY(sid), kv); }
        return res.status(200).json({ ok: true });
      }
      const name = String(body.name || '').trim(); const until = String(body.until || '').trim();
      if (!name) return res.status(400).json({ error: '名前を入れて保存してから、PIN を出してください' });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return res.status(400).json({ error: '「いつまで」を入れてから、PIN を出してください' });
      if (until < today) return res.status(400).json({ error: '「いつまで」が過ぎています。日付を直してから、PIN を出してください' });
      if (until > jstDay(Date.now() + OUEN_MAX_DAYS * 86400000)) return res.status(400).json({ error: `応援用の PIN は ${OUEN_MAX_DAYS} 日先までです。長く来る方は、ご自身のログイン（招待）を作ってください` });
      const rows = await sb(`staff?select=id,username,is_active,pin_hash&store_id=eq.${encodeURIComponent(sid)}&member_id=eq.${encodeURIComponent(mid)}&kind=eq.person&deleted_at=is.null&order=created_at`);
      const list = Array.isArray(rows) ? rows : [];
      if (list.some(r => !isOuenRow(r) && r.is_active !== false)) return res.status(409).json({ error: 'この方には ご自身のログインがあります。PIN は「ログイン・PIN」から扱ってください', own: true });
      const cur = kv[mid]; let row = (cur && list.find(r => String(r.id) === String(cur.staff_id))) || list.find(r => isOuenRow(r)) || null;
      let pin = (cur && !body.renew && row && row.is_active !== false && row.pin_hash && row.pin_hash === pinHashOf(cur.pin)) ? String(cur.pin) : '';
      if (!pin) {
        let gp; try { gp = await genStorePin(sid, row ? row.id : null); } catch (e) { return res.status(503).json({ error: (e && e.message) || 'PIN を作れませんでした' }); }
        const sp = name.split(/[\s\u3000]+/);
        if (row) await sb(`staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pin_hash: gp.hash, is_active: true, last_name: sp[0] || name, first_name: sp.slice(1).join(' ') || '' }) });
        else { const rec = { store_id: sid, username: 'ouen.' + crypto.randomBytes(8).toString('hex'), password_hash: pwStore(crypto.randomBytes(32).toString('hex')), role: 'staff', last_name: sp[0] || name, first_name: sp.slice(1).join(' ') || '', email: null, is_active: true, kind: 'person', member_id: mid, pin_hash: gp.hash };
          const created = await sb('staff?select=id,username', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(rec) }); row = Array.isArray(created) ? created[0] : created; }
        pin = gp.pin;
      }
      kv[mid] = { pin, until, name, staff_id: row.id, at: new Date().toISOString(), by: String(t.sid) };
      await kvSave(OUEN_KEY(sid), kv);
      return res.status(200).json({ ok: true, pin, until });
    }
    if (action === 'members_status') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !(canManageStore(sid) || (t.store_id && String(t.store_id) === String(sid)))) return res.status(403).json({ error: '権限がありません' });
      let accounts = [], invites = [];
      try {
        const rows = await sb(`staff?select=id,member_id,display_name,last_name,first_name,username,role,is_active,last_login,pin_hash,kind&store_id=eq.${encodeURIComponent(sid)}&kind=eq.person&deleted_at=is.null&order=created_at`);
        const _ok = await kvLoad(OUEN_KEY(sid)); const _td = jstDay(); const _oLive = (r) => { const e = _ok[String(r.member_id || '')]; return !!(e && String(e.staff_id) === String(r.id) && e.until && e.until >= _td); }; // ★ trial784: 応援用の行は 期限のうちだけ PIN あり
        accounts = (rows || []).map(r => { const ou = isOuenRow(r); const live = !ou || _oLive(r); return { staff_id: r.id, member_id: r.member_id, name: r.display_name || `${r.last_name || ''} ${r.first_name || ''}`.trim(), username: r.username, role: r.role, is_active: r.is_active !== false && live, has_pin: !!r.pin_hash && live, last_login: r.last_login, ...(ou ? { ouen: true } : {}) }; });
        const iv = await sb(`staff_invites?select=member_id,name,role,code,expires_at,used_by,email&store_id=eq.${encodeURIComponent(sid)}&used_by=is.null&order=created_at.desc`);
        invites = (iv || []).filter(i => !i.expires_at || new Date(i.expires_at) > new Date()).map(i => ({ member_id: i.member_id, name: i.name, role: i.role, code: i.code, expires_at: i.expires_at, email: i.email || '' }));
      } catch (e) { return res.status(200).json({ accounts: [], invites: [], not_ready: true }); }
      return res.status(200).json({ accounts, invites });
    }
    if (action === 'set_active') {
      const target = await sb(`staff?select=id,store_id,kind&id=eq.${encodeURIComponent(String(body.staff_id || ''))}&limit=1`); const row = Array.isArray(target) ? target[0] : null;
      if (!row || !canManageStore(row.store_id) || row.kind !== 'person') return res.status(403).json({ error: '権限がありません' });
      await sb(`staff?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ is_active: !!body.active }) });
      return res.status(200).json({ ok: true });
    }
    if (action === 'logins_list') {
      const sid = String(body.store_id || t.store_id || ''); if (!sid || !canManageStore(sid)) return res.status(403).json({ error: '権限がありません' });
      const lim = Math.min(Math.max(Number(body.limit) || 100, 1), 500);
      try { const rows = await sb(`staff_logins?select=at,name,kind,device,member_id&store_id=eq.${encodeURIComponent(sid)}&order=at.desc&limit=${lim}`); return res.status(200).json({ logins: rows || [] }); }
      catch { return res.status(200).json({ logins: [], not_ready: true }); }
    }
    // ★ 2026-11-01 段階4「本部も1人1アカウント」(10/18 ユーザー決定): 本部のアカウントの一覧・作成・停止/復帰(本部だけ)。
    //   確認コード(2段階認証)はメール宛に送るので、メールは必須。自分は止められない・有効な本部アカウントは1つ以上残す
    if (action === 'hq_list' || action === 'hq_create' || action === 'hq_set_active') {
      if (!isHq) return res.status(403).json({ error: '本部のアカウントだけが使えます' });
      const listHq = async () => { const rows = await sb(`staff?select=${SAFE_COLS}&role=eq.super_admin&deleted_at=is.null&order=created_at`); return (rows || []).map(x => ({ id: x.id, username: x.username, name: x.display_name || `${x.last_name || ''} ${x.first_name || ''}`.trim(), email: x.email || '', is_active: x.is_active !== false, last_login: x.last_login, created_at: x.created_at, me: String(x.id) === String(t.sid) })); };
      if (action === 'hq_list') return res.status(200).json({ accounts: await listHq() });
      if (action === 'hq_create') {
        const username = String(body.username || '').trim(); const hash = String(body.password_hash || '').trim(); const email = String(body.email || '').trim();
        const last_name = String(body.last_name || '').trim().slice(0, 40), first_name = String(body.first_name || '').trim().slice(0, 40);
        if (!/^[A-Za-z0-9_.@\-]{4,64}$/.test(username)) return res.status(400).json({ error: 'ログインIDは4文字以上の半角英数字(. _ @ -)で入力してください' });
        if (!/^[0-9a-f]{64}$/.test(hash)) return res.status(400).json({ error: 'パスワードが不正です' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'メールアドレスは必須です(ログインの確認コードを送ります)' });
        if (!last_name) return res.status(400).json({ error: 'お名前(姓)を入力してください' });
        const dup = await sb(`staff?select=id&username=eq.${encodeURIComponent(username)}&deleted_at=is.null&limit=1`);
        if (Array.isArray(dup) && dup.length) return res.status(409).json({ error: 'このログインIDは既に使われています' });
        const dupMail = await sb(`staff?select=id&role=eq.super_admin&email=eq.${encodeURIComponent(email)}&deleted_at=is.null&limit=1`);
        if (Array.isArray(dupMail) && dupMail.length) return res.status(409).json({ error: 'このメールアドレスの本部アカウントは既にあります(1人1つ)' });
        await sb('staff', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ store_id: null, username, password_hash: pwStore(hash), role: 'super_admin', last_name, first_name, email, phone: '', is_active: true, kind: 'store' }) });
        return res.status(200).json({ ok: true, accounts: await listHq() });
      }
      // hq_set_active
      const id = String(body.staff_id || ''); const active = !!body.active;
      if (!id) return res.status(400).json({ error: 'staff_id' });
      if (!active && id === String(t.sid)) return res.status(409).json({ error: '自分のアカウントは止められません(別の本部アカウントから操作してください)' });
      const rows = await sb(`staff?select=id,role,is_active,deleted_at&id=eq.${encodeURIComponent(id)}&limit=1`); const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || row.role !== 'super_admin' || row.deleted_at) return res.status(404).json({ error: '本部のアカウントが見つかりません' });
      if (!active) { const act = await sb(`staff?select=id&role=eq.super_admin&is_active=eq.true&deleted_at=is.null&limit=3`); if (!Array.isArray(act) || act.filter(x => String(x.id) !== id).length < 1) return res.status(409).json({ error: '有効な本部アカウントが無くなるため止められません' }); }
      await sb(`staff?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ is_active: active }) });
      return res.status(200).json({ ok: true, accounts: await listHq() });
    }
    // ---------------------------------------------------------------------------
    if (action === 'list') {
      const storeId = String(body.store_id || '');
      let q = `staff?select=${SAFE_COLS}&deleted_at=is.null&order=created_at`;
      if (isHq) { if (storeId) q += `&store_id=eq.${encodeURIComponent(storeId)}`; }
      else if (t.role === 'manager' && t.store_id) q += `&store_id=eq.${encodeURIComponent(t.store_id)}`;
      else return res.status(403).json({ error: '権限がありません' });
      const rows = await sb(q);
      return res.status(200).json({ staff: Array.isArray(rows) ? rows : [] });
    }

    if (action === 'create') {
      const store_id = String(body.store_id || '').trim();
      const username = String(body.username || '').trim();
      const password_hash = String(body.password_hash || '').trim();
      const role = String(body.role || 'manager');
      if (!isHq && !(t.role === 'manager' && t.store_id && t.store_id === store_id)) return res.status(403).json({ error: '権限がありません' });
      if (!isHq && role === 'super_admin') return res.status(403).json({ error: '本部アカウントは本部だけが作成できます' });
      if (!username || username.length < 4) return res.status(400).json({ error: 'ログインIDは4文字以上必要です' });
      if (!/^[0-9a-f]{64}$/.test(password_hash)) return res.status(400).json({ error: 'パスワードが不正です' });
      const dup = await sb(`staff?select=id&username=eq.${encodeURIComponent(username)}&limit=1`);
      if (Array.isArray(dup) && dup.length) return res.status(409).json({ error: 'このログインIDは既に使用されています' });
      const ins = await sb(`staff?select=${SAFE_COLS}`, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({
        store_id: store_id || null, username, password_hash: pwStore(password_hash), role,
        last_name: String(body.last_name || ''), first_name: String(body.first_name || ''), email: String(body.email || ''), phone: String(body.phone || ''),
      }) });
      return res.status(200).json({ staff: strip(Array.isArray(ins) ? ins[0] : ins) });
    }

    if (action === 'change_password') {
      const staffId = String(body.staff_id || '');
      const password_hash = String(body.password_hash || '').trim();
      if (!staffId || !/^[0-9a-f]{64}$/.test(password_hash)) return res.status(400).json({ error: '入力が不正です' });
      if (!isHq && t.sid !== staffId) return res.status(403).json({ error: '自分のパスワードだけ変更できます' });
      await sb(`staff?id=eq.${encodeURIComponent(staffId)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ password_hash: pwStore(password_hash) }) }); // ★ 2026-11-22 P1-6
      return res.status(200).json({ ok: true });
    }

    if (action === 'delete_store_staff') {
      const store_id = String(body.store_id || '').trim();
      if (!isHq) return res.status(403).json({ error: '権限がありません' });
      if (!store_id) return res.status(400).json({ error: 'store_id は必須です' });
      const del = await sb(`staff?store_id=eq.${encodeURIComponent(store_id)}&select=id`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
      return res.status(200).json({ ok: true, deleted: Array.isArray(del) ? del.length : 0 });
    }

    return res.status(400).json({ error: '不明な action です' });
  } catch (e) {
    return res.status(500).json({ error: '処理に失敗しました', detail: String((e && e.message) || e).slice(0, 200) });
  }
}
