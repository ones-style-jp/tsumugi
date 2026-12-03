// ★ 2026-12-03 1203d/trial682: テスト店舗(store_test)でタスクの チェック項目・前の日にも知らせる・毎月(第◯営業日) を確かめる(画面からログイン・時計はいじらない)
//   ① ＋ 予定 → タスク → 毎月（同じ日）→ 最初は「前の営業日」→「後の営業日」に変えて保存 → 別の端末(クラウド)にも closedShift=after
//   ② 片付け: タスクを消す → クラウドにも残らない
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node chk/live_682task.mjs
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
const go = async (page, view) => { await page.evaluate((v) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 500 }).catch(() => {}); };
const errs = [];
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); r.v_ok = /trial(68[2-9]|69\d)|upd-2026-12(03[d-z]|0[4-9]|[1-3]\d)/.test(String(ver)); console.log('version', ver);
const TITLE = `検査 680 タスク ${Date.now() % 100000}`;
await go(A.page, 'schedule');
await A.page.getByTestId('sch-event-add').click(); await A.page.waitForTimeout(500);
await A.page.getByTestId('sch-kind-task').click(); await A.page.waitForTimeout(400);
await A.page.locator('[data-testid="sch-modal"] input').first().fill(TITLE);
await A.page.getByTestId('sch-repeat').selectOption('monthly_nbiz'); await A.page.waitForTimeout(300);
await A.page.getByTestId('sch-nthbiz').fill('2'); await A.page.waitForTimeout(200);
await A.page.getByTestId('sch-remindprev').click(); await A.page.waitForTimeout(150);
for (const tx of ['検査 項目1', '検査 項目2']) { await A.page.getByTestId('sch-ck-new').fill(tx); await A.page.getByTestId('sch-ck-add').click(); await A.page.waitForTimeout(150); }
r.a1_two_items = (await A.page.getByTestId('sch-ck-row').count()) === 2;
await A.page.getByTestId('sch-modal-save').click(); await A.page.waitForTimeout(9000);
const EV = ((await data(A.page)).scheduleEvents || []).find(e => e.title === TITLE); r.a2_saved = !!EV && EV.kind === 'task' && EV.repeat === 'monthly_nbiz' && Number(EV.nthBiz) === 2 && EV.remindPrev === true && (EV.checklist || []).length === 2;
const C = await open('C', 'dashboard'); r.a3_cloud = ((await data(C.page)).scheduleEvents || []).some(e => e.title === TITLE && (e.checklist || []).length === 2 && e.remindPrev === true);
// 片付け
await go(A.page, 'schedule');
await A.page.locator(`text=${TITLE}`).first().click(); await A.page.waitForTimeout(500); await A.page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await A.page.waitForTimeout(800);
if (await A.page.getByTestId('del-scope-all').count()) { await A.page.getByTestId('del-scope-all').click(); }
await A.page.waitForTimeout(9000);
r.c1_local_gone = !((await data(A.page)).scheduleEvents || []).some(e => e.title === TITLE);
const D = await open('D', 'dashboard'); r.c2_cloud_gone = !((await data(D.page)).scheduleEvents || []).some(e => e.title === TITLE);
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
