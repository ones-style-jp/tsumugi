// 2026-12-26(本部「扇橋店で 28 日午後に来る予定の方が 提供記録入力にいない。連絡帳と日誌にはいる。ほかの店舗でも起きているかも」):
//   利用開始日が空で 記録がまだ 1 件も無い方(新しい方)は、trial606 から提供記録入力に出さない作りだった。
//   「最初の記録ができると出る」はずが、出ないので最初の記録を入れられなかった。→ その日に来る予定の方は出す(連絡帳・日誌と同じ)
//   ① 基本利用日が その曜日の午後 → 午後の表に出る ② 基本なし・月間に「臨時」 → 出る ③ 別の曜日が基本 → 出ない
//   ④ 日誌にも出る(前から) ⑤ 書類の利用者の選択(モニタリング)には今までどおり出ない
//   実行: node chk/chk_1226notstarted.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const res = []; const errs = [];
const ok = (c, m, x) => { res.push([!!c, m]); console.log(`${c ? 'PASS' : 'FAIL'} ${m}${x !== undefined ? ' / ' + x : ''}`); };
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() + 1); while (mon.getDay() !== 1) mon.setDate(mon.getDate() + 1);
const now = new Date(mon); now.setDate(mon.getDate() - 2); now.setHours(10, 0, 0, 0); // 前の土曜の朝
async function open(view, ampm) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.clock.install({ time: now });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => errs.push(`${view}: ${e.message.slice(0, 160)}`));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const P = await page.evaluate(([view, dateIso, ampm, ym, dd]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const act = (d.patients || []).filter(x => x.status === '利用中');
    const ps = act.slice(0, 4); const ids = new Set(ps.map(x => x.id));
    ps.forEach(p => { p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; delete p.startDate; delete p.endDate; });
    ps[0].scheduleAmPm = ['', 'PM', '', '', '', '', ''];   // ① 月曜の午後が基本
    ps[1].scheduleAmPm = ['', '', '', '', '', '', ''];     // ② 基本なし・月間に臨時
    ps[2].scheduleAmPm = ['', '', '', 'PM', '', '', ''];   // ③ 水曜が基本
    ps[3].scheduleAmPm = ['', 'PM', '', '', '', '', '']; ps[3].startDate = '2025-01-01'; // 比べる: 前からの方
    act.slice(4).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; });
    d.holidays = []; d.monthlyShifts = { [ym]: { [ps[1].id]: { [`${dd}_PM`]: '臨時' } } };
    d.ticketRecords = (d.ticketRecords || []).filter(x => !ids.has(x.patientId) || x.patientId === ps[3].id);
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, date: dateIso, ampm, t: Date.now() }));
    return ps.map(p => String(p.name).replace(/[\s　]+/g, '')); }, [view, iso(mon), ampm, iso(mon).slice(0, 7), mon.getDate()]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, P }; }
const mainText = (page) => page.evaluate(() => { const m = document.querySelector('main') || document.body; return ((m.innerText || '') + ' ' + [...m.querySelectorAll('input,textarea')].map(x => x.value).join(' ')).replace(/[\s　]+/g, ''); });
{ const { ctx, page, P } = await open('record', 'PM');
  const t = await mainText(page);
  ok(t.includes(P[3]), '提供記録入力(午後)が開いた・前からの方は出る');
  ok(t.includes(P[0]), '① 利用開始日が空で記録の無い方: 基本利用日の午後に出る');
  ok(t.includes(P[1]), '② 利用開始日が空で記録の無い方: 月間の「臨時」の日に出る');
  ok(!t.includes(P[2]), '③ 別の曜日が基本の方は出ない');
  await ctx.close(); }
{ const { ctx, page, P } = await open('record', 'AM');
  const t = await mainText(page);
  ok(!t.includes(P[0]) && !t.includes(P[1]), '① ② 午前の表には出ない');
  await ctx.close(); }
{ const { ctx, page, P } = await open('diary', 'PM');
  const t = await mainText(page);
  ok(t.includes(P[0]), '④ 日誌(午後)にも出る(前から)');
  await ctx.close(); }
ok(errs.length === 0, '画面のエラーなし', errs.slice(0, 3).join(' | '));
await b.close(); const nf = res.filter(r => !r[0]).length; console.log(nf ? `FAIL ${nf} / ${res.length}` : `ALL PASS ${res.length}`); process.exit(nf ? 1 : 0);
