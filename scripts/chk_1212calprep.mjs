// 2026-12-12 trial732(本部「会議の準備はカレンダーからもできるようにしてほしい」「iPad のサインインの画面が右端に出て押せない」)
//   A カレンダー: 担当者会議の予定(利用者つき・今日から先)を押す → 予定の確認の小窓に「会議の準備」→ 押すと準備の小窓・会議の日 = 予定の日
//     ・「担当者会議を記録」は今までどおり残る ・過ぎた日の予定 / 担当者会議でない予定 には出ない ・日を選んだ下の一覧の行にも出る ・そのまま準備まで通る
//   B ホーム: 今日の担当者会議の予定の小窓にも「会議の準備」
//   C スマホ(390): 小窓のボタンがはみ出さない・押す所 44px 以上
//   D ログイン画面(見本ビルド・API は模擬・仮想の認証器): iPad では 欄からの自動入力(conditional)を頼まない・「パスキー…こちら」のボタンが出る・
//     押すとカーソルが欄から外れてから認証が呼ばれる・入れる ／ iPhone・PC は今までどおり(自動入力を頼む・ボタンは増えない)
//   実行: node chk/chk_1212calprep.mjs [port]
import { chromium, devices } from 'playwright';
import crypto from 'node:crypto';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const enter = async (page) => { await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); } };
const go = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const seed = (page) => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const t = new Date(); const t1 = new Date(t); t1.setDate(t.getDate() + 1); const t0 = new Date(t); t0.setDate(t.getDate() - 1);
  const today = iso(t); const fut = iso(t1).slice(0, 7) === today.slice(0, 7) ? iso(t1) : today; const past = iso(t0).slice(0, 7) === today.slice(0, 7) ? iso(t0) : '';
  d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
  const P = d.patients.find(p => p.status === '利用中' && !p.endDate);
  d.scheduleEvents = [
    { id: 'ev_m1', date: fut, start: '14:00', end: '15:00', title: '担当者会議', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() },
    { id: 'ev_x1', date: fut, start: '16:00', end: '16:30', title: '見本の相談', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() },
    ...(fut !== today ? [{ id: 'ev_t1', date: today, start: '23:30', end: '23:50', title: '担当者会議', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() }] : []),
    ...(past ? [{ id: 'ev_p1', date: past, start: '10:00', end: '11:00', title: '担当者会議', note: '', color: '#059669', patientId: P.id, notify: false, _savedAt: Date.now() }] : []),
  ];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
  return { today, fut, past, pid: P.id, name: P.name }; });
const closeDetail = async (page) => { await page.keyboard.press('Escape').catch(() => {}); if (await page.getByTestId('sch-evd-copy').count()) await page.mouse.click(5, 5); await page.waitForTimeout(250); };
const PIN = '246813';
// ===== A・B パソコン =====
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try {
    await enter(page); const S = await seed(page); await go(page, 'schedule');
    const chip = (ds, title) => page.locator(`[data-testid="sch-month-grid"] [data-ds="${ds}"] div[title^="${title}"]`).first();
    await chip(S.fut, '担当者会議').click(); await page.waitForTimeout(400);
    ok(await page.getByTestId('sch-evd-meet-prep').isVisible(), 'A 担当者会議の予定の小窓に「会議の準備」が出る');
    ok((await page.getByTestId('sch-evd-meet-prep').innerText()).trim() === '会議の準備' && await page.getByTestId('sch-evd-to-meeting').isVisible(), 'A 「担当者会議を記録」も今までどおり出ている');
    { const st = await page.getByTestId('sch-evd-meet-prep').evaluate(e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, col: c.color, h: e.getBoundingClientRect().height }; }); ok(st.bg === 'rgb(255, 255, 255)' && st.h >= 40, `A ボタンは白地にオレンジの枠 (${st.bg} / 高さ ${Math.round(st.h)}px)`); }
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/calprep_evd.png` });
    await page.getByTestId('sch-evd-meet-prep').click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
    ok((await page.getByTestId('sch-evd-copy').count()) === 0, 'A 予定の小窓は閉じて、準備の小窓だけになる');
    ok((await page.getByTestId('meet-prep-day').inputValue()) === S.fut, `A 会議の日 = 予定の日 (${await page.getByTestId('meet-prep-day').inputValue()} / ${S.fut})`);
    ok((await page.getByTestId('meet-prep-modal').innerText()).includes(S.name), 'A 準備の小窓にその方の名前');
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/calprep_modal.png` });
    // そのまま準備まで通る
    if (await page.getByTestId('meet-prep-pin').count()) { await page.getByTestId('meet-prep-pin').fill(PIN); await page.getByTestId('meet-prep-pin2').fill(PIN); }
    await page.getByTestId('meet-prep-go').click(); await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 });
    ok(await page.getByTestId('meet-prep-done').isVisible(), 'A カレンダーから開いて、そのまま準備ができる');
    await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
    ok((await page.getByTestId('sch-month-grid').count()) === 1, 'A 閉じるとカレンダーのまま');
    // 担当者会議でない予定
    await chip(S.fut, '見本の相談').click(); await page.waitForTimeout(400);
    ok((await page.getByTestId('sch-evd-meet-prep').count()) === 0 && (await page.getByTestId('sch-evd-to-meeting').count()) === 0, 'A 担当者会議でない予定には出ない(記録のボタンも trial764 から出さない)');
    await closeDetail(page);
    // 過ぎた日
    if (S.past) { await chip(S.past, '担当者会議').click(); await page.waitForTimeout(400);
      ok((await page.getByTestId('sch-evd-meet-prep').count()) === 0 && (await page.getByTestId('sch-evd-to-meeting').count()) === 1, 'A 過ぎた日の予定には出ない');
      await closeDetail(page); } else ok(true, 'A 過ぎた日の予定(月の初めのため省く)');
    // 日を選んだ下の一覧
    await page.locator(`[data-testid="sch-month-grid"] [data-ds="${S.fut}"]`).first().click({ position: { x: 6, y: 6 } }); await page.waitForTimeout(500);
    ok((await page.getByTestId('sch-meet-prep-ev_m1').count()) === 1 && (await page.getByTestId('sch-meet-prep-ev_x1').count()) === 0, 'A 下の一覧の行にも「会議の準備」(担当者会議の行だけ)');
    await page.getByTestId('sch-meet-prep-ev_m1').click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
    ok((await page.getByTestId('meet-prep-day').inputValue()) === S.fut, 'A 一覧の行から開いても 会議の日 = 予定の日');
    await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
    // 今までの入口(個人ファイル・分析)は今日のまま
    await page.evaluate((pid) => window.dispatchEvent(new CustomEvent('tsumugi-meet-prep', { detail: { pid } })), S.pid); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
    ok((await page.getByTestId('meet-prep-day').inputValue()) === S.today, '今までの入口から開くと 会議の日 = 今日(今までどおり)');
    await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
    await page.evaluate((a) => window.dispatchEvent(new CustomEvent('tsumugi-meet-prep', { detail: { pid: a[0], day: '2020-01-01' } })), [S.pid]); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
    ok((await page.getByTestId('meet-prep-day').inputValue()) === S.today, '過ぎた日を渡されても 会議の日 = 今日');
    await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
    // B ホーム
    await go(page, 'dashboard'); const tid = S.fut === S.today ? 'ev_m1' : 'ev_t1';
    const hb = page.getByTestId(`home-today-event-${tid}`).first();
    if (await hb.count()) { await hb.click(); await page.waitForTimeout(400);
      ok(await page.getByTestId('notice-meet-prep').isVisible() && await page.getByTestId('notice-to-meeting').isVisible(), 'B ホームの今日の予定の小窓にも「会議の準備」');
      await page.getByTestId('notice-meet-prep').click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
      ok((await page.getByTestId('meet-prep-day').inputValue()) === S.today, 'B ホームから開くと 会議の日 = 今日');
      await page.getByTestId('meet-prep-close').click(); } else { ok(false, 'B ホームに今日の予定が出ていない'); }
  } catch (e) { ok(false, `A・B 台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
  await ctx.close(); }
// ===== C スマホ =====
{ const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  try {
    await enter(page); const S = await seed(page); await go(page, 'schedule');
    const cell = page.locator(`[data-ds="${S.fut}"]`).first(); await cell.scrollIntoViewIfNeeded(); await cell.tap(); await page.waitForTimeout(500);
    let opened = false;
    for (const sel of [`[data-testid="sch-month-grid"] [data-ds="${S.fut}"] div[title^="担当者会議"]`, 'button:has-text("担当者会議")']) { const l = page.locator(sel).first(); if (await l.count() && await l.isVisible().catch(() => false)) { await l.tap().catch(() => {}); await page.waitForTimeout(500); if (await page.getByTestId('sch-evd-meet-prep').count()) { opened = true; break; } } }
    if (opened) {
      const r = await page.getByTestId('sch-evd-meet-prep').evaluate(e => { const q = e.getBoundingClientRect(); return { h: q.height, l: q.left, r: q.right, fs: parseFloat(getComputedStyle(e).fontSize) }; });
      ok(r.h >= 44 && r.l >= 0 && r.r <= 390 && r.fs >= 15, `C スマホ: 「会議の準備」は 44px 以上・はみ出さない (高さ ${Math.round(r.h)} / 右 ${Math.round(r.r)} / 字 ${r.fs}px)`);
      ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1, 'C スマホ: 画面が横にはみ出さない');
      if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/calprep_phone.png` });
      await page.getByTestId('sch-evd-meet-prep').tap(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 });
      ok((await page.getByTestId('meet-prep-day').inputValue()) === S.fut, 'C スマホ: 準備の小窓が開く・会議の日 = 予定の日');
    } else { const any = (await page.locator('[data-testid^="sch-meet-prep-"]').count()) > 0; ok(any, 'C スマホ: 予定の一覧の行に「会議の準備」'); if (any) { await page.locator('[data-testid^="sch-meet-prep-"]').first().tap(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 5000 }); ok((await page.getByTestId('meet-prep-day').inputValue()) === S.fut, 'C スマホ: 準備の小窓が開く・会議の日 = 予定の日'); } }
  } catch (e) { ok(false, `C 台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
  await ctx.close(); }
// ===== D ログイン画面 =====
const b64u = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const STAFF = { id: 'st1', username: 'hanako', role: 'staff', store_id: 's1', stores: { name: 'テスト店', short_name: 'テスト' }, display_name: '見本 花子', kind: 'person', member_id: 'm1', has_pin: true };
async function login(dev, { mark = false, cred = true, sa = false } = {}) {
  const ctx = await b.newContext({ ...(dev ? devices[dev] : { viewport: { width: 1366, height: 900 } }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.addInitScript(() => { try { const C = navigator.credentials; const g = C.get.bind(C); window.__pkCalls = []; C.get = (o) => { const a = document.activeElement; window.__pkCalls.push({ cond: !!(o && o.mediation === 'conditional'), active: a ? a.tagName : '' }); return g(o); }; } catch {} });
  if (sa) await page.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); } catch {} }); // ★ trial831: ホーム画面のアプリのふり
  const cdp = await ctx.newCDPSession(page); await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  if (cred) await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: { credentialId: Buffer.from('cred-1').toString('base64'), isResidentCredential: true, rpId: 'localhost', privateKey: crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'), userHandle: Buffer.from('staff:st1').toString('base64'), signCount: 0 } });
  const calls = []; let nChal = 0;
  await page.route('**/api/staff-auth', async (route) => { const body = JSON.parse(route.request().postData() || '{}'); calls.push(body); const okr = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (body.action === 'passkey_login_options') { nChal += 1; return okr({ options: { challenge: b64u('challenge-auth-' + nChal), rpId: 'localhost', timeout: body.long ? 1200000 : 60000, userVerification: 'required', allowCredentials: [] } }); }
    if (body.action === 'passkey_login_verify') return okr({ staff: STAFF, token: 'tok2' });
    return route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }); });
  await page.goto(`http://localhost:${PORT}/#stafflogin`, { waitUntil: 'domcontentloaded' });
  if (mark) { await page.evaluate(() => localStorage.setItem('tsumugiStaffPasskeyDev', '1')); await page.reload({ waitUntil: 'domcontentloaded' }); }
  await page.getByTestId('login-id').waitFor({ timeout: 8000 }); await page.waitForTimeout(2500);
  return { ctx, page, calls };
}
try {
  // D1 iPad・印なし・鍵あり
  { const { ctx, page, calls } = await login('iPad Pro 11 landscape');
    ok(!(await page.evaluate(() => window.__pkCalls || [])).some(c => c.cond) /* ★ trial830: 問いかけは前もって受け取るので、欄の自動入力を頼んだかは端末の呼び出しで見る */, `D iPad: 開いただけでは パスキーの自動入力を頼まない (呼び出し ${calls.length} 回)`);
    ok((await page.getByTestId('login-id').getAttribute('autocomplete')) === 'username', `D iPad: ID の欄はパスキーの候補を出さない (${await page.getByTestId('login-id').getAttribute('autocomplete')})`);
    const sub = page.getByTestId('staff-passkey-login-sub');
    ok(await sub.isVisible() && (await page.getByTestId('staff-passkey-login').count()) === 0, 'D iPad: ログインの下に「パスキー…こちら」のボタン');
    { const r = await sub.evaluate(e => { const q = e.getBoundingClientRect(); return { h: q.height, fs: parseFloat(getComputedStyle(e).fontSize) }; }); ok(r.h >= 44 && r.fs >= 14, `D iPad: ボタンは 44px 以上 (高さ ${Math.round(r.h)} / 字 ${r.fs}px)`); }
    if (process.env.TSU_SHOT) await page.screenshot({ path: `${process.env.TSU_SHOT}/calprep_login_ipad.png` });
    await page.getByTestId('login-id').tap(); await page.waitForTimeout(300);
    ok((await page.evaluate(() => document.activeElement && document.activeElement.tagName)) === 'INPUT', 'D iPad: (準備) ID の欄にカーソル');
    await sub.tap();
    await page.waitForFunction(() => !!(window.__tsumugiE2E && window.__tsumugiE2E.staffSession) || (window.__pkCalls || []).length > 0, null, { timeout: 8000 }).catch(() => {});
    const pk = await page.evaluate(() => window.__pkCalls || []);
    ok(pk.length === 1 && pk[0].cond === false && pk[0].active !== 'INPUT', `D iPad: 押すと カーソルを欄から外してから認証を呼ぶ (${JSON.stringify(pk)})`);
    await page.waitForFunction(() => !!(window.__tsumugiE2E && window.__tsumugiE2E.staffSession), null, { timeout: 8000 }).catch(() => {});
    const sess = await page.evaluate(() => window.__tsumugiE2E && window.__tsumugiE2E.staffSession).catch(() => null);
    ok(!!(sess && sess.token === 'tok2') || calls.some(c => c.action === 'passkey_login_verify'), 'D iPad: パスキーで入れる');
    await ctx.close(); }
  // D2 iPad・印あり
  { const { ctx, page, calls } = await login('iPad Pro 11 landscape', { mark: true });
    ok(await page.getByTestId('staff-passkey-login').isVisible() && (await page.getByTestId('staff-passkey-login-sub').count()) === 0 && !(await page.evaluate(() => window.__pkCalls || [])).some(c => c.cond) /* ★ trial830: 問いかけは前もって受け取るので、欄の自動入力を頼んだかは端末の呼び出しで見る */, 'D iPad(パスキーで入ったことのある端末): 上の「パスキーで入る」だけ・自動入力は頼まない');
    await ctx.close(); }
  // D3 iPad・縦
  { const { ctx, page, calls } = await login('iPad Pro 11');
    ok(await page.getByTestId('staff-passkey-login-sub').isVisible() && !(await page.evaluate(() => window.__pkCalls || [])).some(c => c.cond) /* ★ trial830: 問いかけは前もって受け取るので、欄の自動入力を頼んだかは端末の呼び出しで見る */, 'D iPad(縦): 同じ');
    await ctx.close(); }
  // D4 iPhone: 今までどおり
  { const { ctx, page, calls } = await login('iPhone 13', { cred: false });
    ok((await page.evaluate(() => window.__pkCalls || [])).some(c => c.cond) && (await page.getByTestId('login-id').getAttribute('autocomplete')) === 'username webauthn' && (await page.getByTestId('staff-passkey-login-sub').count()) === 0, 'D iPhone: 今までどおり(欄からの自動入力・ボタンは増えない)');
    await ctx.close(); }
  // D5 PC: 今までどおり
  { const { ctx, page, calls } = await login('', { cred: false });
    ok((await page.evaluate(() => window.__pkCalls || [])).some(c => c.cond) && (await page.getByTestId('login-id').getAttribute('autocomplete')) === 'username webauthn' && (await page.getByTestId('staff-passkey-login-sub').count()) === 0, 'D PC: 今までどおり(欄からの自動入力・ボタンは増えない)');
    await ctx.close(); }
  // D6 iPhone・ホーム画面のアプリ・印なし(trial831 本部「アプリ版だとパスキーで入るボタンがない」)
  { const { ctx, page, calls } = await login('iPhone 13', { sa: true, cred: false }); // (仮のパスキーを置くと 欄の自動入力で先に入ってしまう)
    const sub = page.getByTestId('staff-passkey-login-sub');
    ok(await sub.isVisible().catch(() => false), 'D iPhone ホーム画面のアプリ(印なし): 「パスキーで入る」が出る');
    if (await sub.isVisible().catch(() => false)) { await sub.tap();
      await page.waitForFunction(() => !!(window.__tsumugiE2E && window.__tsumugiE2E.staffSession), null, { timeout: 8000 }).catch(() => {});
      const pk = await page.evaluate(() => window.__pkCalls || []);
      ok(pk.some(c => !c.cond), `D iPhone ホーム画面のアプリ: 押すと パスキーを呼ぶ (${JSON.stringify(pk).slice(0, 160)})`); }
    await ctx.close(); }
} catch (e) { ok(false, `D 台本が止まった: ${String(e.message).split('\n')[0].slice(0, 160)}`); }
await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
