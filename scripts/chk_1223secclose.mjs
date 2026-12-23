// 2026-12-23(本部「各種設定の 事業所情報などで 下の項目を開いて、ほかの画面へ行って戻ってきても まだ開いている。毎回 自動で閉じて」)
//   各種設定を開き直したら 左の項目の下の見出しは 全部 閉じている(端末に覚えない)
//   実行: node chk/chk_1223secclose.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, name, extra) => { if (c) { ok++; console.log('  ok  ', name); } else { ng++; console.log('  NG  ', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const w = (ms) => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch();
for (const [tag, vp] of [['PC', { width: 1366, height: 900 }], ['iPad', { width: 1024, height: 768 }]]) {
  const ctx = await b.newContext({ viewport: vp, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: tag === 'iPad' }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(700);
  await page.evaluate(() => { localStorage.setItem('tsumugiSettingsOpenTabs', JSON.stringify(['facility', 'system'])); localStorage.setItem('tsumugiSidebarOpen', '1'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() })); }); // 前の版が覚えていた「開いている項目」
  await page.reload({ waitUntil: 'networkidle' }); await w(2000);
  const exp = () => page.evaluate(() => [...document.querySelectorAll('[data-testid^="settings-vtab-"][aria-expanded]')].map(e => [e.getAttribute('data-testid').replace('settings-vtab-', ''), e.getAttribute('aria-expanded')]));
  const openIds = async () => (await exp()).filter(x => x[1] === 'true').map(x => x[0]);
  const secN = () => page.locator('[data-testid^="settings-sec-"]').count();
  R((await exp()).length >= 3 && (await openIds()).length === 0 && await secN() === 0, `${tag} 各種設定を開いたとき: 下の項目は 全部 閉じている(前の版の覚えがあっても)`, await exp());
  R(await page.evaluate(() => localStorage.getItem('tsumugiSettingsOpenTabs')) === null, `${tag} 前の版の覚えは 片付ける`);
  await page.getByTestId('settings-vtab-facility').click(); await w(600);
  R((await openIds()).join() === 'facility' && await secN() >= 2, `${tag} 事業所情報を押すと 下の項目が開く`, await openIds());
  await page.getByTestId('settings-vtab-system').click(); await w(600);
  R((await openIds()).join() === 'system', `${tag} ほかの項目を押すと そちらだけ開く`, await openIds());
  // ほかの画面(利用者マスタ管理)へ行って 戻る
  const side = async (label) => { const bt = page.locator('aside button:visible, nav button:visible', { hasText: label }).first(); if (!(await bt.count())) { const m = page.locator('button[aria-label*="メニュー"]:visible').first(); if (await m.count()) { await m.click(); await w(400); } } await page.locator('button:visible', { hasText: label }).first().click(); await w(1500); };
  await side('利用者マスタ管理');
  R(await page.getByTestId('settings-vtabs').count() === 0, `${tag} 利用者マスタ管理へ移った`);
  await side('各種設定');
  R(await page.getByTestId('settings-vtabs').count() === 1 && (await openIds()).length === 0 && await secN() === 0, `${tag} 戻ってくると 下の項目は 閉じている`, await openIds());
  R(await page.evaluate(() => localStorage.getItem('tsumugiSettingsOpenTabs')) === null, `${tag} 開いた項目は 端末に覚えない`);
  await page.getByTestId('settings-vtab-facility').click(); await w(500); await page.getByTestId('settings-vtab-facility').click(); await w(500);
  R((await openIds()).length === 0, `${tag} 開いた項目を もう一度押すと 閉じる(今までどおり)`);
  await ctx.close(); }
await b.close();
console.log(`\n結果: ok ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
