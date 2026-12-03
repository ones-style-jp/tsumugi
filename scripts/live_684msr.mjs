// ★ 2026-12-03 trial684 段 2: テスト店舗(store_test)で、月ごとの提供記録の控えが店舗データから store_items へ移るかを確かめる(画面からログイン・時計はいじらない)
//   ① 端末 A が開くと、起動から 10〜30 秒あとに移す処理が動き、記録 msr-move {made, moved, left} が残る(err なし・left 0)
//   ② 別の端末 C(クラウドから読み直し)では、店舗データの中の控えが減っている(移した分)・利用者の数は変わらない
//   ③ 端末 C でも 1 回動くが、もう作るもの・移すものは無い
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node chk/live_684msr.mjs
import { chromium } from 'playwright';
const BASE = (process.env.LIVE_URL || 'https://tsumugi-git-trial-ones-style.vercel.app').replace(/\/$/, '');
const b = await chromium.launch(); const r = {};
const open = async (tag, view) => {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept());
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
const inl = (d) => (d.patients || []).reduce((n, p) => n + (((p && p.personalFile && p.personalFile.monthlyServiceRecords) || []).length), 0);
const waitLog = async (page, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const e = await page.evaluate(() => (JSON.parse(localStorage.getItem('tsumugiSyncLog') || '[]')).filter(x => x && x.ev === 'msr-move').pop() || null); if (e) return e; await page.waitForTimeout(3000); } return null; };
const errs = [];
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver); r.v_684 = /trial(68[4-9]|69\d)/.test(String(ver));
const d0 = await data(A.page); const n0 = inl(d0), np0 = (d0.patients || []).length; console.log('店舗データの中の控え(前)', n0, '利用者', np0);
const eA = await waitLog(A.page, 120000); console.log('A msr-move', JSON.stringify(eA && eA.d));
r.a1_logged = !!eA; r.a2_no_err = !!eA && !(eA.d && eA.d.err); r.a3_left0 = !!eA && Number(eA.d && eA.d.left) === 0;
await A.page.waitForTimeout(12000);
const C = await open('C', 'dashboard'); C.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const dC = await data(C.page); const nC = inl(dC); console.log('店舗データの中の控え(後・別の端末)', nC, '利用者', (dC.patients || []).length);
r.c1_patients_same = (dC.patients || []).length === np0;
r.c2_inline_reduced = (eA && Number(eA.d && eA.d.moved) > 0) ? nC < n0 : nC <= n0;
const eC = await waitLog(C.page, 120000); console.log('C msr-move', JSON.stringify(eC && eC.d));
r.c3_nothing_left = !!eC && !(eC.d && eC.d.err) && Number(eC.d && eC.d.made) === 0 && Number(eC.d && eC.d.moved) === 0;
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
