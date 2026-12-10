// 2026-12-10 1210b / trial718(本部「提供記録入力で ◯ を押したあと、すぐ別の項目に ◯ を付けると空欄に戻る」):
//   1 つ目の ◯ の自動保存(約 1.2 秒後)とほぼ同時に 2 つ目の ◯ を押す。保存で店舗のデータが変わり、画面の作り直しが動く直前に押した入力が、
//   まだ描かれていない行から作った一覧で置きかえられて消えていた(直す前: 端末を 6 倍遅くして 2 ミリ秒きざみで 36 回のうち 3 回)。
//   押す時刻は画面の中の時計で合わせる(外から押すと、描き終わるのを待ってしまい当たらない)。どの回も 2 つとも ◯ のままなら通る
//   実行: node scripts/chk_1210exrace.mjs [port]   (FROM / TO / STEP = 自動保存の時刻からのずれ ミリ秒・RATE = 遅くする倍率)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const go = async (view) => { await page.evaluate((view) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, t: Date.now() })); }, view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
await go('record');
await page.locator('#record-table tr[data-rv-pid]').first().waitFor({ timeout: 10000 });
const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.RATE || 6) });
const pids = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].filter(tr => tr.getAttribute('data-rv-status') === '出席').map(tr => tr.getAttribute('data-rv-pid')));
const okIdx = (pid) => page.evaluate((pid) => [...document.querySelectorAll(`#record-table tr[data-rv-pid="${pid}"] input[readonly]:not([disabled])`)].map((c, i) => [i, c.getAttribute('placeholder') || '', c.value]).filter(x => /\d/.test(x[1]) && !x[2]).map(x => x[0]), pid);
const cellsOf = (pid) => page.locator(`#record-table tr[data-rv-pid="${pid}"] input[readonly]:not([disabled])`);
const kp = page.getByTestId('digital-keypad'); const circle = kp.locator('button', { hasText: /^○$/ }).first();
const vals = (pid, ia, ib) => page.evaluate(([pid, ia, ib]) => { const c = document.querySelectorAll(`#record-table tr[data-rv-pid="${pid}"] input[readonly]:not([disabled])`); return [c[ia].value, c[ib].value]; }, [pid, ia, ib]);
const FROM = Number(process.env.FROM || 0), TO = Number(process.env.TO || 70), STEP = Number(process.env.STEP || 2);
let k = 0, lost = 0, n = 0; const hits = [];
for (let dl = FROM; dl <= TO; dl += STEP) {
  let pid = null, ok = [];
  for (let j = 0; j < pids.length; j++) { pid = pids[(k + j) % pids.length]; ok = await okIdx(pid); if (ok.length >= 2) break; } k++;
  if (ok.length < 2) { console.log('欄が足りない'); break; }
  const ia = ok[0], ib = ok[1]; const cells = cellsOf(pid);
  // 画面の中で押す(押す時刻を画面の時計で合わせる。描いている最中に予約した押下は、描き終わった直後に届く)
  const inPageCircle = (delayFromT0) => page.evaluate((d) => new Promise(ok => { const go = () => { const bt = [...document.querySelectorAll('[data-testid="digital-keypad"] button')].find(x => (x.textContent || '').trim() === '○'); if (d == null) window.__t0 = performance.now(); bt.click(); ok(performance.now() - window.__t0); }; if (d == null) go(); else setTimeout(go, Math.max(0, window.__t0 + d - performance.now())); }), delayFromT0);
  await cells.nth(ia).click(); await kp.waitFor({ timeout: 8000 }); await inPageCircle(null); const tA = Date.now();
  await cells.nth(ib).click(); await kp.waitFor({ timeout: 8000 });
  const at = await inPageCircle(1200 + dl); const tB = tA + Math.round(at);
  await page.waitForTimeout(3500);
  const v = await vals(pid, ia, ib); n++; const bad = v[0] !== '○' || v[1] !== '○'; if (bad) { lost++; hits.push([dl, tB - tA, v.join('|')]); }
  console.log(dl, tB - tA, v.join('|'), bad ? 'LOST' : '');
}
console.log('消えた回', lost, '/', n, JSON.stringify(hits));
r.tried_enough = n >= 30; r.none_lost = lost === 0; r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
