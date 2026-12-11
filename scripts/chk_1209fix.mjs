// 2026-12-09 trial712:
//   A 送迎表(パソコン)で名前を押した小窓の住所に、建物名・部屋番号も出る
//   B 各種設定 → システム →「この端末の通知」:「管理者だけ」の予定・タスクも届ける(管理者として入っているときだけ入れられる・だれでも外せる・テスト)
//   C スマホ幅: iPhone が見えている範囲を下へずらしたまま(visualViewport.offsetTop が残る)のとき、下のタブ・上の見出しを見えている画面の端に付け直す
//   実行: node scripts/chk_1209fix.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const K2 = 'tsumugiTpDriveAck';
const RES = 'tsumugi_resume_view', UPD = 'tsumugiSidebarOpen';
const b = await chromium.launch(); const r = {}; const errs = [];
const boot = async (ctx) => { const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  await page.evaluate((k) => localStorage.setItem(k, '0'), UPD); return page; };
const go = async (page, view, extra) => { await page.evaluate(([k, v]) => sessionStorage.setItem(k, JSON.stringify({ view: v, pid: null, t: Date.now(), ampm: 'AM' })), [RES, view]); if (extra) await extra(); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };

// ---------- A 送迎表の名前の小窓
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await boot(ctx);
  const base = new Date(); while (base.getDay() === 0) base.setDate(base.getDate() + 1); const today = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`; const dow = base.getDay();
  const setup = (bld, room) => page.evaluate(([dow, today, bld, room, K2, RES]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] };
    const all = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate); const ps = all.slice(0, 2); all.slice(2).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '' }]; d.transportPlans = {};
    ps.forEach((p, i) => { p.pauseHistory = []; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.pickupMinutes = 2; p.address = `東京都見本区検査${i + 1}丁目2番3号`; p.addressBuilding = ''; p.addressRoom = ''; });
    ps[0].addressBuilding = bld; ps[0].addressRoom = room;
    d.transportPlans[`${today}_AM`] = { cars: { car1: ps.map((p, i) => ({ pid: p.id, t: `8:${String(30 + i).padStart(2, '0')}`, mark: false })) }, walkers: [], others: [], un: [], memo: '', driver: {}, _savedAt: Date.now() - 86400000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem(K2, String(Date.now()));
    sessionStorage.setItem(RES, JSON.stringify({ view: 'transport', pid: null, date: today, t: Date.now(), ampm: 'AM' })); return ps.map(p => p.id); }, [dow, today, bld, room, K2, RES]);
  const openPt = async (pid) => { await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
    const row = page.locator(`[data-tprow][data-tppid="${pid}"][data-tpiso="${today}"]`).first(); if (!(await row.count())) return null; await row.locator('button[title^="タップ=場所"]').first().click(); await page.waitForTimeout(500); return (await page.getByTestId('tp-editp-addr').innerText().catch(() => '')).trim(); };
  { const ids = await setup('見本マンション', '405'); const t = await openPt(ids[0]); console.log('A 住所', t); r.a1_building_room = t === '住所: 東京都見本区検査1丁目2番3号 見本マンション 405'; }
  await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(5, 5).catch(() => {}); await page.waitForTimeout(300); console.log('A step2');
  { const ids = await setup('見本マンション405', ''); console.log('A setup2 ok'); const t = await openPt(ids[0]); console.log('A 住所2', t); r.a2_building_only = t === '住所: 東京都見本区検査1丁目2番3号 見本マンション405'; }
  { const ids = await setup('', ''); const t = await openPt(ids[0]); r.a3_plain_address = t === '住所: 東京都見本区検査1丁目2番3号'; const t2 = await openPt(ids[1]); r.a4_other_patient = t2 === '住所: 東京都見本区検査2丁目2番3号'; }
  await ctx.close(); }

// ---------- B この端末の通知:「管理者だけ」も届ける(安定版にまだ無いあいだは --stable で飛ばす)
if (!process.argv.includes('--stable')) { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.grantPermissions(['notifications'], { origin: `http://localhost:${PORT}` });
  const calls = []; const sv = { registered: true, admin: false, adminSet: false, adminOk: true };
  await ctx.route('**/api/push', async (route) => { const body = JSON.parse(route.request().postData() || '{}'); calls.push(body);
    let j = { ok: true, count: 1 }; let code = 200;
    if (body.action === 'key') j = { publicKey: 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' };
    else if (body.action === 'status') j = { count: 1, registered: body.endpoint ? sv.registered : null, admin: sv.adminSet && sv.adminOk, adminSet: sv.adminSet };
    else if (body.action === 'admin') { if (body.on === true && !body.member_id) { code = 403; j = { error: '管理者の方だけが入れられます' }; } else { sv.adminSet = body.on === true; j = { ok: true, admin: sv.adminSet }; } }
    return route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(j) }); });
  await ctx.addInitScript(() => {
    const mk = () => ({ endpoint: 'https://push.example.test/abc', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'p', auth: 'a' } }; }, async unsubscribe() { return true; } });
    try { Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted'; } catch {}
    if (window.PushManager) { PushManager.prototype.subscribe = async function () { return mk(); }; PushManager.prototype.getSubscription = async function () { return mk(); }; }
    try { navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => mk(), subscribe: async () => mk() }, update() {} }); } catch {}
  });
  const page = await boot(ctx);
  const openCard = async (rec) => { await go(page, 'settings', () => page.evaluate((rec) => { if (rec) sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); }, rec));
    await page.evaluate((rec) => { if (rec) sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); }, rec);
    await page.getByTestId('settings-search-input').fill('通知'); await page.waitForTimeout(300);
    await page.locator('[data-testid^="settings-search-hit-"]', { hasText: /この端末の通知/ }).first().click(); await page.waitForTimeout(1200); };
  const ADM = { id: 'm_adm', name: '検査 管理', roleLabel: '管理者', isAdmin: true }, STF = { id: 'm_stf', name: '検査 職員A', roleLabel: '介護職員', isAdmin: false };
  const cnt = (id) => page.getByTestId(id).count(); const stTxt = async () => (await page.getByTestId('push-admin-state').innerText().catch(() => '')).trim();
  await openCard(ADM);
  r.b0_card = (await cnt('push-device-card')) === 1 && /届きます/.test(await page.getByTestId('push-state').innerText().catch(() => ''));
  r.b1_admin_box_off = (await cnt('push-admin-box')) === 1 && (await stTxt()) === 'この端末には届きません' && (await cnt('push-admin-on')) === 1 && (await cnt('push-admin-off')) === 0 && (await cnt('push-admin-test')) === 0;
  await page.getByTestId('push-admin-on').click(); await page.waitForTimeout(900);
  { const c = calls.filter(x => x.action === 'admin').pop() || {}; r.b2_on_call = c.on === true && c.member_id === 'm_adm' && c.endpoint === 'https://push.example.test/abc'; }
  r.b3_on_state = (await stTxt()) === 'この端末に届きます' && (await cnt('push-admin-on')) === 0 && (await cnt('push-admin-off')) === 1 && (await cnt('push-admin-test')) === 1 && /届くようにしました/.test(await page.getByTestId('push-msg').innerText().catch(() => ''));
  await page.getByTestId('push-admin-test').click(); await page.waitForTimeout(700);
  { const c = calls.filter(x => x.action === 'test').pop() || {}; r.b4_test_call = c.admin === true; }
  await page.waitForTimeout(15500); // 届いた知らせを待つ時間(見本のブラウザには届かない)
  r.b4b_test_result_names_admin = (await page.getByTestId('push-test-result').getAttribute('data-res').catch(() => '')) === 'none';
  await page.getByTestId('push-admin-off').click(); await page.waitForTimeout(900);
  { const c = calls.filter(x => x.action === 'admin').pop() || {}; r.b5_off_call = c.on === false && c.member_id === undefined; }
  r.b6_off_state = (await stTxt()) === 'この端末には届きません' && (await cnt('push-admin-on')) === 1;
  // ふつうのテスト通知は今までどおり(admin を付けない)
  await page.getByTestId('push-test').click(); await page.waitForTimeout(600); { const c = calls.filter(x => x.action === 'test').pop() || {}; r.b7_plain_test = c.admin === undefined; }
  // 管理者でない方: 入れる所は出ない
  sv.adminSet = false; await openCard(STF);
  r.b8_non_admin_hidden = (await cnt('push-device-card')) === 1 && (await cnt('push-admin-box')) === 0;
  // 管理者でない方でも、入っている端末では外せる(入れる・テストは出ない)
  sv.adminSet = true; sv.adminOk = true; await openCard(STF);
  r.b9_non_admin_can_off = (await cnt('push-admin-box')) === 1 && (await cnt('push-admin-off')) === 1 && (await cnt('push-admin-on')) === 0 && (await cnt('push-admin-test')) === 0 && (await stTxt()) === 'この端末に届きます';
  // 入れた方が管理者でなくなった
  sv.adminOk = false; await openCard(STF);
  r.b10_demoted_text = (await stTxt()) === '入れた方が今は管理者ではないため、届きません' && (await cnt('push-admin-off')) === 1;
  await ctx.close(); }

// ---------- C スマホ幅: 見えている範囲のずれ
{ const mk = async (w) => { const ctx = await b.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 768, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
    await ctx.addInitScript(() => { try { const vv = window.visualViewport; Object.defineProperty(vv, 'offsetTop', { get: () => (window.__offSy ? Math.round(window.scrollY) : (window.__off || 0)), configurable: true }); Object.defineProperty(vv, 'height', { get: () => (window.__vh != null ? window.__vh : Math.max(60, window.innerHeight - (window.__off || 0))), configurable: true }); Object.defineProperty(vv, 'scale', { get: () => window.__sc || 1, configurable: true }); } catch {} });
    const page = await boot(ctx); await go(page, 'record'); return { ctx, page }; };
  const { ctx, page } = await mk(390);
  const m = (off, sc) => page.evaluate(([off, sc]) => { window.__off = off; window.__sc = sc || 1; const sh = window.__tsuVvApply ? window.__tsuVvApply() : -1; const bar = document.querySelector('.tsu-tabbar'), hd0 = document.querySelector('#appMainArea > header.tsu-app-header'), pt0 = document.querySelector('.tsu-pairtabs'); const vis = (e) => (e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).position === 'fixed') ? e : null; const hd = vis(hd0), pt = vis(pt0);
    return { sh, cls: document.documentElement.classList.contains('tsu-vv-shifted'), v: document.documentElement.style.getPropertyValue('--tsu-vv-shift'), barB: bar ? Math.round(bar.getBoundingClientRect().bottom) : null, hdT: hd ? Math.round(hd.getBoundingClientRect().top) : null, ptT: pt ? Math.round(pt.getBoundingClientRect().top) : null, ih: window.innerHeight }; }, [off, sc]);
  const a0 = await m(0); console.log('C 0', JSON.stringify(a0));
  r.c0_installed = a0.sh === 0 && a0.cls === false && a0.barB === a0.ih;
  const a1 = await m(304); console.log('C 304', JSON.stringify(a1));
  r.c1_shift_applied = a1.sh === 304 && a1.cls === true && a1.v === '304px' && a1.barB === a1.ih + 304; // 固定の枠の下端より 304px 下 = 見えている画面の下端
  r.c2_top_bars = (a1.hdT == null || a1.hdT === 304) && (a1.ptT == null || a1.ptT === 304) && (a1.hdT != null || a1.ptT != null);
  const a2 = await m(304, 1.5); r.c3_not_while_zoomed = a2.sh === 0 && a2.cls === false && a2.barB === a2.ih;
  const a3 = await m(1); r.c4_ignore_tiny = a3.sh === 0 && a3.cls === false;
  // 文字を打っている間は動かさない(キーボードが出ている間は iPhone が自分でずらす)
  { await page.evaluate(() => { const i = document.createElement('input'); i.id = '__chk_in'; i.style.cssText = 'position:fixed;top:100px;left:10px;z-index:99999'; document.body.appendChild(i); i.focus(); }); const a4 = await m(304); r.c5_not_while_typing = a4.sh === 0 && a4.cls === false;
    await page.evaluate(() => { const i = document.getElementById('__chk_in'); i.blur(); i.remove(); }); const a5 = await m(304); r.c6_after_blur = a5.sh === 304 && a5.cls === true; }
  const a6 = await m(0); r.c7_reset = a6.cls === false && a6.v === '' && a6.barB === a6.ih;
  await go(page, 'dashboard'); { const h0 = await m(0), h1 = await m(120); console.log('C home', JSON.stringify(h1)); r.c7b_home_header = h0.hdT === 0 && h1.hdT === 120 && h1.barB === h1.ih + 120; await m(0); }
  await ctx.close();
  const P = await mk(1024); const w = await P.page.evaluate(() => { window.__off = 304; return { sh: window.__tsuVvApply ? window.__tsuVvApply() : -1, cls: document.documentElement.classList.contains('tsu-vv-shifted') }; });
  r.c8_ipad_pc_untouched = w.sh === 0 && w.cls === false; await P.ctx.close(); }

r.z_no_pageerror = errs.length === 0;
let bad = 0; for (const [k, v] of Object.entries(r)) { console.log((v === true ? 'OK  ' : 'NG  ') + k); if (v !== true) bad++; }
console.log(bad ? `NG ${bad}` : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad ? 1 : 0);
