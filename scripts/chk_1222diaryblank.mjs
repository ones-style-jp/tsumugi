// 2026-12-22 trial800 / 1221g(本部「基本は木曜の方。利用者マスタの 7 月の表は 16 日(木)に出席・15 日(水)は空欄なのに、日誌の 7/15 に 出席で出ている」)
//   日誌は 記録が無い方を 基本利用日の履歴だけで出していて、月間の予定の「空欄」(来ない)を見ていなかった(提供記録入力と 利用者マスタの月の表は 見ている)
//   P: 7/15 の時点の基本利用日 = 水(8/1 に 木へ変えた履歴)・月間の予定 7/15 = 空欄・7/16 = 出席・記録なし → 日誌 7/15 に出ない・7/16 に出る
//   Q: 7/15 の時点で 水・月間の印なし → 出る(今までどおり)
//   R: P と同じ(空欄)だが 7/15 の記録(出席)がある → 出る(記録のある方は 今までどおり)
//   実行: node chk/chk_1222diaryblank.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
const ids = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] }; d.holidays = [];
  const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 3); if (ps.length < 3) return null; const [P, Q, Rr] = ps;
  const hist = [{ date: '2026-08-01', dayIndex: 3, oldVal: 'AM', newVal: '', label: '水曜日 AM→無' }, { date: '2026-08-01', dayIndex: 4, oldVal: '', newVal: 'AM', label: '木曜日 無→AM' }];
  [P, Rr].forEach(p => { p.scheduleAmPm = ['', '', '', '', 'AM', '', '']; p.scheduleChangeHistory = JSON.parse(JSON.stringify(hist)); });
  Q.scheduleAmPm = ['', '', '', 'AM', '', '', '']; Q.scheduleChangeHistory = [];
  ps.forEach(p => { p.pauseHistory = []; p.startDate = '2026-04-01'; });
  d.ticketRecords = (d.ticketRecords || []).filter(r => !ps.some(p => p.id === r.patientId) || !/^7月1[56]日$/.test(String(r.date)));
  d.ticketRecords.push({ id: 'chk_blank_r', patientId: Rr.id, name: Rr.name, date: '7月15日', year: 2026, status: '出席', _savedAt: Date.now() });
  d.monthlyShifts = d.monthlyShifts || {}; d.monthlyShifts['2026-07'] = { ...(d.monthlyShifts['2026-07'] || {}), [P.id]: { '15_AM': '空欄', '16_AM': '出席' }, [Rr.id]: { '15_AM': '空欄' } }; delete d.monthlyShifts['2026-07'][Q.id];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { P: String(P.id), Q: String(Q.id), R: String(Rr.id) }; });
R(!!ids, '見本に 利用中の方が 3 名以上いる', ids);
const go = async (view, date) => { await page.evaluate(([v, dt]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: null, date: dt, ampm: 'AM', t: Date.now() })), [view, date]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const rows = () => page.evaluate(() => { const o = {}; document.querySelectorAll('tr[data-diary-pid]').forEach(tr => { o[tr.getAttribute('data-diary-pid')] = tr.getAttribute('data-diary-st') || ''; }); return o; });
await go('diary', '2026-07-15'); let r = await rows();
R(Object.keys(r).length > 0, '日誌 7/15 午前に 行が出ている', Object.keys(r).length);
R(!(ids.P in r), '日誌 7/15: 月間の予定で空欄にした方(記録なし)は 出ない', r[ids.P]);
R(r[ids.Q] === '出席', '日誌 7/15: 印の無い 基本利用日の方は 今までどおり 出席で出る', r[ids.Q]);
R(r[ids.R] === '出席', '日誌 7/15: 空欄でも 記録(出席)がある方は 今までどおり出る', r[ids.R]);
await go('diary', '2026-07-16'); r = await rows();
R(r[ids.P] === '出席', '日誌 7/16: 月間の予定で 出席にした日には 出る', r[ids.P]);
// 提供記録入力も 同じ(7/15 に P は出ない・Q は出る)
await go('record', '2026-07-15');
const rv = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].map(t => t.getAttribute('data-rv-pid')));
R(!rv.includes(ids.P) && rv.includes(ids.Q), '提供記録入力 7/15 と 同じ顔ぶれ(空欄の方は出ない・印の無い方は出る)', { P: rv.includes(ids.P), Q: rv.includes(ids.Q), n: rv.length });
// 空欄の印を外すと 日誌に戻る(その日の時点の基本利用日)
await page.evaluate((ids) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); delete d.monthlyShifts['2026-07'][ids.P]['15_AM']; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, ids);
await go('diary', '2026-07-15'); r = await rows();
R(r[ids.P] === '出席', '空欄の印を外すと 日誌 7/15 に戻る', r[ids.P]);
await b.close(); console.log(`\n結果: PASS ${ok} / FAIL ${ng}`); process.exit(ng ? 1 : 0);
