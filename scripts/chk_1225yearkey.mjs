// 2026-12-25(本部「表示に年は付けなくていいが、裏で 来年の 1 月が 前の年の 1 月と被らないように。連絡帳以外も」):
//   前の年の同じ月日の記録・振替・月間の印を置いて、次の年の 1 月の画面に混ざらないか
//   ① 日誌: 前の年の同じ日の「欠席」(記入が多い)が 今年の「出席」の行を置きかえない
//   ② 提供記録入力: 前の年に この月日から振り替えた記録・月間の印で 今年に欠席の行を出さない
//   ③ 提供記録入力(12/29): 1 月へ振り替えた印の行は「1月◯日へ振替」(前は 元の日の月で「12月◯日へ振替」)
//   時計は「次の年の最初の月曜の 3 日あと」。実行: node chk/chk_1225yearkey.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
const b = await chromium.launch(); const res = []; const errs = [];
const ok = (v, label, extra) => { res.push(!!v); console.log(v ? 'PASS' : 'FAIL', label, extra === undefined ? '' : JSON.stringify(extra)); };
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const Y = new Date().getFullYear();
const jan = new Date(Y + 1, 0, 1); while (jan.getDay() !== 1) jan.setDate(jan.getDate() + 1);
const now = new Date(jan); now.setDate(jan.getDate() + 3); now.setHours(10, 0, 0, 0);
const D = jan.getDate();
async function open(view, dateIso) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  await ctx.clock.install({ time: now });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => errs.push(`${view}: ${e.message.slice(0, 160)}`));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  const P = await page.evaluate(([view, dateIso, Y, D]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const act = (d.patients || []).filter(x => x.status === '利用中');
    const ps = act.slice(0, 4); const ids = new Set(ps.map(x => x.id));
    ps.forEach((p, i) => { p.scheduleAmPm = i === 0 ? ['', 'AM', '', '', '', '', ''] : ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = `${Y - 1}-01-01`; delete p.endDate; });
    act.slice(4).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; }); // ほかの方は出さない(行を探しやすく)
    d.holidays = []; d.monthlyShifts = {};
    d.ticketRecords = (d.ticketRecords || []).filter(x => !ids.has(x.patientId));
    const base = (p, y, m, dd, extra) => ({ id: `tr_${p.id}_${y}_${m}_${dd}`, patientId: p.id, name: p.name, kana: p.kana || '', date: `${m}月${dd}日`, year: y, dayOfWeek: '', status: '出席', tokki: '', temp: '', bpUpSt: '', bpDnSt: '', plSt: '', exercises: {}, ...extra });
    const [p1, p2, p3, p4] = ps;
    // ① 前の年の同じ日: 欠席(記入が多い) / 今年: 出席(記入なし)
    d.ticketRecords.push(base(p1, Y, 1, D, { status: '欠席', tokki: '前の年の欠席の理由', temp: '35.5', bpUpSt: '111', bpDnSt: '66', plSt: '70', massage: '済' }));
    d.ticketRecords.push(base(p1, Y + 1, 1, D, {}));
    // ② 前の年に この月日から振り替えた記録(p2)・月間の印(p3)
    d.ticketRecords.push(base(p2, Y, 1, D + 3, { status: '振替', furikaeAmpm: 'AM', tokki: `1月${D}日AM分振替` }));
    d.monthlyShifts[`${Y}-01`] = { [p3.id]: { [`${D + 2}_AM`]: `振(1/${D})` } };
    // ③ 今年の 12/29 → 次の年の 1 月 D 日へ振替(月間の印だけ)
    d.monthlyShifts[`${Y + 1}-01`] = { [p4.id]: { [`${D}_AM`]: '振(12/29)' } };
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, date: dateIso, ampm: 'AM', t: Date.now() }));
    return ps.map(p => p.name); }, [view, dateIso, Y, D]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
  return { ctx, page, P }; }
// 画面の文字(空白を除く・入力欄の値も)
const mainText = (page) => page.evaluate(() => { const m = document.querySelector('main') || document.body; return ((m.innerText || '') + ' ' + [...m.querySelectorAll('input,textarea')].map(x => x.value).join(' ')).replace(/[\s　]+/g, ''); });
const fam = (n) => String(n).replace(/[\s　]+/g, '');
// 名前のある行の文字(入力欄の値も)
const rowText = (page, name) => page.evaluate((name) => [...document.querySelectorAll('tr')].filter(tr => tr.innerText.includes(name)).map(tr => (tr.innerText + ' ' + [...tr.querySelectorAll('input,textarea,select')].map(x => x.value).join(' ')).replace(/\s+/g, ' ')), name);

// ① 日誌
{ const { ctx, page, P } = await open('diary', iso(jan));
  const t = await rowText(page, P[0]);
  console.log('① ', JSON.stringify(t.map(x => x.slice(0, 120))));
  ok(t.length >= 1 && !t.some(x => /欠席/.test(x)), '① 日誌: 前の年の同じ日の欠席が 今年の出席の行を置きかえない', t.length);
  await ctx.close(); }
// ② 提供記録入力(次の年の 1 月)
{ const { ctx, page, P } = await open('record', iso(jan));
  const body = await mainText(page);
  ok(body.includes(fam(P[0])), '② 提供記録入力が開いた(基本の方は出る)');
  ok(!body.includes(fam(P[1])), '② 前の年に この月日から振り替えた記録で 欠席の行を出さない');
  ok(!body.includes(fam(P[2])), '② 前の年の月間の印「振(1/D)」で 欠席の行を出さない');
  await ctx.close(); }
// ③ 提供記録入力(今年の 12/29)
{ const { ctx, page, P } = await open('record', `${Y}-12-29`);
  const body = await mainText(page); const i = body.indexOf(fam(P[3]));
  console.log('③ ', i >= 0, JSON.stringify(i >= 0 ? body.slice(i, i + 200) : body.slice(0, 200)));
  ok(i >= 0 && body.includes(`1月${D}日へ振替`) && !body.includes(`12月${D}日へ振替`), `③ 12/29 → 1月${D}日 の振替は「1月${D}日へ振替」`);
  await ctx.close(); }
ok(errs.length === 0, '画面の不具合なし', errs.slice(0, 3));
await b.close();
const n = res.filter(Boolean).length; console.log(`${n}/${res.length}`, n === res.length ? 'PASS' : 'FAIL'); process.exit(n === res.length ? 0 : 1);
