// ★ 2026-12-01 安定版 1201a: テスト店舗(store_test)で送迎表を開いて読むだけの確認(保存しない・時計はいじらない)。
//   使い方: cd $S/buildenv2 && LIVE_URL=https://tsumugi.ones-style.co.jp node chk/live_1201walk.mjs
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

// ===== 読むだけ: 本番(または試験版)でテスト店舗の送迎表を開き、徒歩の方の送りの見え方を確かめる(保存はしない) =====
const errs = []; const { ctx, page } = await open('A', 'transport'); page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
await page.waitForTimeout(3000);
const ver = await page.evaluate(async () => { try { return (await (await fetch('/version.json?t=' + Date.now())).json()).version; } catch { return null; } });
r.version = /1201a|trial672/.test(String(ver)); console.log('version', ver);
const body = await page.locator('body').innerText(); r.transport_shown = /送迎/.test(body);
const info = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const tp = d.transportPlans || {}; const n = new Date(); const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  let custom = 0, need = 0, base = 0, baseNeed = 0; for (const [k, pl] of Object.entries(tp)) { if (!pl || pl.dropMode !== 'custom' || !pl.drop) continue; const iso = k.slice(0, 10); if (iso < today) continue; const isBase = iso.startsWith('2099'); isBase ? base++ : custom++;
    const inD = new Set([...Object.values(pl.drop.cars || {}).flat(), ...(pl.drop.walkers || []), ...(pl.drop.others || [])].filter(Boolean).map(m => String(m.pid))); const miss = (pl.walkers || []).filter(m => m && !inD.has(String(m.pid))).length; if (miss) isBase ? baseNeed++ : need++; }
  return { today, plans: Object.keys(tp).length, custom, need, base, baseNeed, walkMaster: (d.patients || []).filter(p => String(p.pickupMinutes || '') === 'walk').length }; });
console.log('test store plans(数だけ):', JSON.stringify(info));
// きょうの座席表が開けるなら開いて、席が決まっていない方 / 徒歩 の人数だけ見る(名前は出さない)
const btn = page.locator('[data-testid^="tp-seatbtn-"][aria-pressed="true"]:visible').first(); const hasBtn = await btn.count(); // もう座席表の日だけ(そうでない日に押すと切り替わって保存される)
if (hasBtn) { await btn.click(); await page.waitForTimeout(1200); const z = await page.evaluate(() => { const m = document.querySelector('[data-testid="tp-seat-notyet"]'); const root = m ? m.parentElement : null; const w = root ? root.querySelector('[data-tpdrop="d:walk"]') : null; return { modal: !!m, ny: m ? m.querySelectorAll('[data-tpdrag="1"]').length : null, walk: w ? w.querySelectorAll('[data-tpdrag="1"]').length : null }; }); console.log('seat modal(人数だけ):', JSON.stringify(z)); r.seat_modal_opens = z.modal; }
else console.log('送りが座席表の日なし(押さない)');
if (process.env.CLEAN) { const ks = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="tp-seatbtn-"][aria-pressed="true"]')].map(e => e.getAttribute('data-testid').replace('tp-seatbtn-', '')));
  await page.keyboard.press('Escape'); await page.locator('[data-testid="tp-seat-notyet"]').count().then(async n => { if (n) { await page.locator('button:visible', { hasText: /^(閉じる|×|とじる)$/ }).first().click({ timeout: 1500 }).catch(() => {}); } }); await page.waitForTimeout(500);
  for (const k of ks) { await page.locator(`[data-testid="tp-dropsame-${k}"]`).first().evaluate(e => e.click()); await page.waitForTimeout(2500); } console.log('戻したコマ:', JSON.stringify(ks)); await page.waitForTimeout(9000);
  const left = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const n = new Date(); const t = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; return Object.entries(d.transportPlans || {}).filter(([k, pl]) => pl && pl.dropMode === 'custom' && k.slice(0, 10) >= t && !k.startsWith('2099')).length; }); r.clean_local = left === 0;
  const Y = await open('B', 'transport'); await Y.page.waitForTimeout(3000); const leftB = await Y.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3') || '{}'); const n = new Date(); const t = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; return Object.entries(d.transportPlans || {}).filter(([k, pl]) => pl && pl.dropMode === 'custom' && k.slice(0, 10) >= t && !k.startsWith('2099')).length; }); r.clean_cloud = leftB === 0; console.log('残り(端末/新しい端末):', left, leftB); await Y.ctx.close(); }
r.no_pageerror = errs.length === 0; if (errs.length) console.log('PAGEERROR', errs);
await ctx.close(); await b.close();
const bad = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k); console.log(JSON.stringify(r)); console.log(bad.length ? 'FAIL ' + bad.join(',') : 'ALL OK'); process.exit(bad.length ? 1 : 0);
