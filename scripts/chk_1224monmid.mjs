// 2026-12-24 trial817 / 1224c モニタリングを「月の途中」で作ったとき(本部「24日に作った文に 25日・28日のことが書いてある・
//   3回来ているのに 4回のうち3回・日付の順が合わない・当月は通所が無いのに 体力測定を行い」)
//   時計を 2026-12-24(木) に止めて確かめる。AI は /api/ai-draft を差し替え(渡す文を受け取り、先の日付の入った文を返す)
//   1 渡す文に 先の日の記録(25日の空の出席・28日の振替・26日の支援経過表)が無い 2 回数は「12月24日までの予定」
//   3 月の途中の決まり・日付の順の決まりがある 4 前の月の体力測定を 当月の測定として渡さない
//   5 返ってきた文のうち 先の日付の文は落とす 6 通所が無い方の定型の文に 体力測定が無い 7 年が明けてから 12月分(済んだ月)を作ると 今までどおり
//   --dump で渡す文を表示(名前は見本の架空の方)
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175'; const DUMP = process.argv.includes('--dump');
const b = await chromium.launch(); const r = {};
let page; const sent = [];
const boot = async (iso) => {
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date(iso) });
page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)));
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent.push(JSON.parse(route.request().postData() || '{}'));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({
    s1: { sel: '実施できた', text: '検査の文1。' }, goal: { sel: '', text: '検査の文2。' }, s2: { sel: '', text: '検査の文3。' },
    s3: { sel: '変化なし', text: '12月22日は通所されました。12月25日の振替では運動に取り組まれました。28日は活動意欲も感じられました。' }, s4: { sel: '', text: '検査の文5。' } }) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
// 火・金が基本利用日の方を 3 人: A = 通所あり(先の日の空の記録つき) / B = 通所なし(10月の体力測定あり) / C = 通所 2 回(定型の文を確かめる)
const info = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026, M = 12;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年12月');
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[12]/.test(String((h && (h.date || h)) || '')));
  const act = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 3); if (act.length < 3) return null;
  act.forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate; });
  const ids = new Set(act.map(p => p.id));
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) act.forEach(p => { delete d.monthlyShifts[k][p.id]; }); });
  const [A, B, C] = act; let n = 0; const mk = (p, m, day, o) => ({ id: 'chk_monmid_' + (n++), patientId: p.id, date: `${m}月${day}日`, year: Y, ...o });
  const vit = { bpUpSt: '118', bpDnSt: '72', plSt: '76', temp: '36.4', kibunArrival: 'good' };
  d.ticketRecords.push(
    mk(A, 12, 1, { status: '出席', ...vit }), mk(A, 12, 4, { status: '出席', ...vit }), mk(A, 12, 8, { status: '出席', ...vit }), mk(A, 12, 11, { status: '出席', ...vit }), mk(A, 12, 15, { status: '出席', ...vit }),
    mk(A, 12, 18, { status: '欠席', tokki: '私用のため' }), mk(A, 12, 22, { status: '出席' }),
    mk(A, 12, 25, { status: '出席' }), mk(A, 12, 28, { status: '振替', tokki: '12月18日から振替' }), mk(A, 12, 29, { status: '出席' }),
    mk(B, 12, 25, { status: '出席' }),
    mk(C, 12, 1, { status: '出席', ...vit }), mk(C, 12, 4, { status: '出席', ...vit }), mk(C, 12, 25, { status: '出席' }),
  );
  const fitItem = ((d.systemSettings || {}).fitnessItems || [])[0]; const fv = fitItem ? { [fitItem.id]: '12' } : { x: '12' };
  d.fitnessRecords.push({ id: 'chk_monmid_f1', patientId: A.id, date: '2026-09-10', values: fv }, { id: 'chk_monmid_f2', patientId: B.id, date: '2026-10-06', values: fv }, { id: 'chk_monmid_f3', patientId: C.id, date: '2026-10-06', values: fv });
  A.personalFile = { ...(A.personalFile || {}), supportProgress: [{ id: 'chk_sp1', date: '2026-12-10', staff: '職員A', content: '検査の経過の行（10日）' }, { id: 'chk_sp2', date: '2026-12-26', staff: '職員A', content: '検査の先の日の行（26日）' }] };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { A: A.name, B: B.name, C: C.name, ids: [A.id, B.id, C.id] };
});
if (!info) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
return info; };
let info = await boot('2026-12-24T10:00:00+09:00');
const open = async (ym) => {
  await page.evaluate(([ym]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); }, [ym]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
const ai = async (names) => {
  for (const nm of names) { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true;
};
const sheetOf = (id, per) => page.evaluate(([id, per]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === per); return rec ? { sheet: rec.sheet, confirmed: !!rec.confirmed } : null; }, [id, per]);
// ---- 12 月(月の途中)
await open('2026-12'); r.rows = await ai([info.A]);
// 何も入れずに確定 = 定型の文(通所なしの方の行には チェックが無いので、確定で定型の文を作る)
const confirmRow = async (nm) => { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); await row.locator('button[title^="内容を確定します"]').first().click(); await page.waitForTimeout(500);
  await page.locator('button:visible', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(900); };
await confirmRow(info.B);
const pA = (sent[0] && sent[0].messages && sent[0].messages[0].content) || ''; if (DUMP) console.log(pA);
r.ai_once = sent.length === 1;
const day = pA.slice(pA.indexOf('日ごとの記録（日付順・通所した日'), pA.indexOf('各項目で、必ず下記の選択肢'));
r.day_block = day.includes('・12月1日 出席: 血圧118/72') && day.includes('・12月18日 欠席（私用のため）') && day.includes('・12月22日 出席（通所）');
r.no_future_day = !/12月2[5-9]日/.test(day) && !day.includes('検査の先の日の行');
r.sp_past = day.includes('検査の経過の行（10日）');
r.no_nashi = !pA.includes('数値の記録なし');
r.count_sofar = pA.includes('通所実績: 12月24日までの予定7回（基本利用日の数・休業日を除く）のうち6回ご利用（出席6回・振替0回・臨時0回）');
r.mid_rule = pA.includes('【対象月はまだ途中】きょうは12月24日') && pA.includes('12月25日〜31日のことは、まだ起きていないので書かない') && pA.includes('12月24日までの予定7回のうち') && /月全体の回数（\d+回）と比べて/.test(pA);
r.order_rule = pA.includes('かならず小さい日から順に書く') && pA.includes('前の通所を「再開後」と書かない') && pA.includes('記録があるか無いかそのものは書かない');
r.no_old_fitness = !pA.includes('体力測定（当月に実施）') && !pA.includes('2026-09-10');
const sA = await sheetOf(info.ids[0], '2026年12月'); const sB = await sheetOf(info.ids[1], '2026年12月');
r.future_dropped = !!sA && sA.sheet.s3.text === '12月22日は通所されました。' && sA.sheet.s1.text === '検査の文1。';
r.noatt_text = !!sB && !JSON.stringify(sB.sheet).includes('体力測定') && sB.sheet.s3.text.includes('12月は24日までご利用がなかったため、通所時のご様子をうかがうことができませんでした。') && sB.sheet.s1.text.includes('12月は24日までご利用がなかったため') && sB.sheet.s1.sel === '実施できなかった' && sB.sheet.s3.sel === '経過観察を要する';
r.not_confirmed = !!sA && !sA.confirmed;
// C: 何も入れずに確定 = 定型の文(月の途中は きょうまでの予定に対して)
await confirmRow(info.C);
const sC = await sheetOf(info.ids[2], '2026年12月');
r.default_sofar = !!sC && sC.sheet.s1.text.includes('12月は24日までの予定7回のうち2回ご利用いただきました（出席2回）') && sC.sheet.s1.sel === '一部実施できなかった' && !sC.sheet.s3.text.includes('体力測定');
if (DUMP) console.log(JSON.stringify({ sA, sB, sC }, null, 1));
// ---- 年が明けてから 12 月分(済んだ月)を作る = 月全体の数え方・月の途中の決まりなし
sent.length = 0; info = await boot('2027-01-05T10:00:00+09:00'); await open('2026-12'); r.rows_past = await ai([info.A]);
const pP = (sent[0] && sent[0].messages && sent[0].messages[0].content) || ''; if (DUMP) console.log(pP.slice(pP.indexOf('通所実績'), pP.indexOf('通所実績') + 120));
r.past_month = /通所実績: 予定\d+回（基本利用日の数・休業日を除く）のうち\d+回ご利用/.test(pP) && !pP.includes('対象月はまだ途中') && pP.includes('・12月25日 出席（通所）') && pP.includes('・12月1日 出席: 血圧118/72') && pP.includes('検査の先の日の行（26日）');
const sP = await sheetOf(info.ids[0], '2026年12月'); r.past_keep = !!sP && sP.sheet.s3.text.includes('12月25日の振替では運動に取り組まれました。');
await b.close();
console.log(JSON.stringify(r, null, 1)); const ng = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(ng.length ? 'NG ' + ng.join(',') : 'ALL OK'); process.exit(ng.length ? 1 : 0);
