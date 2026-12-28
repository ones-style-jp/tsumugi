// 2026-12-28 trial840(本部「モニタリングの AI の文に、おかしいという声が多い。直して、5〜10 人で確かめたい」)
//   指示を 1 本に組み直した(lib/monRules.js monDraftGuide)。AI は /api/ai-draft を差し替えて、渡す文と 保存される文を確かめる(本物の AI は呼ばない)。
//   時計は 2026-12-28。対象月は 2026-11(終わった月)。
//   A 渡す文: 新しい指示が入っている・前の言い回し(「意向の記録なし」と書き / 80〜120字 / 理由の記録なし とする)が無い
//   B 材料: お休み 0 回は「なし」(「理由の記録なし」と渡さない)・基準を超えた日はなし・運動を増やした / やめたものは 種類の言葉が先
//   C 返ってきた文: ③ が空なら 空のまま保存(選ぶ欄も空)・要確認が出る・「下肢の筋力（レッグプレス）」の かっこ書きは外して保存
//   D 確定: 空の欄があると 確かめの小窓(キャンセルで 確定しない・OK で確定)／まとめて確定の文にも 人数
//   E 当月の通所が無い方(休止): 血圧・体調・運動の行を渡さない
//   F 締切後の自動確定: 空の欄 + 要確認が残る下書きは 自動で確定しない(要確認を消した下書きは 今までどおり)
//   実行: node chk/chk_1228monguide.mjs 4175   (--dump で渡す文を表示)
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175'; const DUMP = process.argv.includes('--dump');
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const REPLY = { s1: { sel: '実施できた', text: '11月は予定8回のうち8回ご利用されました。下肢の筋力（レッグプレス）と持久力の運動（バイク）に取り組まれました。' }, goal: { sel: '一部達成', text: '歩行（平行棒歩行）を今月から始められました。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: '血圧は落ち着いていました。' }, s4: { sel: 'このまま継続', text: '下肢の筋力（20kgのまま）の運動を続けます。' }, check: ['③ ご本人・ご家族の声の記録がありません。聞き取って記入してください'] };
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  sent.push(JSON.parse(route.request().postData() || '{}'));
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(REPLY) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !/^2026年1[01]月$/.test(x.period));
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 2); if (ps.length < 2) return null; const [A, B] = ps;
  const ss = d.systemSettings; ss.exerciseItems = [{ id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }, { id: 'u2', name: 'レッグプレス', type: 'text', defaultUnit: 'kg' }, { id: 'heikobo', name: '平行棒歩行', type: 'text', defaultUnit: '往復' }];
  ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage; delete ss.monAiSources; ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true };
  [A, B].forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [] }; });
  A.name = '検査 甲'; B.name = '検査 乙'; B.status = '休止'; B.pauseHistory = [{ fromDate: '2026-11-01', toDate: '', reason: '入院（検査の理由）' }];
  const ids = new Set([A.id, B.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { delete d.monthlyShifts[k][A.id]; delete d.monthlyShifts[k][B.id]; } });
  d.tsushoKeikakuRecords.push({ id: 'chk_guide_plan', patientId: A.id, createdDate: '令和8年9月1日', createdAt: Date.parse('2026-09-01T09:00:00+09:00'), shortGoal: '検査の短期目標（10分歩く）', longGoal: '' });
  let n = 0; const mk = (pid, m, day, ex) => ({ id: 'chk_guide_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', kibunDeparture: 'good', exercises: ex });
  [6, 13, 20, 27].forEach(day => { d.ticketRecords.push(mk(A.id, 10, day, { u1: '5分', u2: '20kg' })); d.ticketRecords.push(mk(B.id, 10, day, { u1: '5分' })); });
  [3, 6, 10, 13, 17, 20, 24, 27].forEach(day => d.ticketRecords.push(mk(A.id, 11, day, { u1: '8分', heikobo: '3往復' })));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: A.id, b: B.id };
});
const open = async () => { await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: '2026-11', filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rowOf = (nm) => page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first();
const ai = async (names) => { for (const nm of names) { const row = rowOf(nm); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(150); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3500);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptFor = (nm) => { const x = sent.filter(s => String((((s.messages || [])[0]) || {}).content || '').includes(`利用者: ${nm}`)).pop(); return x ? String(x.messages[0].content) : ''; };
const recOf = (id) => page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年11月') || null; }, [id]);

const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open(); const went = await ai(['検査 甲', '検査 乙']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙');
if (DUMP) { console.log(tA); console.log('=========='); console.log(tB.slice(tB.indexOf('■ 記録'))); }
R(went && !!tA && !!tB, 'AI の下書きを呼べた(2 名ぶんの渡す文を受け取った)', sent.length);
R(/■ かならず守ること（本部の指示）/.test(tA) && /「記録がない」ことを本文に書かない。/.test(tA) && /■ 欄ごとの役割/.test(tA) && /各欄は 180 字まで（表の 1 欄に入る長さ）/.test(tA) && /字数をうめるための文は足さない。/.test(tA), 'A1 新しい指示が入っている(記録が無いことは本文に書かない・欄ごとの役割・表に入る長さまで = trial841)');
R(!/「意向の記録なし」と書き/.test(tA) && !/80〜120字/.test(tA) && !/「理由の記録なし」とする/.test(tA) && !/■ 必ず守るルール/.test(tA), 'A2 前の言い回しが無い(意向の記録なし と書き・80〜120字・理由の記録なし とする)');
R(/sel も text も空 "" にして、"check" に「③ ご本人・ご家族の声の記録がありません。聞き取って記入してください」と入れる。/.test(tA) && /計画の目標に対して、当月どこまで進んだかを、記録にある事実から書く。/.test(tA), 'A3 ③ は 記録が無ければ空にして check へ・② は 計画の目標に対して(目標のある方)');
R(/\nお休み（欠席・長期のお休みの記録がある回）: なし\n/.test(tA) && !/理由の記録なし\n/.test(tA.slice(tA.indexOf('■ 記録'))), 'B1 お休み 0 回は「なし」(「理由の記録なし」と渡さない)', (tA.split('\n').find(l => /^お休み/.test(l)) || '').slice(0, 60));
R(/\nバイタル: 当月は、事業所の基準（上155以上\/下90以上、上100未満）に当たる日も、普段と大きく違う日もありませんでした（血圧・脈拍・体温には、文で触れない）。\n/.test(tA) && !/血圧\(開始\)平均/.test(tA), 'B2 基準に当たる日が無い月は 血圧の平均を渡さない(trial841)');
R(/今月から追加\/再開: 歩行（平行棒歩行）/.test(tA) && /今月は実施なし: 下肢の筋力（レッグプレス）/.test(tA) && /持久力（バイク）: 前月は5分／今月は毎回8分（前月から変わって、そのまま続いている）/.test(tA) /* trial845: 月の中の推移を渡す */, 'B3 増やした・やめた運動も 種類の言葉が先', (tA.split('\n').find(l => /^運動メニューの変化/.test(l)) || '').slice(0, 110));
R(/■ 記録（ここに書かれていることだけが材料）\n利用者: 検査 甲/.test(tA) && /計画の目標（通所介護計画・個別機能訓練計画）:\n【通所介護計画】短期: 検査の短期目標/.test(tA), 'B4 記録の見出しと 計画の目標');
const rA = await recOf(ids.a); const sh = rA && rA.sheet;
R(!!sh && sh.s2 && sh.s2.sel === '' && sh.s2.text === '', 'C1 ③ は 空のまま保存(選ぶ欄も文も)', sh && sh.s2);
R(!!sh && sh.s1.text === '11月は予定8回のうち8回ご利用されました。下肢の筋力と持久力の運動に取り組まれました。' && sh.goal.text === '歩行を今月から始められました。', 'C2 かっこ書きの運動の名前は外して保存', sh && [sh.s1.text, sh.goal.text]);
R(!!sh && sh.s4.text === '下肢の筋力（20kgのまま）の運動を続けます。', 'C3 名前でない かっこ書きは残す', sh && sh.s4.text);
const ck = page.locator(`[data-testid="mon-aicheck-${ids.a}"]`);
R(await ck.count() === 1 && /③ ご本人・ご家族の声の記録がありません。聞き取って記入してください/.test(await ck.innerText()) && Array.isArray(rA.monAiCheck) && rA.monAiCheck.length === 1, 'C4 要確認が 職員の画面に出る');
// D 確定
const confBtn = rowOf('検査 甲').locator('button[title^="内容を確定します"], button[title^="クリックで確定を解除"]').first();
const hasBtn = await confBtn.count();
if (hasBtn) {
  await confBtn.click(); await page.waitForTimeout(500);
  const dlg = await page.locator('body').innerText();
  R(/検査 甲 様の2026年11月のモニタリングは、③ が空のままです（AI が、記録が無いため空にした欄です）。/.test(dlg) && /空のまま確定すると、担当ケアマネの画面と紙にも 空で出ます。/.test(dlg), 'D1 空の欄があると 確定の前に確かめる');
  await page.locator('button', { hasText: /^キャンセル$/ }).last().click(); await page.waitForTimeout(500);
  R(!((await recOf(ids.a)) || {}).confirmed, 'D2 キャンセル → 確定しない');
  await rowOf('検査 甲').locator('input[type="checkbox"]').first().check().catch(() => {}); await page.waitForTimeout(200);
  const bulk = page.locator('[data-testid="mon-bulk-confirm"]').first();
  if (await bulk.count()) { await bulk.click(); await page.waitForTimeout(500); const t2 = await page.locator('body').innerText();
    R(/※ うち1名は、AI が空にした欄（③ 満足度 など）が残っています。/.test(t2), 'D3 まとめて確定の文に 空の欄が残る人数'); await page.locator('button', { hasText: /^キャンセル$/ }).last().click(); await page.waitForTimeout(400); }
  else R(false, 'D3 まとめて確定のボタンが見つからない');
  await confBtn.click(); await page.waitForTimeout(500); await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(900);
  const r2 = await recOf(ids.a); R(!!r2 && r2.confirmed === true && !r2.monAiCheck, 'D4 OK → 確定(要確認は外れる)');
} else { R(false, 'D 確定のボタンが見つからない'); }
// E 通所が無い方
const recB = tB.slice(tB.indexOf('■ 記録'));
R(/利用状況: 長期のお休み中（2026年11月1日から・理由: 入院（検査の理由））/.test(recB) /* ★ trial842: 休止 → 長期のお休み */ && !/バイタル\(参考/.test(recB) && !/体調の聞き取り（/.test(recB) && !/取り組んだ運動メニュー/.test(recB) && !/平均不明/.test(recB), 'E1 当月の通所が無い方: 血圧・体調・運動の行を渡さない');
R(/【この方は当月の通所がありません】/.test(tB) && /③は sel も text も空/.test(tB) && !/意向の記録なし/.test(tB), 'E2 通所が無い方への指示(③ は空・「意向の記録なし」と書かせない)');
// F 自動確定
const f = await page.evaluate(([ida, idb]) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const full = { s1: { sel: '実施できた', text: 'あ' }, goal: { sel: '概ね達成', text: 'い' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: 'う' }, s4: { sel: 'このまま継続', text: 'え' } };
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年10月');
  d.monitoringRecords.push({ id: `${ida}_2026-10_x`, patientId: ida, period: '2026年10月', createdAt: Date.now(), summary: 'あ', sheet: full, confirmed: false, monAiCheck: ['③ ご本人・ご家族の声の記録がありません。聞き取って記入してください'] });
  d.monitoringRecords.push({ id: `${idb}_2026-10_x`, patientId: idb, period: '2026年10月', createdAt: Date.now(), summary: 'あ', sheet: full, confirmed: false });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return true;
}, [ids.a, ids.b]);
await open(); await page.waitForTimeout(1200);
const oct = await page.evaluate(([ida, idb]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const g = (id) => (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年10月') || {}; return { a: !!g(ida).confirmed, b: !!g(idb).confirmed }; }, [ids.a, ids.b]);
R(f && oct.a === false && oct.b === true, 'F1 締切後の自動確定: 空の欄 + 要確認が残る下書きは 確定しない・要確認の無い下書きは 今までどおり確定', oct);
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
