// 2026-12-03 1203b ユーザー「スマホの勤務表で、日付を見ようと表を横にスライドすると月まで変わる(2月→3月)」
//   スマホ幅(393)で勤務表を開き、①表の中で左へスワイプ → 月は変わらない ②表の外(見出しの下の余白)で左へスワイプ → 翌月 ③日誌のカレンダーは今までどおり
//   実行: node chk/chk_1203rosterswipe.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 393, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'roster', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const month = () => page.getByTestId('roster-root').evaluate(r => (r.innerText.match(/(\d{4})年(\d{1,2})月/) || [])[0] || '');
// 指で左へ 160px(要素の真ん中から)
const swipe = (sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); const x = Math.min(r.left + r.width / 2, window.innerWidth - 20), y = r.top + Math.min(r.height / 2, 30);
  const mk = (cx) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk(x)], targetTouches: [mk(x)], changedTouches: [mk(x)] }));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk(x - 160)] }));
  return true; }, sel);
const m0 = await month(); console.log('month', m0);
const hasTable = await page.locator('[data-testid="roster-root"] table td').count();
ok(hasTable > 0, `勤務表の表がある (${hasTable})`);
const wide = await page.locator('[data-testid="roster-root"] table').evaluate(t => t.parentElement.scrollWidth > t.parentElement.clientWidth);
ok(wide, '表は横に流れる(スマホ幅で入りきらない)');
await swipe('[data-testid="roster-root"] table tbody td:nth-child(3)'); await page.waitForTimeout(500);
ok((await month()) === m0, `① 表の中の横スワイプでは月が変わらない (${await month()})`);
await swipe('[data-testid="roster-root"] .tsu-ph-cards > div:nth-child(2)'); await page.waitForTimeout(500);
const m1 = await month(); ok(m1 !== m0, `② 表の外の横スワイプでは月が変わる (${m0} → ${m1})`);
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
