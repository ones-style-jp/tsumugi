// 2026-12-17 trial770: 日誌の迎え・送りに、送迎表の「その他」で入れた中身を出す(本部「その他だけでなく中身を。長ければ折り返しか縮小」)
//   ① 迎えがその他(短い中身)→ 迎えの欄にその中身 ② 送りがその他(長い中身)→ 折り返し・縮めて欄の中に収まる(短い中身は元の大きさ)
//   ③ 中身の無いその他 → 今までどおり「その他」
//   実行: node scripts/chk_1217diaryother.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
let D; { const t = new Date(); while (t.getDay() === 0) t.setDate(t.getDate() + 1); D = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
const SHORT = 'ご家族の車', LONG = '長女様が職場から直接お迎えに来られて、そのまま通院先へ向かう';
const ok = await page.evaluate(([D, SHORT, LONG]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; d.systemSettings.transportEnabled = true;
  d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '8' }];
  const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3); if (ps.length < 3) return false; const [A, B, C] = ps;
  ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; if (p.startDate && p.startDate > '2026-10-01') p.startDate = '2026-10-01'; });
  const now = Date.now();
  d.transportPlans = { [`${D}_AM`]: { cars: { c1: [{ pid: B.id, t: '8:40' }] }, walkers: [], others: [{ pid: A.id, t: '', why: SHORT }, { pid: C.id, t: '' }], un: [], dropMode: 'custom',
    drop: { cars: { c1: [{ pid: A.id }] }, walkers: [], others: [{ pid: B.id, why: LONG }, { pid: C.id }], depart: {}, departAuto: {} }, _savedAt: now - 60000 } };
  d.diaryLogs = d.diaryLogs || {}; delete d.diaryLogs[`${D}_AM`];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return true; }, [D, SHORT, LONG]);
if (!ok) { console.log('NO SEED'); process.exit(1); }
await page.evaluate((D) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date: D, ampm: 'AM', t: Date.now() })), D);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
const picks = await page.getByTestId('diary-other-why-pick').allInnerTexts();
const drops = await page.getByTestId('diary-other-why-drop').allInnerTexts();
r.pick_shows_text = picks.some(t => t.replace(/\s/g, '') === SHORT);
r.drop_shows_long = drops.some(t => t.replace(/\s/g, '') === LONG);
const fit = await page.evaluate(() => { const el = document.querySelector('[data-testid="diary-other-why-drop"]'); if (!el) return null; const td = el.closest('td'); const sp = el.querySelector('span'); const a = sp.getBoundingClientRect(), c = td.getBoundingClientRect(); return { fs: parseFloat(getComputedStyle(sp).fontSize), inside: a.left >= c.left - 1 && a.right <= c.right + 1 && a.top >= c.top - 1 && a.bottom <= c.bottom + 1, lines: Math.round(a.height / (parseFloat(getComputedStyle(sp).fontSize) * 1.05)) }; });
r.long_fits_cell = !!(fit && fit.inside && fit.fs < 9 && fit.fs >= 5);
const fsS = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-testid="diary-other-why-pick"] span')).fontSize));
r.short_keeps_size = fsS >= 8 && fit && fsS > fit.fs; // 短い中身は欄の上限の大きさのまま(上限は日誌の行の詰め方で 9 か 8)
const bare = await page.evaluate(() => [...document.querySelectorAll('td')].filter(td => td.innerText.trim() === 'その他').length);
r.no_text_stays_sonota = bare >= 2; // C は迎え・送りともに中身なし
r.no_pageerror = errs.length === 0;
console.log(fit, r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
