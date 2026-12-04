// 2026-12-03 trial678 ユーザー「休み連絡は、最初から『ご確認ください』にチェックが付いている状態に。あとから変えられるように」
//   見本の 1 人を 5 日前に欠席(理由あり)にして送付状を開く
//   ①最初から ご確認ください=付いている・至急/折り返し=付いていない ②さわっていない連絡はカレンダーで「編集済」にならない
//   ③ご確認くださいを外して至急を付け、保存 → 開き直しても そのまま(外したまま・至急あり)
//   ④ 文の時制: その日の利用が午後の方は 2単位目の開始時刻の前なら「お休みされます」・過ぎたら「お休みされました」(1単位目の時刻は見ない)
//   ⑤ ダウンロードしたら、そのときの文を控え、開始時刻を過ぎても次に開いたとき同じ文
//   実行: node chk/chk_1203kakunin.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const t = new Date(); const absDay = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 5));
const seed = await page.evaluate(({ absDay }) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.status === '利用中' && !x.endDate);
  p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.pauseHistory = []; d.holidays = [];
  const dd = new Date(absDay + 'T00:00:00'); const md = `${dd.getMonth() + 1}月${dd.getDate()}日`;
  d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === p.id && r.date === md));
  d.ticketRecords.push({ id: `t_kk_${absDay}`, patientId: p.id, name: p.name, kana: p.kana || '', date: md, year: dd.getFullYear(), status: '欠席', tokki: '体調不良', exercises: {} });
  d.faxDataStore = { ...(d.faxDataStore || {}) }; delete d.faxDataStore[`${absDay}_${p.id}`];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  return { pid: p.id };
}, { absDay });
const open = async () => {
  await page.evaluate(({ pid, absDay }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'absence_fax', pid, t: Date.now(), ampm: 'AM' })); sessionStorage.setItem('tsumugiOpenFax', JSON.stringify({ type: 'absence', patientId: pid, date: absDay })); }, { pid: seed.pid, absDay });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
};
const box = (label) => page.locator('button', { hasText: label }).filter({ has: page.locator('span') }).first();
const checked = async (label) => (await box(label).locator('span').first().innerText()).includes('✓');
await open();
ok(await checked('ご確認ください'), '① 最初から「ご確認ください」にチェック');
ok(!(await checked('至急！')) && !(await checked('折り返しご連絡ください')), '① 至急・折り返しは付いていない');
const stored = await page.evaluate(({ pid, absDay }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.faxDataStore || {})[`${absDay}_${pid}`] || null; }, { pid: seed.pid, absDay });
ok(!stored || !(stored.status && stored.status !== 'none'), `② 開いただけでは控えに「編集済/連絡済」が付かない (${JSON.stringify(stored && stored.status)})`);
await box('ご確認ください').click(); await page.waitForTimeout(200); await box('至急！').click(); await page.waitForTimeout(200);
ok(!(await checked('ご確認ください')) && (await checked('至急！')), '③ 外す・付けるができる');
await page.locator('button', { hasText: /^\s*保存\s*$/ }).first().click(); await page.waitForTimeout(1200);
await open();
ok(!(await checked('ご確認ください')) && (await checked('至急！')), '③ 保存して開き直しても、外したまま・至急あり');
// ④⑤ 今日・午後の方
const today = iso(t);
const setTimes = (am, pm) => page.evaluate(({ am, pm, pid, today }) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => x.id === pid); const dow = new Date(today + 'T00:00:00').getDay();
  p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'PM';
  d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), serviceTimeAM: am, serviceTimePM: pm, closedDays: [] };
  const md = `${new Date(today + 'T00:00:00').getMonth() + 1}月${new Date(today + 'T00:00:00').getDate()}日`;
  d.ticketRecords = (d.ticketRecords || []).filter(r => !(r.patientId === pid && r.date === md));
  d.ticketRecords.push({ id: `t_kk_${today}`, patientId: pid, name: p.name, kana: p.kana || '', date: md, year: new Date().getFullYear(), status: '欠席', tokki: '体調不良', exercises: {} });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
}, { am, pm, pid: seed.pid, today });
const openDay = async (day) => {
  await page.evaluate(({ pid, day }) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'absence_fax', pid, t: Date.now(), ampm: 'PM' })); sessionStorage.setItem('tsumugiOpenFax', JSON.stringify({ type: 'absence', patientId: pid, date: day })); }, { pid: seed.pid, day });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
};
const memoText = () => page.locator('textarea').evaluateAll(els => (els.map(e => e.value).find(v => /いつもお世話/.test(v)) || ''));
const late = t.getHours() >= 23 && t.getMinutes() >= 58;
if (late) console.log('SKIP ④⑤ (23:58 以降)'); else {
  await setTimes('0:01～3:00', '23:59～23:59'); await openDay(today);
  const m1 = await memoText(); ok(/お休みされます。/.test(m1), `④ 2単位目の開始前は「お休みされます」(1単位目は過ぎている) (${m1.replace(/\n/g, '／').slice(0, 60)})`);
  // ⑤ ダウンロード(プレビューの「PDF保存」と同じ合図)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi:printed', { detail: { title: '休み連絡_見本', method: 'pdf' } }))); await page.waitForTimeout(1000);
  await setTimes('0:01～3:00', '0:01～3:00'); await openDay(today);
  const m2 = await memoText(); ok(/お休みされます。/.test(m2), `⑤ ダウンロードしたあとは、開始を過ぎても同じ文 (${m2.replace(/\n/g, '／').slice(0, 60)})`);
  const st = await page.evaluate(({ pid, today }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const f = (d.faxDataStore || {})[`${today}_${pid}`] || {}; return { fixed: typeof f.memoFixed === 'string', memo: f.memo, status: f.status || 'none' }; }, { pid: seed.pid, today });
  ok(st.fixed && st.memo === undefined && st.status === 'printed', `⑤ 文を memoFixed に控え、ダウンロードで「連絡済」になる(2026-12-04 trial688) ${JSON.stringify(st)}`);
  // 控えが無い別の日(きのう・午後の方の欠席は過ぎている)は「ました」
  await page.evaluate(({ pid, today }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); delete d.faxDataStore[`${today}_${pid}`]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, { pid: seed.pid, today });
  await openDay(today);
  const m3 = await memoText(); ok(/お休みされました。/.test(m3), `④ 2単位目の開始を過ぎたら「お休みされました」 (${m3.replace(/\n/g, '／').slice(0, 60)})`);
}
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
