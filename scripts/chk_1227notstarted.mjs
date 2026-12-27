// 2026-12-27(本部「利用開始日が空でも出すと、利用者マスタで先に登録した方まで出てしまう。開始日を入れたら出る形に」):
//   12/26 の「来る予定の日は出す」をやめて、trial606 の決まりに戻した。利用開始日が空で記録の無い方は 提供記録入力に出さない。
//   利用開始日を入れると その日から出る。
//   ① 開始日が空・月曜午後が基本 → 出ない ② 開始日が空・月間に臨時 → 出ない ③ 開始日 = その月曜・月曜午後 → 出る
//   ④ 開始日が次の週 → まだ出ない ⑤ 前からの方 → 出る
//   ⑥ 開始日が空でも 記録のある方(前からの方)は出る
//   実行: node chk/chk_1227notstarted.mjs --port 4175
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
    const ps = act.slice(0, 6); const ids = new Set(ps.map(x => x.id));
    ps.forEach(p => { p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; delete p.startDate; delete p.endDate; });
    ps[0].scheduleAmPm = ['', 'PM', '', '', '', '', ''];   // ① 開始日が空・月曜の午後が基本
    ps[1].scheduleAmPm = ['', '', '', '', '', '', ''];     // ② 開始日が空・基本なし・月間に臨時
    ps[2].scheduleAmPm = ['', 'PM', '', '', '', '', '']; ps[2].startDate = dateIso; // ③ 開始日 = その月曜
    ps[3].scheduleAmPm = ['', 'PM', '', '', '', '', '']; ps[3].startDate = '2025-01-01'; // ⑤ 前からの方
    ps[4].scheduleAmPm = ['', 'PM', '', '', '', '', '']; { const n = new Date(dateIso + 'T00:00:00'); n.setDate(n.getDate() + 7); ps[4].startDate = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; } // ④ 開始日が次の週
    act.slice(6).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; });
    ps[5].scheduleAmPm = ['', 'PM', '', '', '', '', '']; // ⑥ 開始日が空・前の週の記録と その日の空の出席の記録がある(12/27 本部の表の形)
    d.holidays = []; d.monthlyShifts = { [ym]: { [ps[1].id]: { [`${dd}_PM`]: '臨時' } } };
    d.ticketRecords = (d.ticketRecords || []).filter(x => !ids.has(x.patientId) || x.patientId === ps[3].id);
    { const m0 = new Date(dateIso + 'T00:00:00'); const pv = new Date(m0); pv.setDate(m0.getDate() - 7); const mk = (x, tag) => ({ id: `tr_chk6_${tag}`, patientId: ps[5].id, name: ps[5].name, date: `${x.getMonth() + 1}月${x.getDate()}日`, year: x.getFullYear(), status: '出席', tokki: '', exercises: {} });
      d.ticketRecords.push(mk(pv, 'prev'), mk(m0, 'day')); }
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, date: dateIso, ampm, t: Date.now() }));
    return ps.map(p => String(p.name).replace(/[\s　]+/g, '')); }, [view, iso(mon), ampm, iso(mon).slice(0, 7), mon.getDate()]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, P }; }
const mainText = (page) => page.evaluate(() => { const m = document.querySelector('main') || document.body; return ((m.innerText || '') + ' ' + [...m.querySelectorAll('input,textarea')].map(x => x.value).join(' ')).replace(/[\s　]+/g, ''); });
{ const { ctx, page, P } = await open('record', 'PM');
  const t = await mainText(page);
  ok(t.includes(P[3]), '提供記録入力(午後)が開いた・⑤ 前からの方は出る');
  ok(!t.includes(P[0]), '① 利用開始日が空で記録の無い方: 基本利用日でも出ない');
  ok(!t.includes(P[1]), '② 利用開始日が空で記録の無い方: 月間の「臨時」の日でも出ない');
  ok(t.includes(P[2]), '③ 利用開始日を入れた方: 開始日の当日から出る');
  ok(!t.includes(P[4]), '④ 利用開始日が先の方: その日が来るまで出ない');
  ok(t.includes(P[5]), '⑥ 利用開始日が空でも 記録のある方は出る');
  await ctx.close(); }
ok(errs.length === 0, '画面のエラーなし', errs.slice(0, 3).join(' | '));
await b.close(); const nf = res.filter(r => !r[0]).length; console.log(nf ? `FAIL ${nf} / ${res.length}` : `ALL PASS ${res.length}`); process.exit(nf ? 1 : 0);
