// 2026-12-08: 画面の側の検査
//   ① 通知が遅れて届いた記録: 受ける側(sw-push.js)が端末に控えた分を、画面を開いたときに診断の大事な記録(push-lag)へ。60 秒より遅れた分だけ・読んだら空にする
//   ② ご家族のページ(/?family)が開く(同意の控えをサーバーへ送る処理を足しても、画面が落ちない)
//   ③ ホームが出る・画面のエラーが無い
//   実行: node scripts/chk_1208ui.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
// ① 端末の控えを置いてから開き直す
const seeded = await page.evaluate(async () => {
  localStorage.removeItem('tsumugiSyncImp_v1');
  const ts = new Date(2026, 11, 7, 13, 45, 3).getTime();
  const list = [
    { tag: 'tsumugi-b-e1-2026-12-07', ts, got: ts + 5000, lag: 5, late: 0 },
    { tag: 'tsumugi-b-e1-2026-12-07', ts, got: ts + 717000, lag: 717, late: 0 },
    { tag: 'tsumugi-b-e2-2026-12-07', ts, got: ts + 1830000, lag: 1830, late: 1 },
  ];
  const c = await caches.open('tsu-push-log'); await c.put('/__tsu_push_log', new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
  return !!(await c.match('/__tsu_push_log'));
});
r.seeded = seeded === true;
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(8000);
const got = await page.evaluate(async () => { const c = await caches.open('tsu-push-log'); const left = !!(await c.match('/__tsu_push_log')); let imp = []; try { imp = JSON.parse(localStorage.getItem('tsumugiSyncImp_v1') || '[]'); } catch {} return { left, imp: imp.filter(x => x && x.ev === 'push-lag') }; });
r.lag_logged_only_late = got.imp.length === 2;
r.lag_detail = got.imp.length === 2 && /"k":"b"/.test(got.imp[0].d) && /"sent":"13:45"/.test(got.imp[0].d) && /"lag":717/.test(got.imp[0].d) && !/late/.test(got.imp[0].d) && /"lag":1830/.test(got.imp[1].d) && /"late":1/.test(got.imp[1].d);
r.lag_no_names = got.imp.every(x => !/e1|e2|担当|会議/.test(x.d));
r.lag_cache_cleared = got.left === false;
// 画面に戻ったときも読む(もう無いので増えない)
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(500);
r.lag_no_dup = (await page.evaluate(() => JSON.parse(localStorage.getItem('tsumugiSyncImp_v1') || '[]').filter(x => x.ev === 'push-lag').length)) === 2;
// ③ ホームが出ている
r.home_ok = (await page.locator('body').innerText()).length > 200;
// ② ご家族のページ
const p2 = await ctx.newPage(); const errs2 = []; p2.on('pageerror', e => { errs2.push(e.message.slice(0, 200)); console.log('PAGEERROR family', e.message.slice(0, 200)); });
await p2.goto(`http://localhost:${PORT}/?family`, { waitUntil: 'networkidle' }); await p2.waitForTimeout(1500);
const t2 = await p2.locator('body').innerText();
r.family_page_opens = /ログイン/.test(t2) && errs2.length === 0;
r.no_page_error = errs.length === 0;
await b.close();
const bad = Object.keys(r).filter(k => r[k] !== true);
console.log(JSON.stringify(r, null, 1)); if (bad.length) console.log('imp:', JSON.stringify(got.imp)); console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL PASS (${Object.keys(r).length})`);
process.exit(bad.length ? 1 : 0);
