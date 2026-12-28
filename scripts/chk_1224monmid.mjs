// 2026-12-24 trial817 / 1224c モニタリングを「月の途中」で作ったとき(本部「24日に作った文に 25日・28日のことが書いてある・
//   3回来ているのに 4回のうち3回・日付の順が合わない・当月は通所が無いのに 体力測定を行い」)
//   時計を 2026-12-24(木) に止めて確かめる。AI は /api/ai-draft を差し替え(渡す文を受け取り、先の日付の入った文を返す)
//   1 渡す文に 先の日の記録(25日の空の出席・28日の振替・26日の支援経過表)が無い 2 回数は「12月24日までの予定」
//   3 月の途中の決まり・日付の順の決まりがある 4 前の月の体力測定を 当月の測定として渡さない
//   5 返ってきた文のうち 先の日付の文は落とす 6 通所が無い方の定型の文に 体力測定が無い 7 年が明けてから 12月分(済んだ月)を作ると 今までどおり
//   8 (--trial) 何も入れずに確定の前に確かめ 9 (--trial) 本部の 18 項目のルール・実施日・利用状況が渡る 10 (--trial) AI の「要確認」は職員の画面にだけ出て、先の日付の点は外し、「確かめました」・確定で外れる
//   11 (--trial・trial818) 上限の人数 = その月の対象の方(休止中・月の途中で退所の方も) 12 通所が無くても 休止の理由がある方は AI(① は 実施できなかった)・材料の無い方は 決まった文
//   13 (1224d) 文の入っている方に AI をもう一度かけると 文を作り直す(手で直した文も)・確定済みの方は そのまま(AI も呼ばない・確定も外れない)
//   --dump で渡す文を表示(名前は見本の架空の方)
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175'; const DUMP = process.argv.includes('--dump'); const ASK = process.argv.includes('--trial'); // --trial = 試験版だけの分(何も入れずに確定 の前の確かめ・本部の 18 項目のルール・要確認の箱)
const b = await chromium.launch(); const r = {};
let page; const sent = []; let phase = '検査'; let cut = ''; // cut: 'check' = 要確認の途中で切れた返事 / 'cell' = 欄の途中で切れた返事(12/24 長さの上限)
const boot = async (iso) => {
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date(iso) });
page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)));
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent.push(JSON.parse(route.request().postData() || '{}'));
  const _cutOf = (t) => cut === 'check' ? t.slice(0, t.indexOf('12月26日の受診') + 4) : cut === 'cell' ? t.slice(0, t.indexOf('"s4"') + 22) : t;
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...(cut ? { stop_reason: 'max_tokens' } : {}), content: [{ type: 'text', text: _cutOf(JSON.stringify({
    s1: { sel: '実施できた', text: `${phase}の文1。` }, goal: { sel: '', text: `${phase}の文2。` }, s2: { sel: '', text: `${phase}の文3。` },
    s3: { sel: '変化なし', text: '12月22日は通所されました。12月25日の振替では運動に取り組まれました。28日は活動意欲も感じられました。' }, s4: { sel: '', text: '検査の文5。' },
    check: ['要確認：12月8日の血圧が高めだった理由', '12月26日の受診の結果'] })) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
// 火・金が基本利用日の方を 3 人: A = 通所あり(先の日の空の記録つき) / B = 通所なし(10月の体力測定あり) / C = 通所 2 回(定型の文を確かめる)
const info = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026, M = 12;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年12月');
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[12]/.test(String((h && (h.date || h)) || '')));
  const act = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 5); if (act.length < 5) return null;
  act.forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate; });
  const ids = new Set(act.map(p => p.id));
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) act.forEach(p => { delete d.monthlyShifts[k][p.id]; }); });
  const [A, B, C, D2, E2] = act; let n = 0;
  // D2 = 休止中(理由あり・通所なし) / E2 = 月の途中(12/10)で利用終了・通所なし
  D2.status = '休止'; D2.pauseHistory = [{ fromDate: '2026-12-01', reason: '入院のため' }]; E2.status = '利用終了'; E2.endDate = '2026-12-10'; const mk = (p, m, day, o) => ({ id: 'chk_monmid_' + (n++), patientId: p.id, date: `${m}月${day}日`, year: Y, ...o });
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
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { A: A.name, B: B.name, C: C.name, D: D2.name, E: E2.name, ids: [A.id, B.id, C.id, D2.id, E2.id] };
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
let asked = 0; const confirmRow = async (nm) => { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); await row.locator('button[title^="内容を確定します"]').first().click(); await page.waitForTimeout(500);
  if (await page.getByText('決まった文（通所の回数・血圧の平均など）を入れて確定します', { exact: false }).count()) asked++;
  await page.locator('button:visible', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(900); };
await confirmRow(info.B);
const pA = (sent[0] && sent[0].messages && sent[0].messages[0].content) || ''; if (DUMP) console.log(pA);
r.ai_once = sent.length === 1;
const day = pA.slice(pA.indexOf('日ごとの記録（日付順・通所した日'), pA.indexOf('各項目で、必ず下記の選択肢'));
r.day_block = day.includes('・12月1日 出席: 血圧118/72') && day.includes('・12月18日 欠席（私用のため）') && day.includes('・12月22日 出席（通所）');
r.no_future_day = !/12月2[5-9]日/.test(day) && !day.includes('検査の先の日の行');
r.sp_past = day.includes('検査の経過の行（10日）');
r.no_nashi = !pA.includes('数値の記録なし');
// ★ trial837: 月の途中は 予定の回数(分母)を渡さない(「○回のうち○回」と書かれるため)
r.count_sofar = pA.includes('通所実績: 当月に通所あり。この方の当月の予定は、まだ') && pA.includes('文には利用の回数・お休みの回数を書かない') && !/通所実績: [^\n]*[0-9]回ご利用/.test(pA) && !pA.includes('通所実績: 12月24日までの予定'); // trial843: 予定が残っている方には 回数を渡さない
r.mid_rule = pA.includes('【対象月はまだ途中】きょうは12月24日') && (pA.includes('12月25日〜31日は実施日より後（まだ起きていない）。その日の利用・欠席・体調を書かない') || pA.includes('12月25日〜31日のことは、まだ起きていないので書かない')) && pA.includes('当月の予定がまだ残っています') && pA.includes('「○日までに」「○日時点で」「これまでのところ」とも書かない') && pA.includes('「休まず」「予定どおり」「月を通して」') && !pA.includes('12月24日までの予定7回のうち');
r.order_rule = pA.includes('かならず起きた順に書く') && pA.includes('前の通所を「再開後」と書かない') && (pA.includes('「数値の記録はない」とは書かない') || pA.includes('記録があるか無いかそのものは書かない'));
r.no_old_fitness = !pA.includes('体力測定（当月に実施）') && !pA.includes('2026-09-10');
const sA = await sheetOf(info.ids[0], '2026年12月'); const sB = await sheetOf(info.ids[1], '2026年12月');
r.future_dropped = !!sA && sA.sheet.s3.text === '12月22日は通所されました。' && sA.sheet.s1.text === '検査の文1。';
r.noatt_text = !!sB && !JSON.stringify(sB.sheet).includes('体力測定') && sB.sheet.s3.text.includes('12月は24日までご利用がなかったため、通所時のご様子をうかがうことができませんでした。') && sB.sheet.s1.text.includes('12月は24日までご利用がなかったため') && sB.sheet.s1.sel === '実施できなかった' && sB.sheet.s3.sel === '経過観察を要する';
r.not_confirmed = !!sA && !sA.confirmed;
// C: 何も入れずに確定 = 定型の文(月の途中は きょうまでの予定に対して)
await confirmRow(info.C);
const sC = await sheetOf(info.ids[2], '2026年12月');
r.default_sofar = !!sC && !/[0-9]+回ご利用/.test(sC.sheet.s1.text) && !sC.sheet.s1.text.includes('までに') /* trial843: 予定が残っている方の決まった文は 回数を出さない */ && sC.sheet.s1.text.includes('送迎を行いました。') && !sC.sheet.s1.text.includes('のうち') && sC.sheet.s1.sel === '一部実施できなかった' && !sC.sheet.s3.text.includes('体力測定');
if (ASK) { r.ask_before_default = asked === 2;
  // ★ 2026-12-28 trial840: 指示を 1 本に組み直した(lib/monRules.js の monDraftGuide)。18 項目の番号は 9 つに・字数は「120 字まで」に
  r.hq_rules = pA.includes('■ かならず守ること（本部の指示）') && [...Array(9)].every((_, i) => pA.includes(`\n${i + 1}. `)) && pA.includes('上155以上/下90以上、上100未満') && pA.includes('各欄は 180 字まで') && pA.includes('"check":[]') && !pA.includes('今後も見守っていきます」「継続して支援');
  r.hq_lines = pA.includes('実施日（この表を作る日）: 2026年12月24日') && pA.includes('利用状況: 利用中');
  const recA = await page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月') || null; }, [info.ids[0]]);
  r.check_saved = !!recA && JSON.stringify(recA.monAiCheck) === JSON.stringify(['12月8日の血圧が高めだった理由']); // 先の日付(26日)の点は外す
  const box = page.getByTestId(`mon-aicheck-${info.ids[0]}`); r.check_box = await box.count() === 1 && (await box.innerText()).includes('12月8日の血圧が高めだった理由') && (await box.innerText()).includes('担当ケアマネの画面には出ません');
  // 文を直しても 要確認は残る → 「確かめました」で消える
  await page.getByTestId(`mon-aicheck-done-${info.ids[0]}`).click(); await page.waitForTimeout(900);
  const recA2 = await page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月') || null; }, [info.ids[0]]);
  r.check_cleared = !!recA2 && !recA2.monAiCheck && recA2.sheet.s1.text === '検査の文1。' && await box.count() === 0; }
if (ASK) { // trial818: 上限の人数と、通所が無い方の AI
  const q = await page.getByTestId('mon-ai-quota').innerText(); const lim = Number((q.match(/上限(\d+)回/) || [])[1]); const nRows = await page.locator('.tsu-mon-table tbody tr').count();
  const names = await page.locator('.tsu-mon-table tbody tr .tsu-mon-name').allInnerTexts();
  r.quota_heads = lim === nRows * 2 && names.some(x => x.includes(info.D)) && names.some(x => x.includes(info.E));
  sent.length = 0; r.rows_abs = await ai([info.D]); const pD = (sent.map(x => x.messages[0].content).find(x => x.includes(info.D))) || ''; if (DUMP) console.log(pD.slice(pD.indexOf('利用者:'), pD.indexOf('利用者:') + 260));
  r.abs_ai = pD.includes('利用状況: 長期のお休み中（2026年12月1日から・理由: 入院のため）') && pD.includes('【この方は当月の通所がありません】') && pD.includes('12月24日まで一度も通所なし');
  const sD = await sheetOf(info.ids[3], '2026年12月'); r.abs_saved = !!sD && sD.sheet.s1.sel === '実施できなかった' && sD.sheet.s1.text === '検査の文1。' && !sD.confirmed;
  r.abs_nomaterial_default = !!sB && sB.sheet.s3.text.includes('うかがうことができませんでした'); }
// ---- 作り直し: A(文あり・未確定)の ② を手で直したことにして、A と C(確定済み)を選んで AI をもう一度
{ await page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月'); rec.sheet.goal = { sel: '達成', text: '手で直した文。' }; rec.sheet.implDate = '2026-12-15'; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [info.ids[0]]);
  await open('2026-12'); const q0 = Number(((await page.getByTestId('mon-ai-quota').innerText()).match(/(\d+)回使用済み/) || [])[1]);
  phase = '作り直し'; sent.length = 0;
  for (const nm of [info.A, info.C]) await page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first().locator('input[type="checkbox"]').first().check();
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(500);
  r.redo_conf_ask = (await page.locator('body').innerText()).includes('1名 は確定済みです'); // 12/24 夜: 確定済みの方も作り直すか聞く → ここは「キャンセル」(そのまま)
  await page.locator('button:visible', { hasText: /^キャンセル$/ }).last().click(); await page.waitForTimeout(500);
  const dlg = await page.locator('body').innerText(); r.redo_notice = dlg.includes('すでに文が入っている 1名 は、AI の文で書き直します') && dlg.includes('確定済みの 1名 は作り直しません');
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(600);
  const a2 = await sheetOf(info.ids[0], '2026年12月'); const c2 = await sheetOf(info.ids[2], '2026年12月');
  r.redo_impl = !!a2 && a2.sheet.implDate === '2026-12-24'; // 15 日に作った表を 24 日に作り直す → 実施日も 24 日
  r.redo_text = !!a2 && a2.sheet.s1.text === '作り直しの文1。' && a2.sheet.goal.text === '作り直しの文2。' && a2.sheet.goal.sel === '' && !a2.confirmed;
  r.redo_conf_kept = !!c2 && c2.confirmed === true && JSON.stringify(c2.sheet) === JSON.stringify(sC.sheet) && sent.length === 1 && !sent.some(x => x.messages[0].content.includes(info.C));
  const q1 = Number(((await page.getByTestId('mon-ai-quota').innerText()).match(/(\d+)回使用済み/) || [])[1]); r.redo_quota = q1 === q0 + 1;
  // ---- 12/24: 長さの上限で途中で切れた返事。要確認の途中 → 5 つの欄は入る / 欄の途中 → その方は作成できない知らせ・前の文は残る
  r.max_tokens = sent.length > 0 && sent.every(x => x.max_tokens === 3000);
  await open('2026-12'); // 前のチェック(A と C)を外す
  phase = '切れた'; cut = 'check'; await ai([info.A]); await page.waitForTimeout(500);
  const a3 = await sheetOf(info.ids[0], '2026年12月'); r.cut_check_ok = !!a3 && a3.sheet.s1.text === '切れたの文1。' && a3.sheet.s4.text === '検査の文5。';
  phase = '欄で切れた'; cut = 'cell'; await page.locator('.tsu-mon-table tbody tr', { hasText: info.A }).first().locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200);
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000);
  let msg = ''; for (let k = 0; k < 3; k++) { msg += await page.locator('body').innerText(); if (!(await page.locator('button:visible', { hasText: /^OK$/ }).count())) break; await page.locator('button:visible', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(500); } // 先に「確定済みの方は作り直していません」の知らせが出る
  r.cut_cell_msg = msg.includes('長さの上限で途中で切れました') && msg.includes('作成できませんでした');
  const a4 = await sheetOf(info.ids[0], '2026年12月'); r.cut_cell_keep = !!a4 && a4.sheet.s1.text === '切れたの文1。';
  cut = '';
  // ---- 12/24 夜: 確定済み(15 日に確定・15 日時点の文)の方を 24 日に作り直す →「作り直しますか」で OK → 文と実施日が 24 日に・確定が外れ・ケアマネのお知らせを取り下げ
  const annC = await page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月');
    rec.sheet.implDate = '2026-12-15'; rec.sheet.s1 = { sel: '実施できた', text: '12月15日時点では、2回ご利用されました。' }; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return rec.monAnnId || ''; }, [info.ids[2]]);
  await open('2026-12'); phase = '確定も作り直し'; sent.length = 0;
  if (DUMP) console.log('CREC', JSON.stringify(await page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月'); return rec && { c: rec.confirmed, ann: rec.monAnnId, impl: rec.sheet.implDate, s1: rec.sheet.s1 }; }, [info.ids[2]])), 'annC', annC, 'C', info.C);
  await page.locator('.tsu-mon-table tbody tr', { hasText: info.C }).first().locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200);
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(500);
  { const _t = await page.locator('body').innerText(); if (DUMP) console.log('ASKDLG', _t.slice(-500).replace(/\n/g, ' / ')); r.conf_redo_ask = _t.includes('1名 は確定済みです'); }
  await page.locator('button:visible', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(500);
  { const _t = await page.locator('body').innerText(); if (DUMP) console.log('CONFDLG', _t.slice(-700).replace(/\n/g, ' / ')); r.conf_redo_notice = _t.includes('うち確定済みの 1名 は 確定が外れます'); }
  await page.locator('button:visible', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000); await page.locator('button:visible', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(600);
  const c3 = await page.evaluate(([id, ann]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rec = (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月');
    return { rec, annLeft: (d.familyPersonalAnnouncements || []).some(a => a.id === ann), tomb: !!(((d.deletedIds || {}).familyPersonalAnnouncements || {})[ann]) }; }, [info.ids[2], annC]);
  r.conf_redo_done = !!c3.rec && !c3.rec.confirmed && c3.rec.sheet.s1.text === '確定も作り直しの文1。' && c3.rec.sheet.implDate === '2026-12-24' && !c3.rec.monAnnId && !!c3.rec.monNotifiedAt && sent.length === 1;
  r.conf_redo_ann = !!annC && !c3.annLeft && c3.tomb;
  phase = '検査'; }
if (DUMP) console.log(JSON.stringify({ sA, sB, sC }, null, 1));
// ---- 年が明けてから 12 月分(済んだ月)を作る = 月全体の数え方・月の途中の決まりなし
sent.length = 0; info = await boot('2027-01-05T10:00:00+09:00'); await open('2026-12'); r.rows_past = await ai([info.A]);
const pP = (sent[0] && sent[0].messages && sent[0].messages[0].content) || ''; if (DUMP) console.log(pP.slice(pP.indexOf('通所実績'), pP.indexOf('通所実績') + 120));
r.past_month = /通所実績: 予定\d+回（基本利用日の数・休業日を除く）のうち\d+回ご利用/.test(pP) && !pP.includes('対象月はまだ途中') && pP.includes('・12月25日 出席（通所）') && pP.includes('・12月1日 出席: 血圧118/72') && pP.includes('検査の先の日の行（26日）');
const sP = await sheetOf(info.ids[0], '2026年12月'); r.past_keep = !!sP && sP.sheet.s3.text.includes('12月25日の振替では運動に取り組まれました。');
if (ASK) { // 済んだ月は 26日の点も残る → 確定すると 要確認は記録から外れる
  const g = () => page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年12月') || null; }, [info.ids[0]]);
  const r1 = await g(); r.check_past = !!r1 && (r1.monAiCheck || []).length === 2;
  await confirmRow(info.A); const r2 = await g(); r.check_gone_on_confirm = !!r2 && r2.confirmed === true && !r2.monAiCheck; }
await b.close();
console.log(JSON.stringify(r, null, 1)); const ng = Object.entries(r).filter(([, v]) => v !== true).map(([k]) => k);
console.log(ng.length ? 'NG ' + ng.join(',') : 'ALL OK'); process.exit(ng.length ? 1 : 0);
