// ★ 2026-12-02 trial676: テスト店舗(store_test)でカレンダーの一覧・申し送り → タスクへ移る を確かめる(画面からログイン・時計はいじらない)
//   ① ＋ 予定 → 申し送り(同じ作り)→ 書いて「タスク」へ → 題名を持って移る → 保存 → 別の端末(クラウド)にもある
//   ② 一覧に今日の日付つきで出る ③ 片付け: タスクを消す → クラウドにも残らない
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node chk/live_676cal.mjs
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
const go = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 800 }).catch(() => {}); };
const errs = [];
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
const TITLE = `検査 676 タスク ${Date.now() % 100000}`;
await go(A.page, 'schedule');
await A.page.getByTestId('sch-event-add').click(); await A.page.waitForTimeout(500);
await A.page.getByTestId('sch-kind-memo').click(); await A.page.waitForTimeout(500);
r.m1_memo_frame = (await A.page.getByTestId('memo-kind-task').count()) === 1;
await A.page.getByTestId('memo-text').type(TITLE); await A.page.getByTestId('memo-kind-task').click(); await A.page.waitForTimeout(500);
r.m2_task_title = (await A.page.locator('[data-testid="sch-modal"] input').first().inputValue()) === TITLE;
await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(9000);
const EV = ((await data(A.page)).scheduleEvents || []).find(e => e.title === TITLE); r.m3_saved_task = !!EV && EV.kind === 'task';
const C = await open('C', 'dashboard'); r.m4_cloud = ((await data(C.page)).scheduleEvents || []).some(e => e.title === TITLE && e.kind === 'task');
await go(A.page, 'schedule'); await A.page.getByTestId('sch-view-list').click(); await A.page.waitForTimeout(600);
const days = await A.page.locator('[data-testid^="sch-list-day-"]').evaluateAll(els => els.map(e => ({ id: e.dataset.testid, t: e.innerText })));
r.l1_in_list_dated = days.some(d => d.t.includes(TITLE) && /今日/.test(d.t));
// 片付け
await A.page.getByTestId('sch-view-month').click(); await A.page.waitForTimeout(300);
await A.page.locator(`text=${TITLE}`).first().click(); await A.page.waitForTimeout(500); await A.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await A.page.waitForTimeout(9000);
r.c1_local_gone = !((await data(A.page)).scheduleEvents || []).some(e => e.title === TITLE);
const D = await open('D', 'dashboard'); r.c2_cloud_gone = !((await data(D.page)).scheduleEvents || []).some(e => e.title === TITLE);
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
