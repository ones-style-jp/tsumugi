// 2026-12-03 ユーザー報告「今月分の体力測定の方が、サービス提供記録入力の名前の上に『体力測定』と出なくなった」(1203a)
//   原因: 提供記録入力の印は「前回+周期の日が今日を過ぎた方」だけ → 月の初めは今月が期限の方に出なかった。
//   体力測定の画面の「当月」と同じ決まり(tsuFitDueThisMonth)にした。サイドバーの数も同じ決まり。
//   見本の 4 人を今日の出席にし、周期 3 か月で
//     A=記録なし(出す) / B=期限が今月の 28 日(今日がそれより後なら今日)(出す) / C=期限が来月(出さない) / D=期限が先月(出す)
//   ①提供記録入力の印 ②サイドバー「体力測定」の数に A・B・D の 3 人が入る(ほかの見本の方の分は差し引く)
//   実行: node scripts/chk_1203fitbadge.mjs [--port 4173]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173'); })();
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 200))); page.on('dialog', d => d.accept());
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const info = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const dow = t.getDay(); const md = `${t.getMonth() + 1}月${t.getDate()}日`;
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
  d.systemSettings.fitnessCycle = { sameForAll: true, jigyo: '3', kaigo: '3', unit: 'ヶ月' };
  const ps = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate && (p.name || '').trim()).slice(0, 4); if (ps.length < 4) return null;
  ps.forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.scheduleChangeHistory = []; p.pauseHistory = []; });
  const ids = ps.map(p => p.id);
  d.fitnessRecords = (d.fitnessRecords || []).filter(f => !ids.includes(f.patientId));
  const dueDay = Math.max(t.getDate(), 28);
  const recB = new Date(t.getFullYear(), t.getMonth() - 3, dueDay); // 期限 = 今月 dueDay
  const recC = new Date(t.getFullYear(), t.getMonth() - 2, 5);      // 期限 = 来月 5 日
  const recD = new Date(t.getFullYear(), t.getMonth() - 4, 15);     // 期限 = 先月 15 日
  [[ps[1], recB], [ps[2], recC], [ps[3], recD]].forEach(([p, dt], i) => d.fitnessRecords.push({ id: `fit_chk_${i}`, patientId: p.id, date: iso(dt), values: { grip: '20' }, _savedAt: Date.now() }));
  d.ticketRecords = (d.ticketRecords || []).filter(x => !(ids.includes(x.patientId) && x.date === md));
  ps.forEach(p => d.ticketRecords.push({ id: `tr_fitb_${p.id}`, patientId: p.id, name: p.name, kana: p.kana || '', date: md, year: t.getFullYear(), status: '出席', tokki: '', _savedAt: Date.now() }));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1');
  return { ids, recB: iso(recB), recC: iso(recC), recD: iso(recD) };
});
r.seed = !!info; if (!info) { console.log('NO SEED'); process.exit(1); }
console.log('seed', info.recB, info.recC, info.recD);
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: '1日', t: Date.now() })));
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const badge = async (pid) => page.evaluate((pid) => { const tr = document.querySelector(`tr[data-rv-pid="${pid}"]`); if (!tr) return null; return [...tr.querySelectorAll('span')].some(s => s.textContent.trim() === '体力測定'); }, pid);
const got = []; for (const id of info.ids) got.push(await badge(id));
console.log('印 A(記録なし)/B(今月)/C(来月)/D(先月):', got);
r.rowsFound = got.every(v => v !== null);
r.A = got[0] === true; r.B = got[1] === true; r.C = got[2] === false; r.D = got[3] === true;
// サイドバーの数: 4 人のうち出すのは 3 人。C の記録を今月が期限に変えると 1 増える
const side = async () => page.evaluate(() => { const el = [...document.querySelectorAll('button,div')].find(x => x.textContent && x.textContent.trim().startsWith('体力測定') && x.querySelector && x.textContent.trim().length < 12); const m = el && el.textContent.match(/(\d+)/); return m ? Number(m[1]) : 0; });
const n1 = await side();
await page.evaluate((ids) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.fitnessRecords = d.fitnessRecords.filter(f => f.patientId !== ids[2]); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, info.ids);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const n2 = await side(); const gotC2 = await badge(info.ids[2]);
console.log('サイドバーの数', n1, '→ C の記録を消すと', n2, ' C の印', gotC2);
r.sideCountsC = n2 === n1 + 1; r.C2 = gotC2 === true;
await b.close();
const ok = Object.values(r).every(Boolean); console.log(r, ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
