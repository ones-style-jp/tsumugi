// 2026-12-28 trial841(本部「評価困難が多すぎる・書くことがない方は 血圧のことが多い・3 回 4 回来ている方が 2 回 3 回と少なく書かれることがある。
//   データが無いことを理由にした『困難』は やめてほしい(通所が 0 回・月 1 回の方は 困難でよい)。字数は 表に入るまでなら よい」)
//   AI は /api/ai-draft を差し替える(本物の AI は呼ばない)。時計は 2026-12-28。
//   A 渡す文: 字数は 180 字まで(表は 200 字)・評価困難は 0 回か 1 回だけ・基準に当たる日が無い月は 血圧に触れない／利用の回数に合わせた 1 行
//   B 返ってきた文: 8 回来た方の「評価困難」は 空にして 要確認へ・「評価が困難でした」の文を落とす・「血圧も落ち着いていました」を落とす・200 字をこえた文は うしろの文から落とす・1 回の方の「評価困難」は そのまま
//   C 決まった文(AI なしの確定): 血圧の平均を並べない・基準に当たった日があるときだけ 回数
//   D 下書きのあとに ご利用の回数が変わった: 一覧の知らせ・確定の前の確かめ・まとめて確定の文・「直しました」で消える
//   E 締切後の自動確定: 回数が変わった下書きは 確定しない・変わっていない下書きは 今までどおり
//   実行: node chk/chk_1228mon841.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const LONG = 'あ'.repeat(88) + '。' + 'い'.repeat(88) + '。' + 'う'.repeat(40) + '。';
const REPLY_A = { s1: { sel: '実施できた', text: LONG }, goal: { sel: '評価困難', text: '下肢の筋力の運動を続けられました。目標に関わる記録が少なく、評価が困難でした。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: '通所時の体調は8回とも良いで、血圧も落ち着いていました。気になる変化はみられませんでした。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。' }, check: [] };
const REPLY_B = { s1: { sel: '一部実施できなかった', text: '11月は1回ご利用されました。' }, goal: { sel: '評価困難', text: 'ご利用が1回でした。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: '3日の通所では体調は良い様子でした。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。' }, check: [] };
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  const body = JSON.parse(route.request().postData() || '{}'); sent.push(body);
  const isB = String((((body.messages || [])[0]) || {}).content || '').includes('利用者: 検査 乙');
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(isB ? REPLY_B : REPLY_A) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !/^2026年1[012]月$/.test(x.period));
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 3); if (ps.length < 3) return null; const [A, B, C] = ps;
  const ss = d.systemSettings; ss.exerciseItems = [{ id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }, { id: 'u2', name: 'レッグプレス', type: 'text', defaultUnit: 'kg' }];
  ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage; delete ss.monAiSources; ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true };
  [A, B, C].forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [] }; });
  A.name = '検査 甲'; B.name = '検査 乙'; C.name = '検査 丙';
  const ids = new Set([A.id, B.id, C.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { [A, B, C].forEach(p => delete d.monthlyShifts[k][p.id]); } });
  d.tsushoKeikakuRecords.push({ id: 'chk841_plan', patientId: A.id, createdDate: '令和8年9月1日', createdAt: Date.parse('2026-09-01T09:00:00+09:00'), shortGoal: '検査の短期目標（10分歩く）', longGoal: '' });
  let n = 0; const mk = (pid, m, day, o) => ({ id: 'chk841_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', kibunDeparture: 'good', exercises: { u1: '5分' }, ...(o || {}) });
  const ab = (pid, m, day) => ({ id: 'chk841_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '欠席', tokki: '検査の理由（私用）' });
  [6, 13, 20, 27].forEach(day => [A, B, C].forEach(p => d.ticketRecords.push(mk(p.id, 10, day))));
  [3, 6, 10, 13, 17, 20, 24, 27].forEach(day => { d.ticketRecords.push(mk(A.id, 11, day)); d.ticketRecords.push(mk(C.id, 11, day, day === 17 ? { bpUpSt: '160', bpDnSt: '95' } : null)); d.ticketRecords.push(day === 3 ? mk(B.id, 11, day) : ab(B.id, 11, day)); });
  [1, 4, 8, 11, 15, 18, 22, 25].forEach(day => d.ticketRecords.push(mk(A.id, 12, day)));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: A.id, b: B.id, c: C.id };
});
const open = async (ym) => { await page.evaluate(([ym]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym, filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); }, [ym || '2026-11']);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rowOf = (nm) => page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first();
const ai = async (names) => { for (const nm of names) { const row = rowOf(nm); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(150); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3500);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptFor = (nm) => { const x = sent.filter(s => String((((s.messages || [])[0]) || {}).content || '').includes(`利用者: ${nm}`)).pop(); return x ? String(x.messages[0].content) : ''; };
const recOf = (id, period) => page.evaluate(([id, period]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === period) || null; }, [id, period || '2026年11月']);
const confBtnOf = (nm) => rowOf(nm).locator('button[title^="内容を確定します"], button[title^="クリックで確定を解除"]').first();

const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open('2026-11'); const went = await ai(['検査 甲', '検査 乙']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙');
R(went && !!tA && !!tB, 'AI の下書きを呼べた(2 名ぶん)', sent.length);
// A 渡す文
R(/各欄は 180 字まで（表の 1 欄に入る長さ）。記録に書くことが多い方は、この長さまで使って具体的に書いてよい。/.test(tA) && /"text" は 180 字まで。/.test(tA) && !/120 字まで/.test(tA), 'A1 字数は 180 字まで(表は 200 字)・120 字の文は無い');
R(/「評価困難」を選んでよいのは、当月のご利用が 0 回か 1 回のときだけ。/.test(tA) && /当月のご利用が 2 回以上あれば、かならず次の 4 つから選ぶ/.test(tA) && !/目標に関わる事実が記録に一つも無い/.test(tA), 'A2 評価困難は 0 回か 1 回だけ(記録が無いことを理由にしない)');
R(/そうした日が無い月は、血圧・脈拍・体温には触れない。/.test(tA) && !/落ち着いていたなら「血圧は落ち着いていました」程度にとどめる/.test(tA), 'A3 基準に当たる日が無い月は 血圧に触れない');
R(/【この方は当月に 8 回ご利用があります】②で「評価困難」は選ばない。/.test(tA) && /【この方は当月のご利用が 1 回です】②は「評価困難」を選んでよい/.test(tB), 'A4 利用の回数に合わせた 1 行(8 回の方 / 1 回の方)');
R(/\nバイタル: 当月は、事業所の基準（上155以上\/下90以上、上100未満）に当たる日も、普段と大きく違う日もありませんでした（血圧・脈拍・体温には、文で触れない）。\n/.test(tA) && !/血圧\(開始\)平均/.test(tA), 'A5 基準に当たる日が無い方には 血圧の平均を渡さない');
// B 返ってきた文
const rA = await recOf(ids.a); const sh = rA && rA.sheet; const rB = await recOf(ids.b);
R(!!sh && sh.goal.sel === '' && sh.goal.text === '下肢の筋力の運動を続けられました。', 'B1 8 回来た方の「評価困難」は 空に・「評価が困難でした」の文は落とす', sh && sh.goal);
R(!!rA && Array.isArray(rA.monAiCheck) && rA.monAiCheck.some(t => /② の評価（達成・概ね達成・一部達成・未達成）を選んでください。AI が選べませんでした/.test(t)), 'B2 要確認に「② の評価を選んでください」', rA && rA.monAiCheck);
R(!!sh && sh.s3.text === '通所時の体調は、毎回良い様子でした。' /* trial850: 体調の「8回とも」は「毎回」に */ /* trial843: 「気になる変化はみられませんでした」(無かったことだけの文)も落とす */, 'B3 「血圧も落ち着いていました」を落とす・「良いで、」を直す', sh && sh.s3.text);
R(!!sh && sh.s1.text === 'あ'.repeat(88) + '。' + 'い'.repeat(88) + '。' && [...sh.s1.text].length <= 200, 'B4 200 字をこえた文は うしろの文から落とす(文の途中では切らない)', sh && [...sh.s1.text].length);
R(!!rB && rB.sheet.goal.sel === '評価困難' && rB.sheet.goal.text === 'ご利用が1回でした。', 'B5 1 回の方の「評価困難」は そのまま', rB && rB.sheet.goal);
R(!!rA && rA.monUse && rA.monUse.n === 8 && rB.monUse && rB.monUse.n === 1, 'B6 下書きのときの回数を控える(8 回 / 1 回)', [rA && rA.monUse, rB && rB.monUse]);
// C 決まった文(AI なしの確定)
await confBtnOf('検査 丙').click(); await page.waitForTimeout(500);
const dlgC = await page.locator('body').innerText();
await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(900);
const rC = await recOf(ids.c); const s3c = rC && rC.sheet && rC.sheet.s3 && rC.sheet.s3.text;
R(/まだ何も入っていません/.test(dlgC) && !!rC && rC.confirmed === true, 'C1 何も入っていない方の確定(決まった文)');
R(!!s3c && !/血圧平均/.test(s3c) && !/体温平均/.test(s3c) && !/バイタルは/.test(s3c), 'C2 決まった文に 血圧・体温の平均を並べない', s3c);
R(!!s3c && /血圧が高め（上155以上／下90以上）の日が1回ありました。/.test(s3c) && /通所時と帰宅時にうかがっている体調は、どちらもおおむね「良い」とのことでした。/.test(s3c) /* ★ trial842: 聞き取りだと分かる文に */, 'C3 基準に当たった日があるときだけ 回数を書く');
// D 下書きのあとに回数が変わった(12 月・20 日に作った下書き → 22 日・25 日に来た)
await page.evaluate(([ida]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.monitoringRecords.push({ id: `${ida}_2026-12`, patientId: ida, period: '2026年12月', createdAt: Date.parse('2026-12-20T10:00:00+09:00'), summary: 'あ', confirmed: false,
    sheet: { implDate: '2026-12-20', recorder: '検査', s1: { sel: '実施できた', text: '12月20日までに6回ご利用されました。' }, goal: { sel: '一部達成', text: 'い' }, s2: { sel: '概ね満足', text: 'う' }, s3: { sel: '変化なし', text: 'え' }, s4: { sel: 'このまま継続', text: 'お' } } });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [ids.a]);
await open('2026-12');
const st = page.locator(`[data-testid="mon-stale-${ids.a}"]`);
R(await st.count() === 1 && /下書きを作ったあとに、ご利用の回数が変わっています（下書きのとき 6回 → いま 8回）/.test(await st.innerText().catch(() => '')), 'D1 一覧に知らせ(下書きのとき 6 回 → いま 8 回)');
await confBtnOf('検査 甲').click(); await page.waitForTimeout(500);
const dlgD = await page.locator('body').innerText();
R(/検査 甲 様の2026年12月のモニタリングは、下書きを作ったあとに ご利用の回数が変わっています（下書きのとき 6回 → いま 8回）。/.test(dlgD), 'D2 確定の前に確かめる');
await page.locator('button', { hasText: /^キャンセル$/ }).last().click(); await page.waitForTimeout(500);
R(!((await recOf(ids.a, '2026年12月')) || {}).confirmed, 'D3 キャンセル → 確定しない');
await rowOf('検査 甲').locator('input[type="checkbox"]').first().check().catch(() => {}); await page.waitForTimeout(200);
const bulk = page.locator('[data-testid="mon-bulk-confirm"]').first();
if (await bulk.count()) { await bulk.click(); await page.waitForTimeout(500); const t2 = await page.locator('body').innerText();
  R(/※ うち1名は、下書きを作ったあとに ご利用の回数が変わっています。/.test(t2), 'D4 まとめて確定の文に 人数'); await page.locator('button', { hasText: /^キャンセル$/ }).last().click(); await page.waitForTimeout(400); }
else R(false, 'D4 まとめて確定のボタンが見つからない');
await page.locator(`[data-testid="mon-stale-done-${ids.a}"]`).click(); await page.waitForTimeout(700);
const rD = await recOf(ids.a, '2026年12月');
R(await st.count() === 0 && !!rD && rD.monUse && rD.monUse.n === 8 && !rD.confirmed, 'D5 「直しました（消す）」で 知らせが消える(回数を控え直す)', rD && rD.monUse);
// E 締切後の自動確定(11 月: 甲 = 25 日に作った下書き → そのあと 27 日に来た / 乙 = 月が終わってから作った下書き)
//   ※ 端末の控えは 35 日ぶんだけ(本番は クラウドから読む)。開き直したあとに残るのは 11/24・11/27 の記録なので、その日で確かめる
await page.evaluate(([ida, idb]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const full = (impl) => ({ implDate: impl, recorder: '検査', s1: { sel: '実施できた', text: 'あ' }, goal: { sel: '概ね達成', text: 'い' }, s2: { sel: '概ね満足', text: 'う' }, s3: { sel: '変化なし', text: 'え' }, s4: { sel: 'このまま継続', text: 'お' } });
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !(x.period === '2026年11月' && (x.patientId === ida || x.patientId === idb)));
  d.monitoringRecords.push({ id: `${ida}_2026-11_x`, patientId: ida, period: '2026年11月', createdAt: Date.now(), summary: 'あ', sheet: full('2026-11-25'), confirmed: false });
  d.monitoringRecords.push({ id: `${idb}_2026-11_x`, patientId: idb, period: '2026年11月', createdAt: Date.now(), summary: 'あ', sheet: full('2026-12-02'), confirmed: false });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, [ids.a, ids.b]);
await open('2026-11'); await page.waitForTimeout(1200);
const nov = await page.evaluate(([ida, idb]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const g = (id) => (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年11月') || {}; return { a: !!g(ida).confirmed, b: !!g(idb).confirmed, days: (d.ticketRecords || []).filter(t => t.patientId === ida && /^11月/.test(t.date)).map(t => t.date) }; }, [ids.a, ids.b]);
R(nov.a === false && nov.b === true, 'E1 締切後の自動確定: 回数が変わった下書きは 確定しない・変わっていない下書きは 今までどおり確定', nov);
R(await page.locator(`[data-testid="mon-stale-${ids.a}"]`).count() === 1, 'E2 確定されなかった方には 一覧に知らせが出ている');
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
