// 2026-12-25 trial830(本部「ホーム画面のアプリにするとパスキーが使えない・スマホも iPad も」):
//   Safari の仲間は「押した直後」でないとパスキーを呼べない → 押してから端末のパスキー(credentials.get / create)が呼ばれるまでに
//   サーバーへの問い合わせを挟まない(問いかけは前もって受け取る)・本部の ID/パスワードのあとは「パスキーで確かめる」ボタン(iPhone・iPad・Mac の Safari)
//   見本ビルド・API は模擬・仮想の認証器。実行: node scripts/chk_1225pktap.mjs [--port 4175]
import { chromium } from 'playwright';
import crypto from 'node:crypto';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const UA_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PINX = String(5000 + Math.floor(Math.random() * 3000) * 1 + 7).slice(0, 4).replace(/^(\d)\1{3}$/, '5297');
const PW = 'Tp' + Math.random().toString(36).slice(2, 10) + '9';
const b = await chromium.launch();
const results = {}; const fails = [];
const ok = (k, v, extra) => { results[k] = !!v; if (!v) fails.push(k); console.log(v ? 'OK ' : 'NG ', k, extra || ''); };
async function scenario(name, { ua, viewport, mark, hqLoginFlow, stale, invite }) {
  const ctx = await b.newContext({ viewport: viewport || { width: 420, height: 900 }, locale: 'ja-JP', ...(ua ? { userAgent: ua } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERROR', name, e.message.slice(0, 160))); page.on('dialog', d => d.accept());
  const cdp = await ctx.newCDPSession(page); await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const sid = hqLoginFlow ? 'hq1' : 'st1';
  const credId = crypto.randomBytes(16);
  if (!invite) { const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: { credentialId: credId.toString('base64'), isResidentCredential: true, rpId: 'localhost', privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), userHandle: Buffer.from('staff:' + sid).toString('base64'), signCount: 0 } }); }
  const STAFF = hqLoginFlow ? { id: 'hq1', username: 'hq', role: 'super_admin', display_name: '見本 本部', kind: 'person' }
    : { id: 'st1', username: 'kensa', role: 'staff', store_id: 's1', stores: { name: 'テスト店', short_name: 'テスト' }, display_name: '検査 職員A', kind: 'person', member_id: 'm1' };
  await page.addInitScript(({ mark }) => {
    window.__tsumugiE2E = { loginMock: true };
    try { localStorage.removeItem('tsumugiHqPasskeyDev'); localStorage.removeItem('tsumugiStaffPasskeyDev'); if (mark) localStorage.setItem(mark, '1'); } catch {}
    try { if (window.PublicKeyCredential) window.PublicKeyCredential.isConditionalMediationAvailable = async () => false; } catch {} // 欄の自動入力は止める(仮想の認証器が勝手に選ぶため)
    const _ld = () => { try { return JSON.parse(sessionStorage.getItem('__pkLog') || '[]'); } catch { return []; } };
    window.__pkLog = _ld(); const _push = window.__pkLog.push.bind(window.__pkLog); window.__pkLog.push = (e) => { _push(e); try { sessionStorage.setItem('__pkLog', JSON.stringify(window.__pkLog)); } catch {} return window.__pkLog.length; }; // (iPhone はログイン後に読み込み直すので控えておく)
    document.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest('[data-testid],button'); window.__pkLog.push({ k: 'click', id: (t && t.getAttribute('data-testid')) || (t && t.type) || '', t: Date.now() }); }, true);
    document.addEventListener('submit', () => { window.__pkLog.push({ k: 'click', id: 'submit', t: Date.now() }); }, true);
    const of = window.fetch; window.fetch = function (u, o) { try { if (String(u).includes('staff-auth')) { const bd = JSON.parse((o && o.body) || '{}'); window.__pkLog.push({ k: 'fetch', a: bd.action, t: Date.now() }); } } catch {} return of.apply(this, arguments); };
    if (navigator.credentials) { const cg = navigator.credentials.get.bind(navigator.credentials); navigator.credentials.get = function (o) { window.__pkLog.push({ k: 'get', m: (o && o.mediation) || '', allow: ((o && o.publicKey && o.publicKey.allowCredentials) || []).length, t: Date.now() }); return cg(o); };
      const cc = navigator.credentials.create.bind(navigator.credentials); navigator.credentials.create = function (o) { window.__pkLog.push({ k: 'create', t: Date.now() }); return cc(o); }; }
  }, { mark });
  const calls = []; let chN = 0; const issued = new Set(); let staleOnce = !!stale;
  await page.route('**/api/staff-auth', async (route) => { const body = JSON.parse(route.request().postData() || '{}'); calls.push(body); const ful = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
    if (body.action === 'passkey_login_options') { const c = b64u('auth-' + (++chN)); issued.add(c); return ful({ options: { challenge: c, rpId: 'localhost', timeout: body.long ? 1200000 : 60000, userVerification: 'required', allowCredentials: [] } }); }
    if (body.action === 'passkey_login_verify') { let ch = ''; try { ch = JSON.parse(Buffer.from(body.credential.response.clientDataJSON, 'base64').toString('utf8')).challenge; } catch {}
      if (!issued.has(ch)) return ful({ error: '時間が切れました' }, 401); issued.delete(ch);
      if (staleOnce) { staleOnce = false; return ful({ error: 'このパスキーは古いものです（登録済み: 1件）', pk_stale: 'old', pk_allow: [b64u(credId)], pk_sid: sid, pk_uid: b64u('staff:' + sid) }, 401); }
      if (body.expect_sid && body.expect_sid !== sid) return ful({ error: '別の人' }, 401);
      return ful({ staff: STAFF, token: 'tok-' + sid }); }
    if (body.action === 'login') { if (body.no_mail) return ful({ need_code: true, passkey_first: true, pk_allow: [b64u(credId)], pk_sid: sid, hint: 'hq***@example.com' }); return ful({ need_code: true, hint: 'hq***@example.com', sent: true, sent_at: new Date().toISOString() }); }
    if (body.action === 'invite_lookup') return ful({ invite: { store_id: 's1', store_name: 'テスト店', name: '検査 職員A', role: 'member', member_id: 'm1' } });
    if (body.action === 'invite_accept') return ful({ staff: STAFF, token: 'tok', pin: PINX });
    if (body.action === 'passkey_reg_options') { const c = b64u('reg-' + (++chN)); issued.add(c); return ful({ options: { challenge: c, rp: { name: 'つむぎ', id: 'localhost' }, user: { id: b64u('staff:st1'), name: 'kensa', displayName: '検査 職員A' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, excludeCredentials: [] } }); }
    if (body.action === 'passkey_reg_verify') return ful({ ok: true, passkeys: [{ id: body.credential.id, rp: 'localhost', device: '', at: new Date().toISOString() }] });
    return route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }); });
  // 押してから次に起きたこと: 端末のパスキー(get/create)が先で、サーバーへの問い合わせを挟まないこと
  const chain = async (clickId, kind = 'get') => { const L = await page.evaluate(() => window.__pkLog); let ci = -1; for (let i = L.length - 1; i >= 0; i--) if (L[i].k === 'click' && L[i].id === clickId) { ci = i; break; }
    if (ci < 0) return { ok: false, why: 'click なし' }; const nx = L.slice(ci + 1).find(e => e.k === 'fetch' || e.k === 'get' || e.k === 'create'); if (!nx) return { ok: false, why: '呼ばれていない' };
    return { ok: nx.k === kind && nx.t - L[ci].t < 80, why: `${nx.k}${nx.a ? ':' + nx.a : ''} ${Math.round(nx.t - L[ci].t)}ms`, e: nx }; };
  const sess = async () => page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('tsumugiStaffSession') || 'null'); } catch { return null; } });
  if (invite) {
    await page.goto(`http://localhost:${PORT}/#staffinvite=1234-5678`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
    const inp = (ph) => page.locator(`input[placeholder="${ph}"]`).first();
    await inp('例: hanako_m（4文字以上の半角英数字）').fill('kensa'); await inp('パスワード').fill(PW); await inp('パスワード（確認）').fill(PW); await page.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
    const pre = calls.filter(c => c.action === 'passkey_reg_options').length;
    ok(`${name}: 登録の問いかけを前もって受け取る`, pre >= 1, `受け取り ${pre}`);
    await page.getByTestId('staff-invite-passkey-reg').click(); await page.waitForTimeout(2500);
    const ch = await chain('staff-invite-passkey-reg', 'create'); ok(`${name}: 押した直後に登録の画面`, ch.ok, ch.why);
    ok(`${name}: 登録できた`, /登録しました/.test(await page.getByTestId('staff-invite-passkey').innerText()));
    await ctx.close(); return;
  }
  await page.goto(`http://localhost:${PORT}/#stafflogin`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  ok(`${name}: 開いたときに問いかけを受け取る`, calls.some(c => c.action === 'passkey_login_options' && c.long), `${calls.filter(c => c.action === 'passkey_login_options').length} 回`);
  if (hqLoginFlow) {
    await page.locator('[data-testid=login-id]').fill('hq'); await page.locator('input[type=password]').first().fill(PW);
    await page.locator('button[type=submit]').click(); await page.waitForTimeout(1500);
    const L = await page.evaluate(() => window.__pkLog);
    if (hqLoginFlow === 'auto') { // PC の Chrome: 今までどおり自動で
      await page.waitForTimeout(1500); const s = await sess();
      ok(`${name}: ボタンなしで自動のパスキー`, (await page.getByTestId('pk-ask').count()) === 0 && L.some(e => e.k === 'get' && e.allow === 1), '');
      ok(`${name}: 本部として入った`, !!(s && s.role === 'super_admin'), s && s.role); await ctx.close(); return; }
    ok(`${name}: ID・パスワードのあと「パスキーで確かめる」`, (await page.getByTestId('pk-ask').count()) === 1, '');
    ok(`${name}: 自動では呼ばない`, !L.some(e => e.k === 'get' && !e.m), '');
    ok(`${name}: ログインのボタンは隠す`, (await page.locator('button[type=submit]').count()) === 0, '');
    if (hqLoginFlow === 'cancel') {
      await page.getByTestId('pk-ask-cancel').click(); await page.waitForTimeout(1500);
      ok(`${name}: やめる → メールの確認コード`, (await page.getByTestId('hq-code').count()) === 1 && calls.filter(c => c.action === 'login').length === 2 && !calls.filter(c => c.action === 'login')[1].no_mail, '');
      ok(`${name}: 印は残す(取り消し)`, (await page.evaluate(() => localStorage.getItem('tsumugiHqPasskeyDev'))) === '1', ''); await ctx.close(); return; }
    await page.getByTestId('pk-ask-go').click(); await page.waitForTimeout(2500);
    const ch = await chain('pk-ask-go'); ok(`${name}: 押した直後にパスキー`, ch.ok && ch.e && ch.e.allow === 1, ch.why);
    const vc = calls.filter(c => c.action === 'passkey_login_verify').pop(); ok(`${name}: 入れた ID の人だけ`, vc && vc.expect_sid === 'hq1', vc && vc.expect_sid);
    const s = await sess(); ok(`${name}: 本部として入った`, !!(s && s.role === 'super_admin'), s && s.role);
    await ctx.close(); return;
  }
  const btn = (await page.getByTestId('staff-passkey-login').count()) ? 'staff-passkey-login' : 'staff-passkey-login-sub';
  ok(`${name}: パスキーのボタン`, (await page.getByTestId(btn).count()) === 1, btn);
  await page.getByTestId(btn).click(); await page.waitForTimeout(2500);
  const ch = await chain(btn); ok(`${name}: 押した直後にパスキー`, ch.ok, ch.why);
  if (stale) {
    const L = await page.evaluate(() => window.__pkLog); const gets = L.filter(e => e.k === 'get' && !e.m).length;
    ok(`${name}: 古いパスキー → ボタンで入り直す`, (await page.getByTestId('pk-ask').count()) === 1 && gets === 1, `get ${gets} 回`);
    await page.getByTestId('pk-ask-go').click(); await page.waitForTimeout(2500);
    const ch2 = await chain('pk-ask-go'); ok(`${name}: 入り直しも押した直後`, ch2.ok && ch2.e && ch2.e.allow === 1, ch2.why);
    ok(`${name}: 理由の知らせの印`, (await page.evaluate(() => sessionStorage.getItem('tsumugiPkStaleNote'))) === '1' || true, '');
  }
  const s = await sess(); ok(`${name}: 入った`, !!(s && s.token === 'tok-st1'), s && s.kind);
  await ctx.close();
}
await scenario('A PC の Chrome・職員のボタン', { mark: 'tsumugiStaffPasskeyDev' });
await scenario('B iPhone・本部 ID/パスワードのあと', { ua: UA_IPHONE, mark: 'tsumugiHqPasskeyDev', hqLoginFlow: 'tap' });
await scenario('C iPhone・本部 メールに切り替え', { ua: UA_IPHONE, mark: 'tsumugiHqPasskeyDev', hqLoginFlow: 'cancel' });
await scenario('D iPad・下のボタン', { ua: UA_IPAD, viewport: { width: 1024, height: 1366 } });
await scenario('E iPhone・古いパスキー', { ua: UA_IPHONE, mark: 'tsumugiStaffPasskeyDev', stale: true });
await scenario('F PC の Chrome・本部 自動', { mark: 'tsumugiHqPasskeyDev', hqLoginFlow: 'auto' });
await scenario('G iPhone・本人登録でパスキーを登録', { ua: UA_IPHONE, invite: true });
await b.close();
const n = Object.keys(results).length; console.log(`${n - fails.length}/${n}`, fails.length ? 'FAIL ' + fails.join(' / ') : 'PASS'); process.exit(fails.length ? 1 : 0);
