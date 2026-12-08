// 2026-12-08 trial709(本部「PC でログインして全画面になるとサイドバーが消える。消えないように」)
//   窓の幅が 1024px 未満 → 1024px 以上(全画面・最大化)になったとき:
//   ① PC: 小さめの窓で開いて全画面 → サイドバーが出る(覚えが無い・「開く」を覚えている)
//   ② PC: 全画面 → Esc で小さめ → もう一度全画面 → 出る / 一瞬せまくなっても広がれば出る
//   ③ PC: 「閉じる」を覚えているときは閉じたまま(自分で閉じた方はそのまま)
//   ④ せまい幅で三本線を押して閉じても「閉じる」を覚えない → 全画面で出る / 広い幅で閉じたら覚える
//   ⑤ 提供記録の全画面のあいだは開かない
//   ⑥ iPad は今までどおり(回しても自動では開かない)
//   実行: node scripts/chk_1208side.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const side = (page) => page.evaluate(() => { const el = document.querySelector('[data-testid="app-sidebar"]'); if (!el) return 'none'; const q = el.getBoundingClientRect(); return (q.width > 100 && q.right > 50 && getComputedStyle(el).opacity !== '0') ? 'open' : 'closed'; });
const start = async (w0, pref, tablet) => { const ctx = await b.newContext({ viewport: { width: w0, height: 760 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(tablet ? { hasTouch: true } : {}) }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 160)); console.log('PAGEERROR', e.message.slice(0, 160)); });
  // iPad の見分け(つむぎは platform と指の数で見る)をまねる
  if (tablet) await page.addInitScript(() => { try { Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); } catch {} });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.evaluate((p) => { if (p == null) localStorage.removeItem('tsumugiSidebarOpen'); else localStorage.setItem('tsumugiSidebarOpen', p); }, pref); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(900); }
  await page.getByTestId('tsu-rotate-ok').click({ timeout: 400 }).catch(() => {});
  return { ctx, page }; };
const to = async (page, w) => { await page.setViewportSize({ width: w, height: w > 1500 ? 1080 : 760 }); await page.waitForTimeout(700); return side(page); };
const pref = (page) => page.evaluate(() => localStorage.getItem('tsumugiSidebarOpen'));
// ①
{ const { ctx, page } = await start(900, null); r.a1_small_closed = (await side(page)) === 'closed'; r.a1_full_opens = (await to(page, 1920)) === 'open'; await ctx.close(); }
{ const { ctx, page } = await start(900, '1'); r.a1_remembered_open = (await to(page, 1920)) === 'open'; await ctx.close(); }
// ②
{ const { ctx, page } = await start(1920, null); r.a2_full_open = (await side(page)) === 'open'; r.a2_esc_small_closed = (await to(page, 900)) === 'closed'; r.a2_full_again_opens = (await to(page, 1920)) === 'open'; await ctx.close(); }
{ const { ctx, page } = await start(1280, null); await to(page, 800); r.a2_narrow_then_full_opens = (await to(page, 1920)) === 'open'; await ctx.close(); }
// ③
{ const { ctx, page } = await start(900, '0'); r.a3_closed_stays = (await to(page, 1920)) === 'closed'; await ctx.close(); }
// ④
{ const { ctx, page } = await start(900, null); const tg = page.getByTestId('hdr-side-toggle');
  await tg.click(); await page.waitForTimeout(500); const o = await side(page);
  await page.mouse.click(880, 400); await page.waitForTimeout(500); // 幕を押して閉じる
  const c = await side(page);
  await tg.click(); await page.waitForTimeout(500); await page.mouse.click(880, 400); await page.waitForTimeout(500);
  r.a4_narrow_toggle_not_saved = o === 'open' && c === 'closed' && (await pref(page)) == null;
  r.a4_then_full_opens = (await to(page, 1920)) === 'open';
  await page.getByTestId('hdr-side-toggle').click(); await page.waitForTimeout(500);
  r.a4_wide_close_saved = (await side(page)) === 'closed' && (await pref(page)) === '0';
  await to(page, 900); r.a4_closed_pref_respected = (await to(page, 1920)) === 'closed';
  await page.getByTestId('hdr-side-toggle').click(); await page.waitForTimeout(500);
  r.a4_wide_open_saved = (await side(page)) === 'open' && (await pref(page)) === '1'; await ctx.close(); }
// ⑤
{ const { ctx, page } = await start(900, null); await page.evaluate(() => { window.__tsuRecFs = true; }); r.a5_record_full_stays = (await to(page, 1920)) === 'closed'; await ctx.close(); }
// ⑥
{ const { ctx, page } = await start(820, null, true); r.a6_ipad_rotate_stays = (await to(page, 1180)) === 'closed'; await ctx.close(); }
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
