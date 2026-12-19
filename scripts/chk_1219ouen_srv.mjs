// 2026-12-19 trial784: 応援の方の期限つき PIN(サーバー側 api/staff-auth.js の ouen_pin_issue / ouen_pin_list / ouen_pin_revoke と、PIN の照合での期限の確かめ)
//   ① 出せるのは 管理者のログインと本部だけ(ほかの店舗の管理者・ふつうの職員は断る)
//   ② 期間中は同じ番号(もう一度出しても・期限を変えても)・出し直すと番号が変わり 前の番号は使えない
//   ③ その店舗の PIN としてだけ入れる・期限を過ぎると入れない(行も止める)・過ぎたあとに出し直せば また入れる・止めると入れない
//   ④ 断るもの: 過ぎた日・93 日より先・名前なし・ご自身のログインがある方・控えが読めないとき(読めないときは 書かない・止めない)
//   偽の Supabase で通す(本物へはつながない)。日付は Date.now をずらして進める。実行(repo の直下で): node scripts/chk_1219ouen_srv.mjs
import http from 'node:http'; import crypto from 'node:crypto';
const r = {};
const KEY = 'kensa-service-key';
const b64u = (x) => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const H = (pin) => crypto.createHash('sha256').update('tsumugi_v1_pin:' + String(pin)).digest('hex');
const realNow = Date.now.bind(Date); let shift = 0; Date.now = () => realNow() + shift;
const day = (add) => new Date(Date.now() + 9 * 3600e3 + add * 86400e3).toISOString().slice(0, 10);

const secrets = {}; const staff = []; let seq = 0; let secretsDown = false;
const srv = http.createServer((q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
  const u = new URL(q.url, 'http://x'); const body = ch.length ? JSON.parse(Buffer.concat(ch).toString() || 'null') : null; const sp = u.searchParams;
  const send = (code, j) => { s.writeHead(code, { 'Content-Type': 'application/json' }); s.end(j === undefined ? '' : JSON.stringify(j)); };
  const tbl = u.pathname.replace('/rest/v1/', '');
  if (tbl === 'app_secrets') { const key = (sp.get('key') || '').replace(/^eq\./, '');
    if (secretsDown) return send(500, { message: 'down' });
    if (q.method === 'GET') return send(200, secrets[key] != null ? [{ value: secrets[key] }] : []);
    if (q.method === 'PATCH') { if (secrets[key] == null) return send(200, []); secrets[key] = body.value; return send(200, [{ key }]); }
    if (q.method === 'POST') { secrets[body.key] = body.value; return send(201); } }
  if (tbl === 'staff') {
    const match = (row) => { for (const [k, v] of sp.entries()) { if (['select', 'limit', 'order'].includes(k)) continue;
      if (v === 'is.null') { if (row[k] != null) return false; continue; }
      if (v.startsWith('eq.')) { const want = v.slice(3); const have = row[k]; if (want === 'true' || want === 'false') { if (String(have !== false) !== want && String(!!have) !== want) return false; continue; } if (String(have == null ? '' : have) !== want) return false; continue; }
      return false; } return true; };
    if (q.method === 'GET') { const lim = Number(sp.get('limit')) || 1000; return send(200, staff.filter(match).slice(0, lim).map(x => ({ ...x }))); }
    if (q.method === 'PATCH') { staff.filter(match).forEach(x => Object.assign(x, body)); return send(204); }
    if (q.method === 'POST') { const row = { id: 'new' + (++seq), deleted_at: null, display_name: `${body.last_name || ''} ${body.first_name || ''}`.trim(), ...body }; staff.push(row); return send(201, [{ ...row }]); } }
  if (q.method === 'POST') return send(201);
  if (q.method === 'GET') return send(200, []);
  send(404, { message: 'nf ' + u.pathname });
}); });
await new Promise(ok => srv.listen(0, ok));
process.env.SUPABASE_URL = `http://127.0.0.1:${srv.address().port}`; process.env.SUPABASE_SERVICE_ROLE_KEY = KEY;
const { default: handler } = await import('../api/staff-auth.js');
const tokenOf = (o) => { const p = b64u(JSON.stringify({ exp: realNow() + 400 * 86400e3, ...o })); return p + '.' + crypto.createHmac('sha256', 'tsumugi-staff-token|' + KEY).update(p).digest('hex'); };
const call = (body) => new Promise(ok => { const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(j) { ok({ code: this.code, j: j || {} }); }, end() { ok({ code: this.code, j: {} }); } }; handler({ method: 'POST', body, query: {}, headers: {} }, res); });
const guardReset = () => { delete secrets.guard_pin; };
const kv = () => JSON.parse(secrets.ouen_pin_s1 || '{}');

staff.push({ id: 'st1', store_id: 's1', member_id: null, kind: 'store', role: 'manager', username: 'store1', pin_hash: null, is_active: true, deleted_at: null },
  { id: 'st2', store_id: 's2', member_id: null, kind: 'store', role: 'manager', username: 'store2', pin_hash: null, is_active: true, deleted_at: null },
  { id: 'a1', store_id: 's1', member_id: 'mOwn', kind: 'person', role: 'staff', username: 'kensa.own', pin_hash: H('7391'), is_active: true, deleted_at: null, display_name: '検査 自前' });
const TM1 = tokenOf({ sid: 'st1', role: 'manager', store_id: 's1' }), TM2 = tokenOf({ sid: 'st2', role: 'manager', store_id: 's2' });
const TST = tokenOf({ sid: 'a1', role: 'staff', store_id: 's1' }), THQ = tokenOf({ sid: 'hq', role: 'super_admin', store_id: null });
const issue = (token, o) => call({ action: 'ouen_pin_issue', token, store_id: 's1', member_id: 'dsX', name: '検査 応援', until: day(3), ...o });
const login = (token, pin, sid) => call({ action: 'pin_login', token, store_id: sid || 's1', pin_hash: H(pin) });

// ① 権限
r.staff_token_refused = (await issue(TST)).code === 403 && (await call({ action: 'ouen_pin_list', token: TST, store_id: 's1' })).code === 403;
r.other_store_manager_refused = (await issue(TM2)).code === 403 && (await call({ action: 'ouen_pin_list', token: TM2, store_id: 's1' })).code === 403 && (await call({ action: 'ouen_pin_revoke', token: TM2, store_id: 's1', member_id: 'dsX' })).code === 403;
r.nothing_written_yet = !secrets.ouen_pin_s1 && !staff.some(x => /^ouen\./.test(x.username));
// ② 出す・同じ番号
const i1 = await issue(TM1); const PIN1 = i1.j.pin;
r.issue_ok = i1.code === 200 && /^\d{4}$/.test(PIN1) && i1.j.until === day(3);
const orow = () => staff.find(x => /^ouen\./.test(x.username));
r.row_made = !!orow() && orow().kind === 'person' && orow().role === 'staff' && orow().member_id === 'dsX' && orow().store_id === 's1' && orow().pin_hash === H(PIN1) && /^scrypt\$/.test(orow().password_hash) && !orow().email;
r.kv_holds_pin = kv().dsX && kv().dsX.pin === PIN1 && kv().dsX.until === day(3) && kv().dsX.staff_id === orow().id;
const i2 = await issue(TM1); r.same_pin_again = i2.code === 200 && i2.j.pin === PIN1 && staff.filter(x => /^ouen\./.test(x.username)).length === 1;
const i3 = await issue(TM1, { until: day(6) }); r.extend_keeps_pin = i3.code === 200 && i3.j.pin === PIN1 && kv().dsX.until === day(6) && orow().pin_hash === H(PIN1);
await issue(TM1, { until: day(3) });
const l1 = await call({ action: 'ouen_pin_list', token: TM1, store_id: 's1' }); r.list_manager = l1.code === 200 && l1.j.pins.length === 1 && l1.j.pins[0].member_id === 'dsX' && l1.j.pins[0].pin === PIN1 && l1.j.pins[0].until === day(3);
const l2 = await call({ action: 'ouen_pin_list', token: THQ, store_id: 's1' }); r.list_hq = l2.code === 200 && l2.j.pins.length === 1 && l2.j.pins[0].pin === PIN1;
// ③ 入れる(その店舗だけ)
guardReset(); const g1 = await login(TM1, PIN1); r.pin_login_ok = g1.code === 200 && g1.j.staff && g1.j.staff.member_id === 'dsX' && g1.j.staff.pin_hash === undefined && g1.j.staff.password_hash === undefined;
const v1 = await call({ action: 'pin_verify', token: TM1, store_id: 's1', member_id: 'dsX', pin_hash: H(PIN1) }); r.pin_verify_ok = v1.code === 200;
guardReset(); r.other_store_cannot = (await login(TM2, PIN1, 's2')).code === 401; guardReset();
const ms = await call({ action: 'members_status', token: TM1, store_id: 's1' }); const acc = (ms.j.accounts || []).find(a => a.member_id === 'dsX');
r.members_status_flag = !!acc && acc.ouen === true && acc.has_pin === true && acc.is_active === true && (ms.j.accounts || []).find(a => a.member_id === 'mOwn').ouen === undefined;
// 出し直す
const i4 = await issue(TM1, { renew: true }); const PIN2 = i4.j.pin;
r.renew_new_pin = i4.code === 200 && /^\d{4}$/.test(PIN2) && PIN2 !== PIN1 && kv().dsX.pin === PIN2 && staff.filter(x => /^ouen\./.test(x.username)).length === 1;
guardReset(); r.old_pin_dead = (await login(TM1, PIN1)).code === 401; guardReset(); r.new_pin_works = (await login(TM1, PIN2)).code === 200;
// 管理者の「PIN を作り直す」(ふつうの従業員用)は 応援用の行には使わせない
r.pin_reset_refused = (await call({ action: 'pin_reset', token: TM1, staff_id: orow().id })).code === 409 && orow().pin_hash === H(PIN2);
// ④ 断るもの
r.past_refused = (await issue(TM1, { member_id: 'dsY', until: day(-1) })).code === 400;
r.too_far_refused = (await issue(TM1, { member_id: 'dsY', until: day(94) })).code === 400 && (await issue(TM1, { member_id: 'dsY', until: day(93) })).code === 200;
r.noname_refused = (await issue(TM1, { member_id: 'dsZ', name: '' })).code === 400 && (await issue(TM1, { member_id: 'dsZ', until: '12/25' })).code === 400 && !kv().dsZ;
const io = await issue(TM1, { member_id: 'mOwn', name: '検査 自前' }); r.own_login_refused = io.code === 409 && io.j.own === true && !kv().mOwn && staff.find(x => x.id === 'a1').pin_hash === H('7391');
r.pins_unique_in_store = new Set(staff.filter(x => x.store_id === 's1' && x.pin_hash).map(x => x.pin_hash)).size === staff.filter(x => x.store_id === 's1' && x.pin_hash).length;
// 控えが読めないとき: 出さない・入れない・行は止めない
secretsDown = true;
r.kv_down_issue_503 = (await issue(TM1)).code === 503;
const gd = await login(TM1, PIN2); r.kv_down_login_503_keeps_row = gd.code === 503 && orow().is_active === true && orow().pin_hash === H(PIN2);
secretsDown = false; guardReset();
// 期限: 最後の日は入れる・次の日は入れない
shift = 3 * 86400e3; guardReset(); r.last_day_ok = (await login(TM1, PIN2)).code === 200;
shift = 4 * 86400e3; guardReset(); const ge = await login(TM1, PIN2);
r.expired_refused = ge.code === 401 && ge.j.ouen_expired === true && /期限/.test(ge.j.error || '') && orow().is_active === false && orow().pin_hash === null;
guardReset(); const ms2 = await call({ action: 'members_status', token: TM1, store_id: 's1' }); const acc2 = (ms2.j.accounts || []).find(a => a.member_id === 'dsX'); r.expired_status_no_pin = !!acc2 && acc2.has_pin === false && acc2.is_active === false;
const l3 = await call({ action: 'ouen_pin_list', token: TM1, store_id: 's1' }); r.expired_pruned = l3.code === 200 && !l3.j.pins.some(p => p.member_id === 'dsX') && !kv().dsX;
// 過ぎたあとに出し直す → 同じ行で また入れる
const i5 = await issue(TM1, { until: day(2) }); const PIN3 = i5.j.pin; const again = staff.filter(x => /^ouen\./.test(x.username) && x.member_id === 'dsX');
r.reissue_after_expiry = i5.code === 200 && /^\d{4}$/.test(PIN3) && again.length === 1 && again[0].is_active === true && again[0].pin_hash === H(PIN3);
guardReset(); r.reissue_login_ok = (await login(TM1, PIN3)).code === 200;
// 止める
const rv = await call({ action: 'ouen_pin_revoke', token: TM1, store_id: 's1', member_id: 'dsX' }); guardReset();
r.revoke_stops = rv.code === 200 && !kv().dsX && (await login(TM1, PIN3)).code === 401 && again[0].is_active === false;
guardReset(); r.own_pin_unaffected = (await login(TM1, '7391')).code === 200;

console.log(r); const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'ALL PASS'); srv.close(); process.exit(bad.length ? 1 : 0);
