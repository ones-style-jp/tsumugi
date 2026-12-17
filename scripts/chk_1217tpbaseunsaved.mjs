// 2026-12-17 本部「基本の送迎表でも利用者を動かさないと下書きが消えずに残っていた」(南水元店 1/6 から水午前が全員未割当)
//   原因: 基本の送迎表で動かさなかった曜日は保存されず「基本」と数えられなかった → 先の週は前の週の送迎表を最大 8 週たどるだけで、それを過ぎると全員未割当
//   ① 基本の送迎表を保存していない曜日でも、10 週先が基本の送迎表の画面の並びで車に入る(未割当なし)
//   ② 基本の送迎表を開くと、保存していない曜日を画面の並びのまま控える(_savedAt 1)
//   ③ 控えたあとも 10 週先は車に入る ④ 手で保存した曜日(別の曜日)はそのまま
//   実行: node scripts/chk_1217tpbaseunsaved.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const t = new Date(); t.setHours(0, 0, 0, 0); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1); const dow = t.getDay();
  const far = new Date(t); far.setDate(t.getDate() + 70); const dow2 = dow === 1 ? 2 : 1;
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; d.monthlyShifts = {}; d.transportPlans = {};
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const ids = {};
  ['A', 'B', 'C', 'E'].forEach((k, i) => { const p = act[i]; p.pauseHistory = []; p.scheduleAmPm = ['', '', '', '', '', '', '']; if (k === 'E') p.scheduleAmPm[dow2] = 'AM'; else p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; ids[k] = p.id; });
  act.slice(4).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; const now = Date.now();
  const tplOf = (w) => { const x = new Date('2099-01-05T00:00:00'); x.setDate(x.getDate() + (w === 0 ? 6 : w - 1)); return iso(x); };
  d.transportPlans[`${iso(t)}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:30' }, { pid: ids.B, t: '8:40' }, { pid: ids.C, t: '8:50' }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: now - 60000 };
  d.transportPlans[`${tplOf(dow2)}_AM`] = { cars: { [carId]: [{ pid: ids.E, t: '9:00' }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: now - 86400000 }; // 別の曜日だけ手で保存した基本
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(now));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso(far), ampm: 'AM', t: Date.now() }));
  return { ids, far: iso(far), tplDow: tplOf(dow), tplDow2: tplOf(dow2), saved2: now - 86400000 }; });
const open = async (date) => { await page.evaluate((date) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date, ampm: 'AM', t: Date.now() })), date); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const inCar = async (iso) => (await page.locator(`[data-tpdrop="un"][data-tpiso="${iso}"][data-tpslot="AM"]`).count()) === 0 && (await page.locator(`[data-tprow][data-tpiso="${iso}"][data-tppid="${S.ids.B}"]`).count()) > 0;
await open(S.far);
r.far_in_car_before_open_base = await inCar(S.far);
const tplBefore = await page.evaluate((k) => !!(JSON.parse(localStorage.getItem('daycareAppData_v3')).transportPlans || {})[k], `${S.tplDow}_AM`);
r.not_saved_yet = !tplBefore;
await open('2099-01-05'); await page.waitForTimeout(1500);
const tp = await page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')).transportPlans || {});
const kept = tp[`${S.tplDow}_AM`];
r.base_kept_on_open = !!kept && kept._savedAt === 1 && Object.values(kept.cars || {}).flat().length === 3;
r.manual_base_untouched = tp[`${S.tplDow2}_AM`] && tp[`${S.tplDow2}_AM`]._savedAt === S.saved2;
await open(S.far);
r.far_in_car_after = await inCar(S.far);
r.no_pageerror = errs.length === 0;
console.log(S.far, r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
