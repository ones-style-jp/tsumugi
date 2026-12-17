// 2026-12-17 本部「送りの座席表でもその他を選んだら理由を入れられるように」
//   ① 座席表の「その他」の方に理由の選ぶ欄 ② 「早退」を選ぶと送りのその他の理由(drop.others[].why)に入る ③ 「その他（入力）」で自由に書ける
//   実行: node scripts/chk_1217seatwhy.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const t = new Date(); while (t.getDay() === 0 || t.getDay() === 6) t.setDate(t.getDate() + 1); const dow = t.getDay();
  const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; d.monthlyShifts = {}; d.transportPlans = {};
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const ids = {};
  ['A', 'B'].forEach((k, i) => { const p = act[i]; p.pauseHistory = []; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; ids[k] = p.id; });
  act.slice(2).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; const now = Date.now();
  d.transportPlans[`${iso}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:30' }, { pid: ids.B, t: '8:40' }] }, walkers: [], others: [], un: [], driver: {}, dropMode: 'custom', drop: { cars: { [carId]: [{ pid: ids.A, seat: 0 }] }, walkers: [], others: [{ pid: ids.B }], un: [] }, _savedAt: now - 60000 };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(now));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso, ampm: 'AM', t: Date.now() })); return { ids, iso, carId }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
const whyOf = () => page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const pl = d.transportPlans[`${S.iso}_AM`]; return ((pl.drop.others || []).find(m => String(m.pid) === String(S.ids.B)) || {}).why || ''; }, S);
await page.getByTestId(`tp-seatbtn-${S.iso}-AM`).first().click(); await page.waitForTimeout(1000);
const modal = page.getByTestId('tp-seat-modal');
r.modal_open = (await modal.count()) === 1;
const sel = modal.getByTestId(`tp-why-d-${S.ids.B}`);
r.select_shown = (await sel.count()) === 1;
await sel.selectOption('早退'); await page.waitForTimeout(1200);
r.saved_soutai = (await whyOf()) === '早退';
await sel.selectOption('__edit'); await page.waitForTimeout(400);
const inp = modal.getByTestId(`tp-why-input-d-${S.ids.B}`); r.input_shown = (await inp.count()) === 1;
await inp.fill('ご家族と通院'); await inp.press('Enter'); await page.waitForTimeout(1200);
r.saved_free = (await whyOf()) === 'ご家族と通院';
r.shown_after = /ご家族と通院/.test(await modal.getByTestId(`tp-seat-other-${S.ids.B}`).innerText().catch(() => '')) || (await modal.getByTestId(`tp-why-d-${S.ids.B}`).inputValue().catch(() => '')) === 'ご家族と通院';
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
