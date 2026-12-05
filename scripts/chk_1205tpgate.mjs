// 2026-12-05 trial695(電波が無いときの総点検): 送迎表の「自動の書き込み」は、クラウドと同じ内容だと確かめられた端末だけ
//   ① 確かめられないあいだ(window.__tsuInSyncNow が false)は、休みの自動反映も配布の控え(_base)も書かない
//   ② そのあいだも、手で押す「連絡済」は保存される。コマ全体の時刻(_savedAt)は進めない(方ごとの時刻で合わせる)
//   ③ 確かめられたら、数秒のうちに休みの自動反映と配布の控えが入る
//   実行: node scripts/chk_1205tpgate.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {};
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
// 見本の画面にはクラウドが無いので、確かめの関数を検査用のものに差し替える(アプリ側の代入は受け流す)
await ctx.addInitScript(() => { try { if (sessionStorage.getItem('chkGateOpen') === '1') window.__gateOpen = true; Object.defineProperty(window, '__tsuInSyncNow', { configurable: true, get() { return () => !!window.__gateOpen; }, set() {} }); } catch {} });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const t2 = new Date(t); t2.setDate(t.getDate() + 2); if (t2.getDay() === 0) t2.setDate(t2.getDate() + 1); const dow = t.getDay(), dow2 = t2.getDay();
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; d.ticketRecords = (d.ticketRecords || []).filter(x => !(x && x.year === t.getFullYear())); d.transportPlans = {}; d.monthlyShifts = {};
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const ids = {};
  ['A', 'B', 'C', 'D'].forEach((k, i) => { const p = act[i]; p.pauseHistory = []; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleAmPm[dow2] = 'AM'; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.name = `検${k}三郎`; p.pickupMinutes = ''; p.dropTimeOn = false; ids[k] = p.id; });
  act.slice(4).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; const today = iso(t), day2 = iso(t2); const now = Date.now();
  // C は今日 欠席 → 自動で外れるはず(確かめられてから)
  d.ticketRecords.push({ id: `tk_chk_c_${now}`, patientId: ids.C, date: `${t.getMonth() + 1}月${t.getDate()}日`, year: t.getFullYear(), status: '欠席', tokki: '体調不良', recorder: '', _savedAt: now - 3600000 });
  // 今日: 配布の控えでは A は 8:30、いまは 8:45(要連絡)
  d.transportPlans[`${today}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:45', mark: false }, { pid: ids.B, t: '8:40', mark: false }, { pid: ids.C, t: '8:50', mark: false }, { pid: ids.D, t: '9:00', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: now - 60000,
    _base: { cars: { [carId]: [{ pid: ids.A, t: '8:30' }, { pid: ids.B, t: '8:40' }, { pid: ids.C, t: '8:50' }, { pid: ids.D, t: '9:00' }] }, walkers: [], others: [], driver: {} }, _baseAt: now - 86400000 * 2, _baseId: 'chk', _chgAt: { [ids.A]: now - 60000 } };
  // あさって: 配布の控えがまだ無いコマ(開いただけで控えが付くはず・確かめられてから)
  d.transportPlans[`${day2}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:30', mark: false }, { pid: ids.B, t: '8:40', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: now - 50000 };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(now)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, t: Date.now(), ampm: 'AM' })); return { ids, today, day2, carId, sv: now - 60000, sv2: now - 50000 }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000);
const planOf = (key) => page.evaluate((k) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.transportPlans || {})[k] || null; }, key);
const inCar = (pl, pid) => Object.values((pl && pl.cars) || {}).flat().some(m => String(m.pid) === String(pid));
// ① 確かめられないあいだ: 8 秒待っても自動の書き込みは無い
await page.waitForTimeout(8000);
{ const p1 = await planOf(`${S.today}_AM`), p2 = await planOf(`${S.day2}_AM`);
  r.closed_gate_is_false = await page.evaluate(() => window.__tsuInSyncNow() === false);
  r.closed_no_auto_absence = inCar(p1, S.ids.C) && p1._savedAt === S.sv;
  r.closed_no_auto_base = !!p2 && !p2._base && p2._savedAt === S.sv2;
  if (!r.closed_no_auto_absence || !r.closed_no_auto_base) console.log('P1', JSON.stringify(p1).slice(0, 300), 'P2', JSON.stringify(p2).slice(0, 200)); }
// ② そのあいだも「連絡済」は押せて保存される。_savedAt は進まない
{ const dotA = page.getByTestId(`tp-dot-${S.today}-AM-${S.ids.A}`);
  r.dot_red = (await dotA.getAttribute('data-on')) === '1' && (await dotA.getAttribute('data-done')) === '0';
  await dotA.click(); await page.waitForTimeout(1200);
  const p1 = await planOf(`${S.today}_AM`); const td = ((p1 || {})._telDone || {})[S.ids.A];
  r.dot_done = (await dotA.getAttribute('data-done')) === '1';
  r.teldone_saved = !!(td && td.on === true && Number(td.t) > S.sv);
  r.teldone_no_savedAt_bump = !!p1 && p1._savedAt === S.sv && inCar(p1, S.ids.C);
  if (!r.teldone_saved || !r.teldone_no_savedAt_bump) console.log('P1b', JSON.stringify(p1).slice(0, 400)); }
// ③ 確かめられた → 数秒のうちに休みの自動反映と配布の控え
await page.evaluate(() => { window.__gateOpen = true; });
{ let ok = false; for (let i = 0; i < 10 && !ok; i++) { await page.waitForTimeout(1500); const p1 = await planOf(`${S.today}_AM`), p2 = await planOf(`${S.day2}_AM`); ok = !inCar(p1, S.ids.C) && !!(p2 && p2._base); }
  const p1 = await planOf(`${S.today}_AM`), p2 = await planOf(`${S.day2}_AM`);
  r.open_auto_absence = !inCar(p1, S.ids.C) && inCar(p1, S.ids.D) && inCar(p1, S.ids.A);
  r.open_auto_base = !!(p2 && p2._base && p2._baseAt && inCar(p2._base, S.ids.A) && inCar(p2._base, S.ids.B));
  const td = ((p1 || {})._telDone || {})[S.ids.A]; r.open_teldone_kept = !!(td && td.on === true);
  if (!r.open_auto_absence || !r.open_auto_base) console.log('P1c', JSON.stringify(p1).slice(0, 400), 'P2c', JSON.stringify(p2).slice(0, 300)); }
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
