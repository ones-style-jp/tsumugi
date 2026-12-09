// 2026-12-10 trial715: PIN を自分で決める(pin_set / pin_change)・使えない番号の決まり・店舗ごとの照合
//   ① 決まり(src/lib/pinRule.js): 0000・1234・誕生日に見える番号・西暦 などは使えない
//   ② 店舗と PIN: 別の店舗に同じ PIN の方がいても、その店舗の方としてだけ入る(pin_login / pin_verify / pin_change)
//   ③ 自分で決める: 本人のログインは今の PIN なしで(pin_set)・みんなで使う端末は今の PIN を入れて(pin_change)。同じ店舗で重なる番号は断る(別の店舗の番号とは重なってよい)
//   偽の Supabase で通す(本物へはつながない)。実行(repo の直下で): node scripts/chk_1210pin.mjs
import http from 'node:http'; import crypto from 'node:crypto';
const r = {};
const KEY = 'kensa-service-key';
const b64u = (x) => Buffer.from(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const H = (pin) => crypto.createHash('sha256').update('tsumugi_v1_pin:' + String(pin)).digest('hex');
const decoy = (sid, pin) => crypto.createHmac('sha256', 'tsumugi-pin-decoy|' + KEY).update(String(sid) + '|' + String(pin)).digest()[0] < 26;
const { pinWeakReason } = await import('../src/lib/pinRule.js');

// ---------- ① 決まり ----------
r.rule_weak = ['0000', '7777', '1234', '4321', '9012', '1212', '1122', '1221', '0412', '1231', '0101', '1985', '2001', '2580', '1357'].every(p => pinWeakReason(p) !== '');
r.rule_ok = ['7391', '4827', '5602', '8306', '1301', '0039', '6174'].every(p => pinWeakReason(p) === '');
r.rule_format = ['', '123', '12345', '12a4', null, undefined].every(p => pinWeakReason(p) !== '');
{ let n = 0; for (let i = 0; i < 10000; i++) if (!pinWeakReason(String(i).padStart(4, '0'))) n++; r.rule_enough_left = n > 8500; console.log('使える番号', n); }

// ---------- 偽の Supabase ----------
const secrets = {}; const staff = []; const patches = [];
const srv = http.createServer((q, s) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
  const u = new URL(q.url, 'http://x'); const body = ch.length ? JSON.parse(Buffer.concat(ch).toString() || 'null') : null; const sp = u.searchParams;
  const send = (code, j) => { s.writeHead(code, { 'Content-Type': 'application/json' }); s.end(j === undefined ? '' : JSON.stringify(j)); };
  const tbl = u.pathname.replace('/rest/v1/', '');
  if (tbl === 'app_secrets') { const key = (sp.get('key') || '').replace(/^eq\./, '');
    if (q.method === 'GET') return send(200, secrets[key] != null ? [{ value: secrets[key] }] : []);
    if (q.method === 'PATCH') { if (secrets[key] == null) return send(200, []); secrets[key] = body.value; return send(200, [{ key }]); }
    if (q.method === 'POST') { secrets[body.key] = body.value; return send(201); } }
  if (tbl === 'staff') {
    const match = (row) => { for (const [k, v] of sp.entries()) { if (['select', 'limit', 'order'].includes(k)) continue;
      if (v === 'is.null') { if (row[k] != null) return false; continue; }
      if (v.startsWith('eq.')) { const want = v.slice(3); const have = row[k]; if (want === 'true' || want === 'false') { if (String(have !== false) !== want && String(!!have) !== want) return false; continue; } if (String(have == null ? '' : have) !== want) return false; continue; }
      return false; } return true; };
    if (q.method === 'GET') { const lim = Number(sp.get('limit')) || 1000; return send(200, staff.filter(match).slice(0, lim).map(x => ({ ...x }))); }
    if (q.method === 'PATCH') { const hit = staff.filter(match); hit.forEach(x => Object.assign(x, body)); patches.push({ ids: hit.map(x => x.id), body }); return send(204); } }
  if (q.method === 'POST') return send(201); // ログインの記録など
  if (q.method === 'GET') return send(200, []);
  send(404, { message: 'nf ' + u.pathname });
}); });
await new Promise(ok => srv.listen(0, ok));
process.env.SUPABASE_URL = `http://127.0.0.1:${srv.address().port}`; process.env.SUPABASE_SERVICE_ROLE_KEY = KEY;
const { default: handler } = await import('../api/staff-auth.js');
const tokenOf = (o) => { const p = b64u(JSON.stringify({ exp: Date.now() + 3600e3, ...o })); return p + '.' + crypto.createHmac('sha256', 'tsumugi-staff-token|' + KEY).update(p).digest('hex'); };
const call = (body) => new Promise(ok => { const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(j) { ok({ code: this.code, j: j || {} }); }, end() { ok({ code: this.code, j: {} }); } }; handler({ method: 'POST', body, query: {}, headers: {} }, res); });
const guardReset = () => { delete secrets.guard_pin; };

// 使える番号(弱くない・その店舗で わざと使えなくした番号でない)を順に取り出す
const used = new Set(); const pick = (...sids) => { for (let i = 3000; i < 10000; i++) { const p = String(i).padStart(4, '0'); if (used.has(p) || pinWeakReason(p) || sids.some(sd => decoy(sd, p))) continue; used.add(p); return p; } throw new Error('no pin'); };
const pickDecoy = (sid) => { for (let i = 3000; i < 10000; i++) { const p = String(i).padStart(4, '0'); if (!used.has(p) && !pinWeakReason(p) && decoy(sid, p)) { used.add(p); return p; } } throw new Error('no decoy'); };
const P_SAME = pick('s1', 's2'), P_A2 = pick('s1', 's2'), P_B2 = pick('s1', 's2'), P_NEW = pick('s1', 's2'), P_NEW2 = pick('s1', 's2'), P_DECOY = pickDecoy('s1');
const row = (id, store, member, pin, extra) => ({ id, store_id: store, member_id: member, kind: 'person', role: 'staff', username: id, pin_hash: pin ? H(pin) : null, is_active: true, deleted_at: null, display_name: '検査 ' + id, ...(extra || {}) });
staff.push(row('a1', 's1', 'm1', P_SAME), row('a2', 's1', 'm2', P_A2), row('b1', 's2', 'm9', P_SAME), row('b2', 's2', 'm8', P_B2),
  { id: 'st1', store_id: 's1', member_id: null, kind: 'store', role: 'staff', username: 'store1', pin_hash: null, is_active: true, deleted_at: null },
  { id: 'st2', store_id: 's2', member_id: null, kind: 'store', role: 'staff', username: 'store2', pin_hash: null, is_active: true, deleted_at: null },
  row('mg1', 's1', 'm5', null, { role: 'manager' }));
const T1 = tokenOf({ sid: 'st1', role: 'staff', store_id: 's1' }), T2 = tokenOf({ sid: 'st2', role: 'staff', store_id: 's2' });
const TA1 = tokenOf({ sid: 'a1', role: 'staff', store_id: 's1' }), TMG = tokenOf({ sid: 'mg1', role: 'manager', store_id: 's1' });
const TSH = tokenOf({ sid: 'mg1', role: 'manager', store_id: 's1', shared: true }), THQ = tokenOf({ sid: 'hq', role: 'super_admin', store_id: null });

// ---------- ② 店舗と PIN ----------
{ const a = await call({ action: 'pin_login', token: T1, pin_hash: H(P_SAME) }), b = await call({ action: 'pin_login', token: T2, pin_hash: H(P_SAME) });
  r.store_same_pin_each_store = a.code === 200 && a.j.staff.member_id === 'm1' && a.j.staff.id === 'a1' && b.code === 200 && b.j.staff.member_id === 'm9' && b.j.staff.id === 'b1';
  r.store_no_hash_in_reply = !('pin_hash' in a.j.staff) && a.j.staff.has_pin === true; }
{ const a = await call({ action: 'pin_login', token: T2, pin_hash: H(P_A2) }); r.store_other_store_pin_refused = a.code === 401; guardReset(); }
{ const a = await call({ action: 'pin_verify', token: T1, member_id: 'm9', pin_hash: H(P_SAME) }); r.store_verify_other_store_member_refused = a.code === 401; guardReset(); }
{ const a = await call({ action: 'pin_verify', token: T1, store_id: 's2', member_id: 'm9', pin_hash: H(P_SAME) }); r.store_token_wins_over_body = a.code === 401; guardReset(); } // 店舗の証があるときは、送られてきた store_id を使わない
{ const a = await call({ action: 'pin_verify', token: T1, member_id: 'm1', pin_hash: H(P_SAME) }), b = await call({ action: 'pin_verify', token: T2, member_id: 'm9', pin_hash: H(P_SAME) }); r.store_verify_own = a.code === 200 && a.j.staff.id === 'a1' && b.code === 200 && b.j.staff.id === 'b1'; }

// ---------- ③ 自分で決める(本人のログイン) ----------
for (const [k, p] of [['0000', '0000'], ['1234', '1234'], ['birthday', '0412'], ['year', '1985'], ['pair', '1212']]) { const a = await call({ action: 'pin_set', token: TA1, pin_hash: H(p) }); r['set_refuse_' + k] = a.code === 400 && a.j.error === pinWeakReason(p) && staff.find(x => x.id === 'a1').pin_hash === H(P_SAME); }
{ const a = await call({ action: 'pin_set', token: TA1, pin_hash: 'zz' }); r.set_refuse_format = a.code === 400; }
{ const a = await call({ action: 'pin_set', token: TA1, pin_hash: H(P_A2) }), d = await call({ action: 'pin_set', token: TA1, pin_hash: H(P_DECOY) });
  r.set_refuse_taken_same_store = a.code === 409 && a.j.error === 'この番号は使えません。別の番号にしてください';
  r.set_refuse_decoy_same_words = d.code === 409 && d.j.error === a.j.error; } // 重なったときと、わざと使えなくした番号とで、返事が同じ(見分けられない)
for (const [k, tk] of [['shared', TSH], ['store', T1], ['hq', THQ]]) { const a = await call({ action: 'pin_set', token: tk, pin_hash: H(P_NEW) }); r['set_refuse_token_' + k] = a.code === 403; }
{ const a = await call({ action: 'pin_set', token: '', pin_hash: H(P_NEW) }); r.set_needs_login = a.code === 401; }
r.set_nothing_changed_yet = patches.length === 0;
{ const a = await call({ action: 'pin_set', token: TA1, pin_hash: H(P_B2) }); r.set_other_store_number_ok = a.code === 200 && staff.find(x => x.id === 'a1').pin_hash === H(P_B2) && staff.find(x => x.id === 'b2').pin_hash === H(P_B2); } // 別の店舗の方と同じ番号は決められる
{ const a = await call({ action: 'pin_login', token: T1, pin_hash: H(P_B2) }), b = await call({ action: 'pin_login', token: T2, pin_hash: H(P_B2) }), c = await call({ action: 'pin_login', token: T2, pin_hash: H(P_SAME) });
  r.set_then_each_store = a.code === 200 && a.j.staff.id === 'a1' && b.code === 200 && b.j.staff.id === 'b2' && c.code === 200 && c.j.staff.id === 'b1'; }
{ const a = await call({ action: 'pin_login', token: T1, pin_hash: H(P_SAME) }); r.set_old_pin_dead = a.code === 401; guardReset(); }
r.set_only_own_row = patches.length === 1 && patches[0].ids.join() === 'a1' && Object.keys(patches[0].body).join() === 'pin_hash' && /^[0-9a-f]{64}$/.test(patches[0].body.pin_hash);

// ---------- ③ 自分で決める(みんなで使う端末・今の PIN を入れる) ----------
patches.length = 0;
{ const a = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_NEW2), pin_hash: H(P_NEW) }); r.change_wrong_old = a.code === 401 && a.j.old_ng === true && patches.length === 0; guardReset(); }
{ const a = await call({ action: 'pin_change', token: T2, member_id: 'm2', old_pin_hash: H(P_A2), pin_hash: H(P_NEW) }); r.change_other_store_refused = a.code === 401 && patches.length === 0; guardReset(); }
{ const a = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_A2), pin_hash: H('0000') }); r.change_weak = a.code === 400 && a.j.error === pinWeakReason('0000') && patches.length === 0; }
{ const a = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_A2), pin_hash: H(P_B2) }); r.change_taken = a.code === 409 && patches.length === 0; } // a1 が上で決めた番号
{ const a = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_A2), pin_hash: H(P_NEW) }); r.change_ok = a.code === 200 && staff.find(x => x.id === 'a2').pin_hash === H(P_NEW) && patches.length === 1 && patches[0].ids.join() === 'a2'; }
{ const a = await call({ action: 'pin_login', token: T1, pin_hash: H(P_NEW) }); r.change_then_login = a.code === 200 && a.j.staff.id === 'a2'; }
{ const a = await call({ action: 'pin_change', token: '', member_id: 'm2', old_pin_hash: H(P_NEW), pin_hash: H(P_NEW2) }); r.change_needs_login = a.code === 401; }
// 今の PIN の間違いが続くと止まる(総当たりで人の PIN を変えさせない)
{ let last = null; for (let i = 0; i < 5; i++) last = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_NEW2), pin_hash: H(P_NEW2) });
  const after = await call({ action: 'pin_change', token: T1, member_id: 'm2', old_pin_hash: H(P_NEW), pin_hash: H(P_NEW2) });
  r.change_guard_locks = last.code === 401 && after.code === 429 && staff.find(x => x.id === 'a2').pin_hash === H(P_NEW); guardReset(); }

// ---------- つむぎが作る PIN(管理者の「PIN を作り直す」)も同じ決まり ----------
{ let ok = true; for (let i = 0; i < 12; i++) { const a = await call({ action: 'pin_reset', token: TMG, staff_id: 'a2' }); if (a.code !== 200 || pinWeakReason(a.j.pin) !== '' || staff.find(x => x.id === 'a2').pin_hash !== H(a.j.pin)) ok = false; } r.reset_follows_rule = ok; }

srv.close();
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
process.exit(bad.length ? 1 : 0);
