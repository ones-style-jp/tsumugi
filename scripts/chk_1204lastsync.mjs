// 2026-12-04 trial687 本部「画面右上の『最終更新: 端末 · 日時』を押したら変更ログが開くように」
//   ① 右上の最終更新を押すと変更ログが開く ② 端末名の設定へは移らない
//   実行: node chk/chk_1204lastsync.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d._lastSync = { device: '見本の端末', at: new Date().toISOString() }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dashboard', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const el = page.getByTestId('hdr-last-sync');
ok(await el.isVisible().catch(() => false), '右上に最終更新が出ている');
const before = await page.locator('body').innerText();
await el.click(); await page.waitForTimeout(800);
const after = await page.locator('body').innerText();
const opened = (after.match(/変更ログ/g) || []).length > (before.match(/変更ログ/g) || []).length;
ok(opened, '① 押すと変更ログが開く');
ok(!/端末名/.test(after.split('\n').slice(0, 5).join('')) , '② 端末名の設定へは移らない');
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
