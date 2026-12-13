// 2026-12-13 trial739: 欄を離れたときに保存する欄は、画面が隠れる / 再読み込み の前に「離れた」ことにして保存する(クラス在籍表の待ち・送迎表の時間)
//   実行: node chk/chk_1213blur.mjs [port]
import { chromium, devices } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const b = await chromium.launch();
const mk = async (vp) => { const ctx = await b.newContext({ ...(vp.viewport ? vp : { viewport: vp }), locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); const dlg = []; page.on('dialog', d => { dlg.push(d.message()); if (page.__dismiss) d.dismiss(); else d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
  return { ctx, page, dlg }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, p, x]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: p == null ? null : p, t: Date.now() })); Object.entries(x || {}).forEach(([k, val]) => sessionStorage.setItem(k, val)); }, [view, pid, extra]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const w = (page, ms) => page.waitForTimeout(ms);
const hide = (page) => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
const show = (page) => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });

// ===== A クラス在籍表の待ち: 欄を離れる前に 再読み込み / 画面が隠れる =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.classRosterWait = {}; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); });
  await go(page, 'class_roster'); await w(page, 1000);
  const ta = page.locator('textarea[placeholder="（空欄）"]');
  ok((await ta.count()) >= 2, `A 用意: 待ちの欄が出ている (${await ta.count()})`);
  const waits = async () => Object.values(((await data(page)).systemSettings || {}).classRosterWait || {}).filter(Boolean);
  await ta.nth(0).click(); await ta.nth(0).type('検査の待ち一', { delay: 30 }); await w(page, 300);
  ok((await waits()).length === 0, 'A 打っている途中は まだ保存されていない(欄を離れたときに保存する作り)');
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1200);
  ok(JSON.stringify(await waits()) === JSON.stringify(['検査の待ち一']), `A 欄を離れる前に再読み込み → 打った文が残る (${JSON.stringify(await waits())})`);
  const ta2 = page.locator('textarea[placeholder="（空欄）"]');
  await ta2.nth(1).click(); await ta2.nth(1).type('検査の待ち二', { delay: 30 }); await w(page, 300);
  await hide(page); await w(page, 800);
  ok((await waits()).sort().join('|') === ['検査の待ち一', '検査の待ち二'].sort().join('|'), `A 欄を離れる前に ほかのアプリへ(画面が隠れる) → 打った文が保存される (${JSON.stringify(await waits())})`);
  await show(page); await w(page, 300);
  ok((await ta2.nth(1).inputValue()) === '検査の待ち二', 'A 戻ったあと、欄の文はそのまま');
  await ctx.close(); }

// ===== B 送迎表の時間: 欄を離れる前に 再読み込み =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1);
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const act = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 2);
    act.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
    d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; d.transportPlans = d.transportPlans || {};
    d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [{ pid: act[0].id, t: '8:45', mark: false }, { pid: act[1].id, t: '9:00', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: Date.now() - 60000 };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() }));
    return { a: act[0].id, iso }; });
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  const saved = () => page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pl = (d.transportPlans || {})[`${S.iso}_AM`] || {}; const m = Object.values(pl.cars || {}).flat().find(x => String(x.pid) === String(S.a)); return m ? m.t : null; }, S);
  const inp = page.getByTestId(`tp-time-${S.a}`).first();
  ok((await inp.count()) > 0, 'B 用意: 送迎表に時間の欄が出ている');
  await inp.click(); await inp.fill(''); await inp.type('0815', { delay: 40 }); await w(page, 300);
  await page.reload({ waitUntil: 'networkidle' }); await w(page, 1500);
  ok((await saved()) === '8:15', `B 時間を打って、欄を離れる前に再読み込み → 8:15 が残る (${await saved()})`);
  await ctx.close(); }

// ===== C チェックの欄・ボタンには何もしない(隠れても 押した所はそのまま) =====
{ const { ctx, page } = await mk({ width: 1366, height: 900 });
  await go(page, 'dashboard'); await w(page, 800);
  const r = await page.evaluate(() => { const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'chk739c'; document.body.appendChild(c); c.focus(); let blurred = 0; c.addEventListener('blur', () => blurred++);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); const r1 = blurred;
    const t = document.createElement('input'); t.type = 'text'; document.body.appendChild(t); t.focus(); let b2 = 0; t.addEventListener('blur', () => b2++); document.dispatchEvent(new Event('visibilitychange')); return { chk: r1, txt: b2 }; });
  ok(r.chk === 0 && r.txt === 1, `C 画面が隠れたとき: チェックの欄はそのまま・文字の欄は「離れた」ことにする (${JSON.stringify(r)})`);
  await ctx.close(); }

await b.close(); console.log(fails ? `FAIL ${fails} / ${n}` : `ALL PASS ${n}`); process.exit(fails ? 1 : 0);
