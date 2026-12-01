// 2026-12-01 本部「利用者マスタで徒歩を選べなくなった？ 徒歩の方が『送りを座席表で決める』で毎回 未割り当て(席が決まっていない方)に入る」の検査(見本ビルド)
//   M 利用者マスタ サービス提供内容「乗車にかかる時間」: 「徒歩」が PC・iPad(縦/横)・スマホのどれでも見えて選べる
//   A きょうの送迎表(保存済み・送りは座席表): 迎えが徒歩の方(手で徒歩に入れた方 W・マスタが徒歩であとから増えた方 M)は、送りも「徒歩」に入る(席が決まっていない方に出ない)
//     → 席が決まっていない方へ手で戻すと、戻したまま(開き直しても) → 徒歩へ運び直せる
//   B 前の日の送迎表は変えない(席が決まっていない方のまま)
//   C 基本の送迎表(送りに徒歩の方が入っていない)から作る来週の下書きでも、送りは徒歩
//   D 日誌に入る送りの印も「徒歩」
//   使い方: node chk/chk_1201walk.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const SIZES = { PC, 'iPad縦': { viewport: { width: 768, height: 1024 }, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }, 'iPad横': { viewport: { width: 1024, height: 768 }, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' },
  'スマホ': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' } };
const isoL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 送迎表は日曜を出さない → 日曜に回したときは次の月曜で見る
const now = new Date(); if (now.getDay() === 0) now.setDate(now.getDate() + 1); const today = isoL(now);
const past = new Date(now); past.setDate(past.getDate() - 1); if (past.getDay() === 0) past.setDate(past.getDate() - 1); const PAST = isoL(past);
const nxt = new Date(now); nxt.setDate(nxt.getDate() + 7); const NEXT = isoL(nxt);
const baseIso = (dow) => { const d = new Date('2099-01-05T00:00:00'); d.setDate(d.getDate() + (dow === 0 ? 6 : dow - 1)); return isoL(d); };

const boot = async (opt, view, date) => { const ctx = await b.newContext(opt); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.push(['pageerror', false]); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, date, today, PAST, NEXT, BASEK]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const all = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate); const ps = all.slice(0, 5); all.slice(5).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '6' }]; d.transportPlans = {}; d.diaryLogs = {}; d.monthlyShifts = {}; d.records = (d.records || []).filter(r => ![today, PAST, NEXT].includes(r.date));
    ps.forEach((p, i) => { p.pauseHistory = []; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.status = '利用中'; p.address = `架空市見本町${i + 1}-2-3`; p.pickupMinutes = ''; p.dropMinutes = ''; p.pickupTimes = {}; });
    const [A, B, C, W, M] = ps.map(p => p.id); ps[4].pickupMinutes = 'walk'; // M = マスタが徒歩(保存済みの送迎表には入っていない=あとから増えた方)
    const mk = () => ({ cars: { c1: [A, B, C].map((pid, i) => ({ pid, t: `8:${30 + i * 5}`, mark: false })) }, walkers: [{ pid: W, t: '徒歩' }], others: [], un: [], memo: '', driver: {}, dropMode: 'custom',
      drop: { cars: { c1: [A, B, C].map((pid, i) => ({ pid, seat: i })) }, walkers: [], others: [], depart: {}, departAuto: {} }, _savedAt: Date.now() - 60000 });
    d.transportPlans[`${today}_AM`] = mk(); d.transportPlans[`${PAST}_AM`] = mk(); d.transportPlans[BASEK] = mk(); // 来週(NEXT)は保存なし=基本の送迎表から下書き
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view.v, pid: view.p != null ? ps[view.p].id : null, date, ampm: 'AM', t: Date.now() }));
    return { A, B, C, W, M }; }, [view, date, today, PAST, NEXT, `${baseIso(nxt.getDay())}_AM`]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx }; };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const nameOf = (page, id) => page.evaluate((id) => JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(p => p.id === id).name, id);
// 座席表の「席が決まっていない方」と「徒歩」の欄の字
const zones = (page) => page.evaluate(() => { const m = document.querySelector('[data-testid="tp-seat-notyet"]'); const root = m ? m.parentElement : null; const w = root ? root.querySelector('[data-tpdrop="d:walk"]') : null; return { ny: m ? m.innerText : null, walk: w ? w.innerText : null }; });
const MW = 'xpath=//*[@data-testid="tp-seat-notyet"]/..//*[@data-tpdrop="d:walk"]'; // 座席表の小窓の中の「徒歩」の欄(後ろの送迎表にも同じ欄がある)
const drag = async (page, fromSel, toSel) => { const src = page.locator(fromSel).first(); await src.scrollIntoViewIfNeeded(); const sb = await src.boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await page.mouse.down(); await page.waitForTimeout(550); await page.mouse.move(sb.x + sb.width / 2 + 6, sb.y + sb.height / 2 + 6, { steps: 3 }); await page.waitForTimeout(250);
  const tb = await page.locator(toSel).first().boundingBox(); // つかんだあとに測る(つかむと「ここへ」が出て下の欄の位置が変わる)
  await page.mouse.move(tb.x + Math.min(tb.width - 10, 200), tb.y + tb.height / 2, { steps: 14 }); await page.waitForTimeout(250); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}_${Date.now()}.png` }); await page.mouse.up(); await page.waitForTimeout(900); };

// ===== M 利用者マスタ: 「徒歩」が見えて選べる =====
for (const [nm, opt] of Object.entries(SIZES)) { const { page, ids, ctx } = await boot(opt, { v: 'master', p: 0 }, today);
  // 幅の狭い画面は名簿の引き出しが前に出ている → 後ろの幕を押して閉じる
  await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(600);
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600);
  const bt = page.locator('[data-testid="pm-pick-min"]:visible').first(); await bt.scrollIntoViewIfNeeded(); await bt.click(); await page.waitForTimeout(350);
  const i = await page.evaluate(() => { const pop = document.querySelector('[data-testid="pm-pick-min-pop"]'); if (!pop) return null; const lb = pop.querySelector('[role="listbox"]').getBoundingClientRect(); const o = pop.querySelector('[data-testid="pm-pick-min-opt"][data-value="walk"]'); if (!o) return { has: false }; const r = o.getBoundingClientRect();
    return { has: true, t: o.innerText.trim().slice(0, 4), vis: r.top >= lb.top - 0.5 && r.bottom <= lb.bottom + 0.5 && r.bottom <= window.innerHeight + 0.5 && r.height >= 43.5 }; });
  ok(`M1 ${nm}: 「乗車にかかる時間」を押すと「徒歩」が見える(送らなくても)`, !!i && i.has && i.vis && /徒歩/.test(i.t), i);
  await page.locator('[data-testid="pm-pick-min-opt"][data-value="walk"]').click(); await page.waitForTimeout(300);
  const t = await bt.innerText(); ok(`M2 ${nm}: 選ぶと欄に「徒歩…」と出る`, /徒歩/.test(t));
  if (nm === 'PC') { await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800); const p = (await data(page)).patients.find(x => x.id === ids.A); ok('M3 保存すると利用者に入る(walk)', p.pickupMinutes === 'walk', p.pickupMinutes); }
  await ctx.close(); }

// ===== A きょうの送迎表 =====
// 画面は縦に長く(つかんだまま下の端 70px に近づくと小窓が自動で動き、落とす先がずれるため)
{ const { page, ids, ctx } = await boot({ ...PC, viewport: { width: 1366, height: 1300 } }, { v: 'transport' }, today); const nW = await nameOf(page, ids.W), nM = await nameOf(page, ids.M);
  await page.getByTestId(`tp-seatbtn-${today}-AM`).first().click(); await page.waitForTimeout(900);
  let z = await zones(page);
  ok('A1 手で徒歩に入れた方: 席が決まっていない方に出ない・送りの「徒歩」に出る', !!z.ny && !z.ny.includes(nW) && !!z.walk && z.walk.includes(nW), { ny: z.ny && z.ny.includes(nW), walk: z.walk && z.walk.includes(nW) });
  ok('A2 マスタが徒歩であとから増えた方: 同じく送りの「徒歩」に出る', !!z.ny && !z.ny.includes(nM) && !!z.walk && z.walk.includes(nM));
  ok('A3 開いただけでは保存しない(送りの徒歩は空のまま)', ((await data(page)).transportPlans[`${today}_AM`].drop.walkers || []).length === 0);
  // 徒歩 → 席が決まっていない方 へ手で戻す
  await drag(page, `${MW} >> [data-tpdrag="1"]`, '[data-testid="tp-seat-notyet"]');
  z = await zones(page); let pl = (await data(page)).transportPlans[`${today}_AM`]; const moved = [ids.W, ids.M].find(id => (pl.drop.walkOff || []).includes(id)); const nMv = moved === ids.W ? nW : nM; const other = moved === ids.W ? ids.M : ids.W;
  ok('A4 手で「席が決まっていない方」へ戻すと、戻したまま(自動で徒歩に入れ直さない)', !!moved && !!z.ny && z.ny.includes(nMv) && !(pl.drop.walkers || []).some(m => m.pid === moved), { off: pl.drop.walkOff, ny: z.ny && z.ny.includes(nMv || '?') });
  ok('A5 もう 1 人の徒歩の方は、送りの徒歩に入って保存されている', (pl.drop.walkers || []).some(m => m.pid === other));
  ok('A6 車の方の席はそのまま', JSON.stringify((pl.drop.cars.c1 || []).map(m => [m.pid, m.seat])) === JSON.stringify([[ids.A, 0], [ids.B, 1], [ids.C, 2]]));
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.getByTestId(`tp-seatbtn-${today}-AM`).first().click(); await page.waitForTimeout(900);
  z = await zones(page); ok('A7 開き直しても、戻した方は「席が決まっていない方」のまま', !!z.ny && z.ny.includes(nMv));
  await drag(page, `[data-testid="tp-seat-notyet"] [data-tpdrag="1"]`, MW);
  z = await zones(page); pl = (await data(page)).transportPlans[`${today}_AM`];
  ok('A8 徒歩へ運び直せる', !!z.walk && z.walk.includes(nMv) && (pl.drop.walkers || []).some(m => m.pid === moved) && !z.ny.includes(nMv), { walk: !!z.walk && z.walk.includes(nMv), saved: (pl.drop.walkers || []).map(m => m.pid), off: pl.drop.walkOff, ny: z.ny.includes(nMv), cars: (pl.drop.cars.c1 || []).length });
  await ctx.close(); }

// ===== B 前の日は変えない =====
{ const { page, ids, ctx } = await boot(PC, { v: 'transport' }, PAST); const nW = await nameOf(page, ids.W);
  const bt = page.getByTestId(`tp-seatbtn-${PAST}-AM`).first();
  if (await bt.count()) { await bt.click(); await page.waitForTimeout(900); const z = await zones(page); ok('B1 前の日の送迎表は変えない(席が決まっていない方のまま)', !!z.ny && z.ny.includes(nW) && !(z.walk || '').includes(nW)); }
  else ok('B1 前の日の送迎表が開けた', false, PAST);
  await ctx.close(); }

// ===== C 基本の送迎表から作る来週の下書き =====
{ const { page, ids, ctx } = await boot(PC, { v: 'transport' }, NEXT); const nW = await nameOf(page, ids.W), nM = await nameOf(page, ids.M);
  ok('C0 来週のその日は保存なし(下書き)', !(await data(page)).transportPlans[`${NEXT}_AM`]);
  const bt = page.getByTestId(`tp-seatbtn-${NEXT}-AM`).first();
  if (await bt.count()) { await bt.click(); await page.waitForTimeout(900); const z = await zones(page);
    ok('C1 基本の送迎表の送りに入っていない徒歩の方も、下書きで送りの「徒歩」に出る', !!z.ny && !z.ny.includes(nW) && !!z.walk && z.walk.includes(nW));
    ok('C2 マスタが徒歩の方も同じ', !!z.ny && !z.ny.includes(nM) && !!z.walk && z.walk.includes(nM)); }
  else ok('C1 来週の送迎表が開けた', false, NEXT);
  await ctx.close(); }

// ===== D 日誌に入る送りの印 =====
{ const { page, ids, ctx } = await boot(PC, { v: 'diary' }, today);
  await page.locator('button', { hasText: /^AM$/ }).first().click().catch(() => {}); await page.waitForTimeout(700);
  await page.locator('button:visible', { hasText: /^保存$/ }).first().click().catch(() => {}); await page.waitForTimeout(1800);
  const ls = (await data(page)).diaryLogs || {}; const k = Object.keys(ls).find(k => k.startsWith(today) && /AM/.test(k)); const lg = k ? ls[k] : null;
  ok('D1 日誌の送り: 徒歩の方に「徒歩」の印(車の方は車)', !!lg && !!(lg.drop_walk || {})[String(ids.W)] && !!(lg.pick_walk || {})[String(ids.W)] && !!(lg.drop || {})[`${ids.A}_c1`], lg ? { dw: lg.drop_walk, src: lg._tpSrc } : null);
  await ctx.close(); }

await b.close();
const bad = R.filter(x => !x[1]); console.log(`\n${R.length - bad.length}/${R.length} PASS` + (bad.length ? '  FAIL: ' + bad.map(x => x[0]).join(' / ') : ''));
process.exit(bad.length ? 1 : 0);
