// 2026-11-30 1130d: 連絡帳 → 連絡事項の編集 → 表示期間の「期間選択」(本部「期間選択が機能していなく 1 週間になってしまう」)
//   「期間選択」を押すと日付を選ぶ欄が出る(今日〜6 日後のままでも「1週間」に戻らない)・カレンダーで選んだ期間が入る・保存して開き直しても残る・
//   「本日のみ」からも切り替わる・全員と個別は別々。見本ビルドで: node chk/chk_1130renperiod.mjs 4173
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4173'; const r = {}; const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('pageerror', String(e).slice(0, 200)); r.no_pageerror = false; }); r.no_pageerror = true;
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '1'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'print', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 600 }).catch(() => {});
const openEd = async () => { await page.locator('[data-testid="cb-input-hub"]').click(); await page.waitForTimeout(400); await page.locator('[data-testid="cb-hub-renraku"]').click(); await page.waitForTimeout(700); return (await page.getByText('連絡事項の編集', { exact: true }).count()) > 0; };
const T = (k) => page.locator(`[data-testid="renraku-period-${k}"]`);
const dark = async (k) => /bg-slate-800/.test(await T(k).getAttribute('class') || '');
const pick = (k) => page.locator(`[data-testid="renraku-period-picker-${k}"]`);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const jp = (d) => `令和${d.getFullYear() - 2018}年${d.getMonth() + 1}月${d.getDate()}日`;
try {
  r.a1_editor_opens = await openEd();
  // ① 何も決めていない/1週間 の状態から「期間選択」
  await T('week-all').click(); await page.waitForTimeout(200);
  r.a2_week_no_picker = (await pick('all').count()) === 0 && await dark('week-all');
  await T('custom-all').click(); await page.waitForTimeout(300);
  r.a3_custom_shows_picker = (await pick('all').count()) === 1; r.a4_custom_active_not_week = await dark('custom-all') && !(await dark('week-all'));
  // ② カレンダーで来月 3 日〜20 日を選ぶ
  const now = new Date(); const d1 = new Date(now.getFullYear(), now.getMonth() + 1, 3), d2 = new Date(now.getFullYear(), now.getMonth() + 1, 20);
  await pick('all').locator('div[style*="cursor"]').first().click(); await page.waitForTimeout(300);
  await pick('all').locator('button', { hasText: '›' }).click(); await page.waitForTimeout(200);
  const cell = (n) => pick('all').locator('div').filter({ hasText: new RegExp('^' + n + '$') }).last();
  await cell(3).click(); await page.waitForTimeout(150); await cell(20).click(); await page.waitForTimeout(400);
  const txt = (await pick('all').innerText()).replace(/\s+/g, ''); console.log('picked:', txt.slice(0, 60));
  r.a5_range_picked = txt.includes(jp(d1)) && txt.includes(jp(d2)); r.a6_still_custom = (await pick('all').count()) === 1 && await dark('custom-all');
  // ③ 「本日のみ」→「期間選択」でも欄が出る(前は「本日のみ」のまま)
  await T('today-all').click(); await page.waitForTimeout(200); r.a7_today_no_picker = (await pick('all').count()) === 0 && await dark('today-all');
  await T('custom-all').click(); await page.waitForTimeout(300); r.a8_today_to_custom = (await pick('all').count()) === 1 && !(await dark('today-all'));
  // ④ もう一度 来月 3〜20 日にして、本文を入れて保存 → 開き直すと期間が残っていて「期間選択」
  await pick('all').locator('div[style*="cursor"]').first().click(); await page.waitForTimeout(300);
  await pick('all').locator('button', { hasText: '›' }).click(); await page.waitForTimeout(200);
  await cell(3).click(); await page.waitForTimeout(150); await cell(20).click(); await page.waitForTimeout(400);
  // ⑤ 個別は別々(全員で「期間選択」にしても、個別には欄が出ない)
  const indKey = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-testid^="renraku-period-custom-"]')].map(x => x.getAttribute('data-testid').replace('renraku-period-custom-', '')); return e.find(k => k !== 'all') || ''; });
  if (indKey) { r.a9_individual_separate = (await pick(indKey).count()) === 0; await T('custom-' + indKey).click(); await page.waitForTimeout(300); r.a10_individual_custom = (await pick(indKey).count()) === 1 && (await pick('all').count()) === 1; await T('today-' + indKey).click(); await page.waitForTimeout(200); }
  const ed = page.locator('.renraku-editor').first(); await ed.click(); await page.keyboard.type('検査のお知らせ'); await page.waitForTimeout(200);
  await page.locator('button', { hasText: /^保存$/ }).last().click(); await page.waitForTimeout(1200);
  r.a11_reopen = await openEd(); const txt2 = (await pick('all').count()) ? (await pick('all').innerText()).replace(/\s+/g, '') : ''; console.log('after reopen:', txt2.slice(0, 60));
  r.a12_saved_range_kept = txt2.includes(jp(d1)) && txt2.includes(jp(d2)) && await dark('custom-all');
  const saved = await page.evaluate(() => { try { const k = Object.keys(localStorage).find(x => /tsumugi/i.test(x) && /"contactBookConfig"/.test(localStorage.getItem(x) || '')); const j = k ? JSON.parse(localStorage.getItem(k)) : null; const a = j && j.contactBookConfig && (j.contactBookConfig.renrakuAll || j.contactBookConfig.renraku || null); return a ? { from: a.from, until: a.until } : null; } catch { return null; } });
  console.log('saved (参考):', JSON.stringify(saved), 'want', iso(d1), iso(d2));
} catch (e) { console.log('ERROR', String(e && e.stack || e).slice(0, 500)); r.no_error = false; }
const ng = Object.keys(r).filter(k => !r[k]); console.log(JSON.stringify(r, null, 1)); console.log(ng.length ? 'NG ' + ng.join(',') : 'ALL OK ' + Object.keys(r).length); await b.close(); process.exit(ng.length ? 1 : 0);
