// ★ 2026-12-03 trial678: テスト店舗(store_test)で休み連絡の送付状「ご確認ください」の既定と、出した文の控えを確かめる(画面からログイン・時計はいじらない)
//   先の日付(欠席の記録が無い日 = 提供記録には何も書かない)で、テスト店舗の 1 人目の送付状を開く
//   ① 最初から「ご確認ください」が付いている ② 外して保存 → 別の端末(クラウド)でも外れている
//   ③ ダウンロード(PDF の合図)で文を控える → 別の端末でも控え(memoFixed)がある・状態は変わらない
//   残るもの: その日の休み連絡の控え 1 件(テスト店舗・先の日付・編集済にはならない)
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi-git-trial-ones-style.vercel.app node chk/live_678abs.mjs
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
const DAY = '2027-03-15';
const openFax = async (page, pid) => { await page.evaluate(({ pid, DAY }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'absence_fax', pid, t: Date.now() })); sessionStorage.setItem('tsumugiOpenFax', JSON.stringify({ type: 'absence', patientId: pid, date: DAY })); }, { pid, DAY }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(7000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 500 }).catch(() => {}); };
const box = (page, label) => page.locator('button', { hasText: label }).filter({ has: page.locator('span') }).first();
const checked = async (page, label) => (await box(page, label).locator('span').first().innerText()).includes('✓');
const errs = [];
const A = await open('A', 'dashboard'); A.page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
const ver = await A.page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } }); console.log('version', ver);
r.v_678 = /trial6(7[89]|[89]\d)/.test(String(ver));
const d0 = await data(A.page); const P = (d0.patients || []).find(p => p && p.status === '利用中' && !p.endDate) || (d0.patients || [])[0];
const KEY = `${DAY}_${P.id}`; const prev = (d0.faxDataStore || {})[KEY]; console.log('前からの控え', !!prev);
const tk0 = JSON.stringify((d0.ticketRecords || []).filter(x => x.patientId === P.id));
await openFax(A.page, P.id);
r.a1_default_checked = prev ? null : await checked(A.page, 'ご確認ください'); if (prev) console.log('(前回の控えがあるので①は見ない)'); if (r.a1_default_checked === null) delete r.a1_default_checked;
if (await checked(A.page, 'ご確認ください')) { await box(A.page, 'ご確認ください').click(); await A.page.waitForTimeout(300); }
r.a2_unchecked = !(await checked(A.page, 'ご確認ください'));
await A.page.locator('button', { hasText: /^\s*保存\s*$/ }).first().click(); await A.page.waitForTimeout(9000);
const C = await open('C', 'dashboard'); const dc = await data(C.page);
r.a3_cloud_unchecked = ((dc.faxDataStore || {})[KEY] || {}).checkboxes?.kakunin === false;
await openFax(C.page, P.id); r.a4_other_device_unchecked = !(await checked(C.page, 'ご確認ください'));
// ③ ダウンロードの合図(プレビューの PDF 保存と同じ)
await A.page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi:printed', { detail: { title: '休み連絡_検査', method: 'pdf' } }))); await A.page.waitForTimeout(9000);
const D = await open('D', 'dashboard'); const dd = await data(D.page); const f = (dd.faxDataStore || {})[KEY] || {};
r.b1_memo_fixed_in_cloud = typeof f.memoFixed === 'string' && /お休みされ/.test(f.memoFixed);
r.b2_status_printed = f.status === 'printed' || f.status === 'faxed' || f.status === 'both'; // ★ 2026-12-04 trial688: ダウンロードで連絡済
r.c1_tickets_untouched = JSON.stringify((dd.ticketRecords || []).filter(x => x.patientId === P.id)) === tk0;
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await b.close();
console.log(JSON.stringify(r, null, 1)); console.log(Object.values(r).every(v => v === true) ? 'ALL OK' : 'NG'); process.exit(0);
