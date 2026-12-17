// 2026-12-17 南水元店「基本の送迎表を作ったのに 1/6 の水午前・2月 2 週目の金午後が全員未割当」
//   原因: 連絡帳で次回のお迎え時間を入れると、まだ誰も乗っていない先の日のコマに「時間の控え(_cbT)だけのコマ」ができ、
//   送迎表がそれを保存済みとして読んで基本の送迎表からの下書きを作らなかった(全員が未割当)。
//   ① 控えだけのコマの日も、基本の送迎表どおり車に乗る(未割当が無い) ② 連絡帳で入れた時間(9:10)が出る ③ 控えの無い次の週も同じ
//   ④ 開いただけでは保存の中身を変えない
//   実行: node scripts/chk_1217tpcbstub.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const D0 = new Date(); D0.setHours(0, 0, 0, 0); D0.setDate(D0.getDate() + 21); while (D0.getDay() === 0 || D0.getDay() === 6) D0.setDate(D0.getDate() + 1);
  const D1 = new Date(D0); D1.setDate(D0.getDate() + 7); const dow = D0.getDay();
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; d.monthlyShifts = {}; d.transportPlans = {};
  d.ticketRecords = (d.ticketRecords || []).filter(x => !(x && String(x.date || '').match(/月/) && false));
  const act = d.patients.filter(p => p.status === '利用中' && !p.endDate); const ids = {};
  ['A', 'B', 'C'].forEach((k, i) => { const p = act[i]; p.pauseHistory = []; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.pickupMinutes = ''; p.pickupTimes = {}; ids[k] = p.id; });
  act.slice(3).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
  const carId = ((d.diarySettings || {}).cars || [])[0]?.id || 'car1'; const now = Date.now();
  const tplIso = (() => { const x = new Date('2099-01-05T00:00:00'); x.setDate(x.getDate() + (dow === 0 ? 6 : dow - 1)); return iso(x); })();
  d.transportPlans[`${tplIso}_AM`] = { cars: { [carId]: [{ pid: ids.A, t: '8:30', mark: false }, { pid: ids.B, t: '8:40', mark: false }, { pid: ids.C, t: '8:50', mark: false }] }, walkers: [], others: [], un: [], driver: {}, _savedAt: now - 86400000 };
  // 連絡帳で A の次回(D0)のお迎えを 9:10 にしたときにできる「控えだけのコマ」(tsuCbTimeToTransport と同じ形)
  d.transportPlans[`${iso(D0)}_AM`] = { cars: {}, walkers: [], others: [], un: [], memo: '', _savedAt: 0, _cbT: { [ids.A]: '9:10' }, _cbTAt: { [ids.A]: now - 60000 } };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiTpDriveAck', String(now));
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: iso(D0), ampm: 'AM', t: Date.now() }));
  return { ids, carId, D0: iso(D0), D1: iso(D1) }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
const before = await page.evaluate((k) => JSON.stringify((JSON.parse(localStorage.getItem('daycareAppData_v3')).transportPlans || {})[k]), `${S.D0}_AM`);
const rowIn = (iso, pid) => page.locator(`[data-tprow][data-tpiso="${iso}"][data-tppid="${pid}"]`).count();
const unZone = (iso) => page.locator(`[data-tpdrop="un"][data-tpiso="${iso}"][data-tpslot="AM"]`).count();
r.stub_day_no_unassigned = (await unZone(S.D0)) === 0;
r.stub_day_all_in_car = (await rowIn(S.D0, S.ids.A)) > 0 && (await rowIn(S.D0, S.ids.B)) > 0 && (await rowIn(S.D0, S.ids.C)) > 0;
const _tA = await page.getByTestId(`tp-time-${S.ids.A}`).first().evaluate(el => (el.value || el.innerText || '')).catch(() => ''); const _tB = await page.getByTestId(`tp-time-${S.ids.B}`).first().evaluate(el => (el.value || el.innerText || '')).catch(() => '');
r.stub_day_cb_time = /9:10/.test(_tA) && /8:40/.test(_tB); // A は連絡帳の時間・B は基本の送迎表の時間
// 次の週(控えなし)
await page.evaluate((D1) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'transport', pid: null, date: D1, ampm: 'AM', t: Date.now() })), S.D1);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(3000);
r.next_week_in_car = (await unZone(S.D1)) === 0 && (await rowIn(S.D1, S.ids.B)) > 0;
const after = await page.evaluate((k) => JSON.stringify((JSON.parse(localStorage.getItem('daycareAppData_v3')).transportPlans || {})[k]), `${S.D0}_AM`);
r.open_does_not_save = before === after;
r.no_pageerror = errs.length === 0;
console.log(S.D0, r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
