// 2026-12-07 trial699(担当者会議を電波なしで 段 B): 会議の準備 → 会議の控え
//   ① 分析(個人)の「会議の準備」→ 番号(6 けた以上・2 回)→ 端末に入る(短い番号・確認ちがいは断る)
//   ② 控えの画面: 番号ちがいは断る → 正しい番号で開く → 分析(個人)が出る(画面の例外なし)
//   ③ 担当者会議記録を書く → 「この端末に控えました」→ 控え(tsuMeetQ)に 1 件 → 一覧に出る → 閉じて開き直しても残る
//   ④ 電波を切って開き直しても、控えの画面が開ける
//   実行: node scripts/chk_1207meetpack.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const PIN = '246813';
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid: pt.id, t: Date.now() })); return { pid: pt.id, name: pt.name }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
// ①
await page.getByTestId('dash-meet-prep').first().click(); await page.waitForTimeout(600);
r.prep_open = await page.getByTestId('meet-prep-modal').isVisible();
await page.getByTestId('meet-prep-pin').fill('12345'); await page.getByTestId('meet-prep-pin2').fill('12345'); await page.getByTestId('meet-prep-go').click(); await page.waitForTimeout(400);
r.prep_short_refused = /けた以上/.test(await page.getByTestId('meet-prep-msg').innerText().catch(() => ''));
await page.getByTestId('meet-prep-pin').fill(PIN); await page.getByTestId('meet-prep-pin2').fill('246810'); await page.getByTestId('meet-prep-go').click(); await page.waitForTimeout(400);
r.prep_mismatch_refused = /合いません/.test(await page.getByTestId('meet-prep-msg').innerText().catch(() => ''));
await page.getByTestId('meet-prep-pin2').fill(PIN); await page.getByTestId('meet-prep-go').click();
await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => {});
r.prep_done = await page.getByTestId('meet-prep-done').isVisible().catch(() => false);
r.prep_count = /1件/.test(await page.getByTestId('meet-prep-count').innerText().catch(() => ''));
r.not_plain_in_idb = await page.evaluate(async (nm) => { const db = await new Promise(res => { const q = indexedDB.open('tsumugiMeetPack', 1); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); if (!db) return false; const all = await new Promise(res => { const g = db.transaction('packs').objectStore('packs').getAll(); g.onsuccess = () => res(g.result); }); return all.length === 1 && !JSON.stringify(all).includes(nm); }, S.name);
await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
// ②
const openViewer = async () => { await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(500); };
await openViewer();
await page.getByTestId('meet-pack-pin-input').fill('111111'); await page.getByTestId('meet-pack-unlock').click(); await page.waitForTimeout(2500);
r.wrong_pin_refused = /ちがいます/.test(await page.getByTestId('meet-pack-msg').innerText().catch(() => ''));
await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click();
await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }).catch(() => {}); await page.waitForTimeout(2000);
const vtxt = await page.getByTestId('meet-pack-view').innerText().catch(() => '');
r.view_opened = vtxt.includes(S.name);
r.dash_shown = (await page.getByTestId('meet-pack-view').locator('svg, canvas, table').count()) > 0 || /体調|バイタル|出席|利用/.test(vtxt);
r.dash_no_prep_dl = (await page.getByTestId('meet-pack-view').getByTestId('dash-meet-prep').count()) === 0 && (await page.getByTestId('meet-pack-view').locator('button.tsu-o-dl').count()) === 0;
// ③
await page.getByTestId('meet-pack-tab-meet').click(); await page.waitForTimeout(500);
const before = await page.getByTestId('meet-pack-row').count();
await page.getByTestId('meet-pack-new').click(); await page.waitForTimeout(1200);
const fl = page.getByTestId('meeting-float'); r.float_open = await fl.isVisible().catch(() => false);
await fl.locator('textarea:visible').first().fill('見本 電波なしの会議の内容'); await page.waitForTimeout(300);
await fl.locator('button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1200);
r.notice_kept = /控えました/.test(await page.locator('body').innerText());
r.queued = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('tsuMeetQ:demo') || '[]').length; } catch { return -1; } }) === 1;
try { await page.getByTestId('meeting-float-close').click({ timeout: 3000 }); } catch {} await page.waitForTimeout(800);
r.row_added = (await page.getByTestId('meet-pack-row').count()) === before + 1;
await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
await openViewer(); await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click(); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }).catch(() => {});
await page.getByTestId('meet-pack-tab-meet').click(); await page.waitForTimeout(500);
r.kept_after_reopen = (await page.getByTestId('meet-pack-row').count()) === before + 1;
await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
// ④ 電波なしで開き直す(画面の控えが要る)
await page.waitForTimeout(4000);
await ctx.setOffline(true); let ok = true; try { await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 }); } catch { ok = false; } await page.waitForTimeout(3500);
if (ok) { try { await openViewer(); await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click(); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }); } catch { ok = false; } }
r.offline_viewer = ok && (await page.getByTestId('meet-pack-view').innerText().catch(() => '')).includes(S.name);
await ctx.setOffline(false);
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
