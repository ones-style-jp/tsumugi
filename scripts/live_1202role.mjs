// ★ 2026-12-02 1202d: テスト店舗(store_test)で 各種設定の「副の役職」と在籍の「いつまで」を確かめる(画面からログイン・時計はいじらない)
//   ① 検査用の職員を足す → 副の役職を選ぶ → 画面の中の小窓で いつから(今日)→ 保存 → 別の端末(クラウド)でも副の役職のまま
//   ② 片付け: いつまで=きのう(欄を離れると過去の職員へ)→ 完全に削除 → 保存 → クラウドにも残らない
//   使い方: cd $S/buildenv_st2 && LIVE_URL=https://tsumugi.ones-style.co.jp node chk/live_1202role.mjs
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
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const Y1 = new Date(); Y1.setDate(Y1.getDate() - 1);
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'));
const go = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 800 }).catch(() => {}); };
const errs = []; let natives = 0;
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160))); A.page.on('dialog', d => { if (d.type() === 'prompt') natives++; });
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
const NAME_L = '検査', NAME_F = `役職${Date.now() % 10000}`, NAME = `${NAME_L} ${NAME_F}`;
const diary = async (page) => { await go(page, 'settings'); await page.getByTestId('settings-vtab-diary').click(); await page.waitForTimeout(1200); };
const save = async (page) => { await page.locator('button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(9000); };
await diary(A.page);
await A.page.locator('[data-testid="staff-group-介護職員"] button', { hasText: '介護職員を追加' }).click(); await A.page.waitForTimeout(500);
const row = A.page.locator('[data-testid="staff-group-介護職員"] [data-testid^="staff-row-"]').last();
await row.locator('input[placeholder="姓"]').type(NAME_L); await row.locator('input[placeholder="名"]').type(NAME_F); await row.locator('input[placeholder="名"]').blur(); await A.page.waitForTimeout(300);
const SID = (await row.getAttribute('data-testid')).replace('staff-row-', '');
await row.locator('select[title^="副の役職"]').selectOption({ label: '副: 生活相談員' }); await A.page.waitForTimeout(400);
r.a1_inapp = (await A.page.getByTestId('staff-role-ask').count()) === 1 && natives === 0;
await A.page.getByTestId('staff-role-ask-ok').click(); await A.page.waitForTimeout(500);
r.a2_kept = (await A.page.getByTestId(`staff-row-${SID}`).locator('select[title^="副の役職"]').inputValue()) === '生活相談員';
await save(A.page);
const stA = ((await data(A.page)).diarySettings.staff || []).find(s => s.id === SID); r.a3_saved = !!stA && stA.name === NAME && stA.role2 === '生活相談員';
const C = await open('C', 'dashboard'); const stC = ((await data(C.page)).diarySettings.staff || []).find(s => s.id === SID); r.a4_cloud = !!stC && stC.role2 === '生活相談員';
await diary(C.page); r.a5_other_device_shows = (await C.page.getByTestId(`staff-row-${SID}`).locator('select[title^="副の役職"]').inputValue().catch(() => '')) === '生活相談員';
// ② 片付け
await diary(A.page);
const to = A.page.getByTestId(`staff-to-${SID}`); await to.fill(iso(Y1)); await A.page.waitForTimeout(300);
r.b1_typing_keeps_row = (await A.page.getByTestId(`staff-retire-${SID}`).count()) === 1;
await to.blur(); await A.page.waitForTimeout(600); r.b2_past = (await A.page.getByTestId(`staff-past-${SID}`).count()) === 1;
await A.page.locator('[data-testid="staff-past"] summary').click().catch(() => {}); await A.page.waitForTimeout(300);
await A.page.getByTestId(`staff-past-${SID}`).locator('button', { hasText: '完全に削除' }).click(); await A.page.waitForTimeout(800);
await save(A.page);
r.b3_local_gone = !((await data(A.page)).diarySettings.staff || []).some(s => s.id === SID);
const D = await open('D', 'dashboard'); r.b4_cloud_gone = !((await data(D.page)).diarySettings.staff || []).some(s => s.id === SID);
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
