// ★ 2026-12-02 1202b: テスト店舗(store_test)で「消したのに戻る」の直しを確かめる(画面からログイン・時計はいじらない)
//   ① 利用者マスタの待ち合わせ場所を入れて保存 → 未設定にして保存 → 別の端末(クラウド)でも空のまま(前は古い値で埋め戻された)→ 元に戻す
//   ② カレンダーの予定(利用者つき・ご家族へのお知らせ)→ お知らせを外して保存 → 別の端末でもお知らせが無い(墓石あり)→ 予定を消す
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node chk/live_1202clear.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); await page.route('**/api/report**', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiDeviceName', 'live-adm-' + Math.random().toString(36).slice(2, 6)); });
  await page.locator('input[autocomplete^="username"]').first().fill('test'); await page.locator('input[autocomplete="current-password"]').first().fill('testoooo');
  await page.locator('button[type=submit]:visible, button:visible:has-text("ログイン")').first().click(); await page.waitForTimeout(7000);
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら) を、画面が落ち着くまで繰り返す
  // 「どなたですか」→ 試験 管理者 → 管理者パスワード(出たら test1234) を、画面が落ち着くまで繰り返す
  const settle = async () => { for (let i = 0; i < 6; i++) {
    const body = await page.locator('body').innerText();
    if (/管理者パスワードを入力/.test(body)) {
      const inp = page.locator('input[type=password]:visible, input[type=text]:visible, input:not([type]):visible').last();
      await inp.fill('test1234'); await page.waitForTimeout(200); await inp.press('Enter'); await page.waitForTimeout(1500);
      await page.locator('button:visible', { hasText: /^(入る|確認|OK|ログイン|決定)$/ }).first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(4000);
      console.log(tag, 'after pw:', (await page.locator('body').innerText()).slice(0, 100).replace(/\n+/g, ' / ')); continue;
    }
    if (/どなたですか/.test(body)) { const el = page.locator('button:visible', { hasText: /試験 管理者/ }).first(); if (await el.count()) { await el.evaluate(b => b.click()); await page.waitForTimeout(3000); continue; } }
    if (/この端末の名前/.test(body)) { const inp = page.locator('input[type=text]:visible, input:not([type]):visible').first(); if (await inp.count()) { await inp.fill('live-adm-' + tag); await page.waitForTimeout(200); } await page.locator('button:visible', { hasText: /この名前で保存/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(3000); continue; }
    if (!/どなたですか|パスワード|この端末の名前/.test(body)) break; await page.waitForTimeout(3000); } };
  // 店舗のデータが端末に入るまで待つ(最大40秒)
  const waitData = async () => { for (let i = 0; i < 20; i++) { const n = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}').patients || []).length; } catch { return 0; } }); if (n > 0) return n; await page.waitForTimeout(2000); } return 0; };
  await settle();
  if (view) { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(6000); await settle(); }
  await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  await settle(); console.log(tag, 'patients in device:', await waitData());
  console.log(tag, 'screen:', (await page.locator('body').innerText()).slice(0, 60).replace(/\n/g, ' / '));
  return { ctx, page }; };

const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'));
const go = async (page, view, pid) => { await page.evaluate(([v, p]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p, t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 800 }).catch(() => {}); };
const errs = [];
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
const d0 = await data(A.page); const P = (d0.patients || []).find(p => p.status === '利用中' && !p.endDate); const PID = P && P.id; const ORIG = String((P && P.pickupPlace) || '');
console.log('test patient id', PID, 'orig place set?', !!ORIG);
// ① 待ち合わせ場所
const openTab = async (page) => { await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(500);
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(800); await page.getByTestId('pickup-place-sel').first().scrollIntoViewIfNeeded(); };
const save = async (page) => { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(9000); };
await go(A.page, 'master', PID); await openTab(A.page);
const V1 = ORIG === '玄関前' ? '自宅前' : '玄関前';
await A.page.getByTestId('pickup-place-sel').first().selectOption(V1); await A.page.waitForTimeout(300); await save(A.page);
r.p1_saved = (await data(A.page)).patients.find(p => p.id === PID).pickupPlace === V1;
await A.page.getByTestId('pickup-place-sel').first().selectOption(''); await A.page.waitForTimeout(300); await save(A.page);
const pa = (await data(A.page)).patients.find(p => p.id === PID); r.p2_local_empty = !pa.pickupPlace; r.p3_stamped = !!(pa._fieldTs && pa._fieldTs.pickupPlace);
const C = await open('C', 'dashboard'); const pc = (await data(C.page)).patients.find(p => p.id === PID); r.p4_cloud_empty = !!pc && !pc.pickupPlace; console.log('cloud place empty?', r.p4_cloud_empty);
// 元に戻す
await go(A.page, 'master', PID); await openTab(A.page);
if (ORIG) { const opts = await A.page.getByTestId('pickup-place-sel').first().evaluate(s => [...s.options].map(o => o.value)); if (opts.includes(ORIG)) await A.page.getByTestId('pickup-place-sel').first().selectOption(ORIG); else { await A.page.getByTestId('pickup-place-sel').first().selectOption('その他'); await A.page.getByTestId('pickup-place-other').first().type(ORIG); } await A.page.waitForTimeout(300); await save(A.page); }
r.p5_restored = String((await data(A.page)).patients.find(p => p.id === PID).pickupPlace || '') === ORIG;
// ② 予定のご家族へのお知らせ
const TITLE = `検査 1202 お知らせ ${Date.now() % 100000}`;
await go(A.page, 'schedule', null);
await A.page.getByTestId('sch-add').click(); await A.page.waitForTimeout(500); await A.page.getByTestId('sch-kind-event').click().catch(() => {}); await A.page.waitForTimeout(200);
await A.page.locator('[data-testid="sch-modal"] input').first().type(TITLE);
await A.page.getByTestId('sch-patient').click(); await A.page.waitForTimeout(400); await A.page.locator(`[data-testid="sch-patient-opt"][data-value="${PID}"]`).first().click(); await A.page.waitForTimeout(400);
await A.page.getByTestId('sch-notify').click(); await A.page.waitForTimeout(200); await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(9000);
let dA = await data(A.page); const EV = (dA.scheduleEvents || []).find(e => e.title === TITLE); const EID = EV && EV.id;
r.n1_ann_on = !!EID && (dA.familyPersonalAnnouncements || []).some(a => String(a.id) === `schednews_${EID}`);
const openEv = async () => { await go(A.page, 'schedule', null); await A.page.locator(`text=${TITLE}`).first().click(); await A.page.waitForTimeout(500); await A.page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await A.page.waitForTimeout(500); };
await openEv(); await A.page.getByTestId('sch-notify').click(); await A.page.waitForTimeout(200); await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(9000);
dA = await data(A.page); r.n2_ann_off_local = !(dA.familyPersonalAnnouncements || []).some(a => String(a.id).startsWith(`schednews_${EID}`)); r.n3_tomb = !!(((dA.deletedIds || {}).familyPersonalAnnouncements || {})[`schednews_${EID}`]);
const D = await open('D', 'dashboard'); const dD = await data(D.page); r.n4_cloud_no_ann = !(dD.familyPersonalAnnouncements || []).some(a => String(a.id).startsWith(`schednews_${EID}`)); console.log('cloud ann gone?', r.n4_cloud_no_ann);
// お知らせをもう一度出す → 別の番号で出る(墓石に隠れない)
await openEv(); await A.page.getByTestId('sch-notify').click(); await A.page.waitForTimeout(200); await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(9000);
dA = await data(A.page); r.n5_reissued = (dA.familyPersonalAnnouncements || []).some(a => String(a.id).startsWith(`schednews_${EID}~`));
// 片付け: 予定を消す(お知らせも墓石つきで消える)
await go(A.page, 'schedule', null); await A.page.locator(`text=${TITLE}`).first().click(); await A.page.waitForTimeout(500); await A.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await A.page.waitForTimeout(9000);
dA = await data(A.page); r.n6_cleaned = !(dA.scheduleEvents || []).some(e => e.title === TITLE) && !(dA.familyPersonalAnnouncements || []).some(a => String(a.id).startsWith(`schednews_${EID}`));
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k); console.log(JSON.stringify(r)); console.log(bad.length ? 'FAIL ' + bad.join(',') : 'ALL OK'); process.exit(bad.length ? 1 : 0);
