// 2026-12-25 1225a の検査: 「月間スケジュールで きょうの午後を臨時にしたら、午前にも出ている(提供記録入力・送迎表)」
//   見本データ(VITE_E2E_DEMO=1)で、基本利用日でない きょう に
//     P = 午後だけ臨時(月間スケジュールのセル)＋ 提供記録入力で保存した「臨時」の記録(時間帯なし = いまの作りで入る形)
//     R = 午前だけ臨時(セルだけ・記録なし)
//     Q = 基本は午前・午後に臨時(= 1日)
//     F = 午後へ振替(記録の時間帯 PM)
//     X = 午後だけ臨時(セル)＋ 古い記録に「午前」の印が残っている(臨時はセルが先)
//   を仕込み、提供記録入力 / 送迎表 / 日誌 / 連絡帳 の 午前・午後 で、出るべき側にだけ出ることを確かめる
//   実行: node scripts/chk_1225rinjiap.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const PROBE = process.argv.includes('--probe');
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept());
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const T = iso(new Date());
const seed = await page.evaluate(({ T }) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const act = d.patients.filter(x => x.status === '利用中' && !x.endDate && !(x.pauseHistory || []).length);
  const [P, R, Q, F, X] = act;
  const dt = new Date(T + 'T00:00:00'); const dow = dt.getDay(); const day = dt.getDate(); const mk = T.slice(0, 7);
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
  d.monthlyShifts = {}; d.monthlyShifts[mk] = {};
  const none = ['', '', '', '', '', '', ''];
  [P, R, Q, F, X].forEach(x => { x.scheduleAmPm = none.slice(); x.scheduleChangeHistory = []; x.startDate = '2025-01-01'; x.endDate = ''; x.status = '利用中'; x.pauseHistory = []; });
  Q.scheduleAmPm[dow] = 'AM';
  d.monthlyShifts[mk][P.id] = { [`${day}_PM`]: '臨時' };
  d.monthlyShifts[mk][R.id] = { [`${day}_AM`]: '臨時' };
  d.monthlyShifts[mk][Q.id] = { [`${day}_PM`]: '臨時' };
  d.monthlyShifts[mk][X.id] = { [`${day}_PM`]: '臨時' };
  d.monthlyShifts[mk][F.id] = { [`${day}_PM`]: `振(${dt.getMonth() + 1}/1)` };
  const jp = `${dt.getMonth() + 1}月${day}日`; const DN = '日月火水木金土'; const now = Date.now();
  d.ticketRecords = (d.ticketRecords || []).filter(r => ![P.id, R.id, Q.id, F.id, X.id].includes(r.patientId) || r.date !== jp);
  const rec = (x, extra) => ({ id: `tr_${x.id}_${dt.getFullYear()}_${dt.getMonth() + 1}_${day}`, patientId: x.id, name: x.name, kana: x.kana || '', date: jp, year: dt.getFullYear(), dayOfWeek: DN[dow], exercises: {}, tokki: '', _savedAt: now - 60000, ...extra });
  d.ticketRecords.push(rec(P, { status: '臨時', temp_PM: '36.4' }), rec(X, { status: '臨時', furikaeAmpm: 'AM' }), rec(F, { status: '振替', furikaeAmpm: 'PM', tokki: `${dt.getMonth() + 1}月1日PM分振替` }));
  // 送迎の車(送迎表を使う店)
  d.diarySettings = d.diarySettings || {}; if (!(d.diarySettings.cars || []).length) d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '' }];
  d.transportPlans = {};
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  return { P: { id: P.id, name: P.name }, R: { id: R.id, name: R.name }, Q: { id: Q.id, name: Q.name }, F: { id: F.id, name: F.name }, X: { id: X.id, name: X.name } };
}, { T });
const want = { P: { AM: false, PM: true }, R: { AM: true, PM: false }, Q: { AM: true, PM: true }, F: { AM: false, PM: true }, X: { AM: false, PM: true } };
const resume = async (view, ampm, date) => { await page.evaluate(({ view, ampm, date }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, ampm, date, t: Date.now() })); }, { view, ampm, date }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); await page.waitForTimeout(300); };
const fam = (n) => n.replace(/[\s　]+/g, '');
const shown = (name) => page.evaluate((f) => { const main = document.querySelector('main') || document.body; return (main.innerText || '').replace(/[\s　]+/g, '').includes(f); }, fam(name));
const bodyHead = async () => (await page.evaluate(() => (document.querySelector('main') || document.body).innerText)).slice(0, 2500);

// ---- 1 提供記録入力
for (const ap of ['AM', 'PM']) {
  await resume('record', ap, T);
  if (PROBE) console.log('PROBE record', ap, JSON.stringify(await bodyHead()));
  for (const k of ['P', 'R', 'Q', 'F', 'X']) { const s = await shown(seed[k].name); ok(s === want[k][ap], `1 提供記録入力 ${ap} ${k} → ${s ? '出る' : '出ない'}(期待 ${want[k][ap] ? '出る' : '出ない'})`); }
}
// ---- 2 送迎表(きょうの午前・午後の欄)
await resume('transport', 'AM', T);
if (PROBE) { const tx = (await page.evaluate(() => document.body.innerText)).replace(/[\s　]+/g, ''); console.log('PROBE tpnames', JSON.stringify(['P','R','Q','F'].map(k => [k, seed[k].name, tx.includes(fam(seed[k].name))]))); }
if (PROBE) console.log('PROBE transport', JSON.stringify(await page.evaluate((ids) => ids.map(id => [...document.querySelectorAll(`[data-tppid="${id}"]`)].map(e => { const c = e.closest('[data-tpiso]'); return [e.getAttribute('data-tpiso'), e.getAttribute('data-tpslot'), c && c.getAttribute('data-tpiso'), c && c.getAttribute('data-tpslot'), (e.innerText || '').slice(0, 20)]; })), [seed.P.id, seed.R.id, seed.Q.id, seed.F.id])));
for (const ap of ['AM', 'PM']) for (const k of ['P', 'R', 'Q', 'F', 'X']) {
  const n = await page.locator(`[data-testid="tp-dot-${T}-${ap}-${seed[k].id}"], [data-tpiso="${T}"][data-tpslot="${ap}"][data-tppid="${seed[k].id}"], [data-tpun="${T}_${ap}_${seed[k].id}"]`).count();
  // 送迎表は「1日」の方は午前の便だけ(午後は 臨時のセルがあれば出る)
  ok((n > 0) === want[k][ap], `2 送迎表 ${ap} ${k} → ${n > 0 ? '出る' : '出ない'}(期待 ${want[k][ap] ? '出る' : '出ない'})`);
}
// ---- 3 日誌
for (const ap of ['AM', 'PM']) {
  await resume('diary', ap, T);
  if (PROBE) console.log('PROBE diary', ap, JSON.stringify(await bodyHead()));
  for (const k of ['P', 'R', 'Q', 'F', 'X']) { const s = await shown(seed[k].name); ok(s === want[k][ap], `3 日誌 ${ap} ${k} → ${s ? '出る' : '出ない'}(期待 ${want[k][ap] ? '出る' : '出ない'})`); }
}
// ---- 4 連絡帳(印刷の画面)
for (const ap of ['AM', 'PM']) {
  await resume('print', ap, T);
  if (PROBE) console.log('PROBE print', ap, JSON.stringify(await bodyHead()));
  for (const k of ['P', 'R', 'Q', 'F', 'X']) { const s = await shown(seed[k].name); ok(s === want[k][ap], `4 連絡帳 ${ap} ${k} → ${s ? '出る' : '出ない'}(期待 ${want[k][ap] ? '出る' : '出ない'})`); }
}
console.log(fails ? `NG ${fails}` : 'ALL OK'); await b.close(); process.exit(fails ? 1 : 0);
