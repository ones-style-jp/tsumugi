// 2026-12-21(本部「来年の 1 月に入るところで、送迎表はできているのに 連絡帳に次回のお迎え時間が出ない・未入力と出る」)
//   連絡帳の次回(M月D日)の年を 連絡帳の日付から決める(lib/cbNextYear.js)。前は 記録の年 / 今年をそのまま当てて 前の年の送迎表を探していた
//   ① 12 月の連絡帳 → 次回が 1 月: 送迎表の時間が 紙・次回予定の小窓に出る・「次回未入力」に数えない
//   ② 1 月の連絡帳(記録がまだ無い先の日)→ 次回も 1 月: 同じ
//   ③ 年をまたがない日(今までどおり)
//   日付は固定せず「今年の最後の月曜 → 次の年の最初の月曜 → その次の月曜」で作る(毎年 回せる)。12 月でない月に回すと ①② は年をまたぐ先の日を見るだけ
//   実行: node chk/chk_1221cbyear.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const r = {}; const errs = [];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const now = new Date(); now.setHours(0, 0, 0, 0);
const Y = now.getFullYear();
const lastMon = new Date(Y, 11, 31); while (lastMon.getDay() !== 1) lastMon.setDate(lastMon.getDate() - 1);   // 今年の最後の月曜
const firstMon = new Date(lastMon); firstMon.setDate(lastMon.getDate() + 7);                                    // 次の年の最初の月曜
const secondMon = new Date(firstMon); secondMon.setDate(firstMon.getDate() + 7);
const midA = new Date(Y + 1, 5, 7); while (midA.getDay() !== 1) midA.setDate(midA.getDate() + 1); const midB = new Date(midA); midB.setDate(midA.getDate() + 7); // ③ 年をまたがない(6 月)
async function run(tag, baseD, nextD) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const pids = await page.evaluate(([baseIso, nextIso]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
    const act = (d.patients || []).filter(p => p.status === '利用中'); const ps = act.filter(p => p.address).slice(0, 2);
    act.forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.pauseHistory = []; });       // 月曜に来るのは 2 名だけ
    ps.forEach(p => { p.scheduleAmPm[1] = 'AM'; p.pickupType = 'flexible'; p.pickupTimes = {}; p.pickupMinutes = 2; });   // 利用者マスタの時間は空(送迎表の時間だけが頼り)
    d.holidays = []; d.monthlyShifts = {}; d.ticketRecords = (d.ticketRecords || []).filter(x => !ps.some(p => p.id === x.patientId));
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '' }];
    d.transportPlans = { [`${nextIso}_AM`]: { cars: { car1: [{ pid: ps[0].id, t: '8:35', mark: false }, { pid: ps[1].id, t: '8:45', mark: false }] }, walkers: [], others: [], un: [], memo: '', _savedAt: Date.now() } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'print', pid: null, date: baseIso, ampm: 'AM', t: Date.now() })); return ps.map(p => p.id); }, [iso(baseD), iso(nextD)]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const hub = page.getByTestId('cb-input-hub'); const hubTxt = (await hub.count()) ? await hub.innerText() : '(none)';
  r[`${tag}_not_counted_missing`] = (await hub.count()) === 1 && !/次回未入力/.test(hubTxt);
  // 紙: data-cb-next-d / data-cb-next-t(紙に出す 次回の日・時間そのもの)
  const paper = await page.evaluate(() => Array.from(document.querySelectorAll('[data-cb-next-d]')).map(e => ({ d: e.getAttribute('data-cb-next-d') || '', t: e.getAttribute('data-cb-next-t') || '' })).filter(x => /\d/.test(x.d)));
  const nd = `${nextD.getMonth() + 1}月${nextD.getDate()}日`;
  r[`${tag}_paper_next_date`] = paper.length >= 2 && paper.every(x => x.d.includes(nd));
  r[`${tag}_paper_time_from_transport`] = paper.some(x => /8時35分/.test(x.t)) && paper.some(x => /8時45分/.test(x.t));
  await hub.click(); await page.waitForTimeout(500); await page.getByTestId('cb-hub-next').click(); await page.waitForTimeout(700);
  const tbox = page.getByTestId(`cb-next-time-${pids[0]}`); const vals = (await tbox.count()) ? await tbox.locator('input').evaluateAll(els => els.map(e => e.value)) : [];
  r[`${tag}_modal_time`] = vals.length === 2 && String(vals[0]) === '8' && String(vals[1]) === '35';
  if (!Object.keys(r).filter(k => k.startsWith(tag)).every(k => r[k])) console.log(tag, 'base', iso(baseD), 'next', iso(nextD), '| hub:', hubTxt.replace(/\s+/g, ' '), '| vals:', vals, '| paper:', JSON.stringify(paper));
  await ctx.close(); }
await run('a_dec_to_jan', lastMon, firstMon);
await run('b_jan_to_jan', firstMon, secondMon);
await run('c_same_year', midA, midB);
// ④ 送迎表にまだ乗っていない方: 利用者マスタの送迎時間は「次の年のその日」の曜日で出す(前は 同じ年の 1 月の曜日で引いていた)
{ const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const wrongDow = new Date(lastMon.getFullYear(), firstMon.getMonth(), firstMon.getDate()).getDay(); // 同じ年の同じ月日の曜日(まちがいの元)
  await page.evaluate(([baseIso, wrongDow]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {};
    const act = (d.patients || []).filter(p => p.status === '利用中'); const ps = act.filter(p => p.address).slice(0, 2);
    act.forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.pauseHistory = []; });
    ps.forEach(p => { p.scheduleAmPm[1] = 'AM'; p.pickupType = 'fixed'; p.pickupTimes = { 1: '8:50', ...(wrongDow !== 1 ? { [wrongDow]: '9:55' } : {}) }; p.pickupTimesHistory = []; });
    d.holidays = []; d.monthlyShifts = {}; d.ticketRecords = (d.ticketRecords || []).filter(x => !ps.some(p => p.id === x.patientId)); d.transportPlans = {};
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'print', pid: null, date: baseIso, ampm: 'AM', t: Date.now() })); }, [iso(lastMon), wrongDow]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  const paper = await page.evaluate(() => Array.from(document.querySelectorAll('[data-cb-next-d]')).map(e => ({ d: e.getAttribute('data-cb-next-d') || '', t: e.getAttribute('data-cb-next-t') || '' })).filter(x => /\d/.test(x.d)));
  r.d_master_time_by_next_year_dow = paper.length >= 2 && paper.every(x => /8時50分/.test(x.t)); if (!r.d_master_time_by_next_year_dow) console.log('d paper:', JSON.stringify(paper), 'wrongDow', wrongDow);
  await ctx.close(); }
r.z_no_pageerror = errs.length === 0;
const bad = Object.keys(r).filter(k => r[k] !== true);
Object.keys(r).forEach(k => console.log((r[k] === true ? 'OK  ' : 'NG  ') + k));
console.log(bad.length ? 'NG: ' + bad.join(', ') : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
