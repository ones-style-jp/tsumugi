// 2026-12-28 trial846(本部「『記録がまだありませんが』は直してください」「書かれていないものを 自動で外してまとめるなら、チェックボックスは なくていい」)
//   AI は /api/ai-draft を差し替える(本物の AI は呼ばない)。時計は 2026-12-28。対象月は 2026-11。
//   甲 = 8 回ご利用・計画書あり(返事に「記録はまだありませんが」の前置き・「記録なし」だけの文)  乙 = 当月 0 回(8 回とも 欠席の記録)  丙 = 8 回(直しきれない形)
//   A 返ってきた文の断り書きを外す  B 0 回の方は そのまま  C 直しきれない形は 要確認へ  D 指示  E チェックをやめた(設定に項目が無い・前の設定は見ない)
//   F trial847: 記録が 1 つも無い材料は 行ごと渡さない(丙 = 出席の記録だけ)
//   G trial848: 「ケアマネジャーと共有し」「主治医への相談」を外す・通院の結果を 要確認に出さない
//   H trial850: 「その間は通所されていません」を外す・体調の「8回とも… 7回とも」を 1 つの文に・毎回 同じ答えなら 回数を渡さない
//   実行: node chk/chk_1228mon846.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const sent = [];
const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
await ctx.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERR', String(e).slice(0, 200)); ng++; });
const REPLY = {
  '検査 甲': { s1: { sel: '実施できた', text: '持久力と下肢の筋力の運動に取り組まれました。通所時に伺った体調は8回とも、帰宅時に伺った体調は7回とも普通とのことでした。' }, goal: { sel: '一部達成', text: '階段や歩行の動作の記録はまだありませんが、持久力の運動は月の終わりには8分になりました。' }, s2: { sel: '', text: '今月は、ご本人の発言の記録は確認できませんでした。' }, s3: { sel: '変化なし', text: '血圧の記録はありませんでした。' }, s4: { sel: 'このまま継続', text: '下肢の筋力の負荷を25kgに上げましたが、階段の記録はまだありません。' }, check: [] },
  '検査 乙': { s1: { sel: '実施できなかった', text: '当月は通所の記録がありませんでした。' }, goal: { sel: '評価困難', text: '' }, s2: { sel: '', text: '' }, s3: { sel: '', text: '' }, s4: { sel: 'このまま継続', text: '通所を再開されましたら、運動の内容を確かめます。' }, check: [] },
  '検査 丙': { s1: { sel: '実施できた', text: '月の半ばから長期のお休みとなりました。その間は通所されていません。' }, goal: { sel: '一部達成', text: '持久力の運動には月を通して長く取り組まれ、階段の記録はまだありません。' }, s2: { sel: '', text: '' }, s3: { sel: '変化なし', text: 'お変わりなく通所されました。' }, s4: { sel: 'このまま継続', text: '持久力の運動を続けます。内容をケアマネジャーと共有し、主治医への相談の要否を確認します。' }, check: ['通院の結果が記録にないため、確認して記入してください'] },
};
await page.route('**/api/ai-draft', async (route) => {
  if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
  const body = JSON.parse(route.request().postData() || '{}'); sent.push(body);
  const c = String((((body.messages || [])[0]) || {}).content || ''); const nm = Object.keys(REPLY).find(k => c.includes(`利用者: ${k}`)) || '検査 丙';
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(REPLY[nm]) }] }) });
});
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const seed = () => page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const Y = 2026;
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => !/^2026年1[012]月$/.test(x.period));
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate).slice(0, 3); if (ps.length < 3) return null; const [A, B, C] = ps;
  const ss = d.systemSettings; ss.exerciseItems = [{ id: 'u1', name: 'バイク', type: 'text', defaultUnit: '分' }, { id: 'u2', name: 'レッグプレス', type: 'text', defaultUnit: 'kg' }];
  ss.exerciseItemsHistory = []; ss.individualExerciseItems = []; delete ss.exerciseKinds; delete ss.aiUsage; ss.addons = { ...(ss.addons || {}), tsusho_keikaku: true };
  ss.monAiSources = { tokki: false, vital: false }; // 前に チェックを外していたお店の 設定の残り
  if (ss.fitnessCycle) ss.fitnessCycle = { ...ss.fitnessCycle, disabled: false };
  [A, B, C].forEach(p => { p.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-04-01'; delete p.endDate; p.status = '利用中'; p.kiou = ''; p.changeLog = []; p.docUpdates = [];
    p.personalFile = { ...(p.personalFile || {}), supportProgress: [], supportProgressHidden: [], faceSheet: { ...((p.personalFile || {}).faceSheet || {}), kiou: '' } }; });
  A.name = '検査 甲'; B.name = '検査 乙'; C.name = '検査 丙';
  const ids = new Set([A.id, B.id, C.id]);
  d.ticketRecords = (d.ticketRecords || []).filter(t => !ids.has(t.patientId)); d.fitnessRecords = (d.fitnessRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(t => !ids.has(t.patientId)); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(t => !ids.has(t.patientId));
  d.tsushoKeikakuRecords.push({ id: 'chk846_plan', patientId: A.id, createdDate: '令和8年9月1日', createdAt: Date.parse('2026-09-01T09:00:00+09:00'), shortGoal: '検査の短期目標（階段を一人で上り下りする）', longGoal: '検査の長期目標（近所へ買い物に行く）' });
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) { [A, B, C].forEach(p => delete d.monthlyShifts[k][p.id]); } });
  let n = 0; const mk = (pid, m, day, more) => ({ id: 'chk846_' + (n++), patientId: pid, date: `${m}月${day}日`, year: Y, status: '出席', bpUpSt: '122', bpDnSt: '72', plSt: '74', temp: '36.4', kibunArrival: 'good', exercises: { u1: '6分', u2: '20kg' }, ...(more || {}) });
  [6, 13, 20, 27].forEach(day => [A, B, C].forEach(p => d.ticketRecords.push(mk(p.id, 10, day))));
  [3, 6, 10, 13, 17, 20, 24, 27].forEach(day => { d.ticketRecords.push(mk(A.id, 11, day, day === 10 ? { tokki: '検査の特記（歩行が安定）' } : null)); d.ticketRecords.push({ id: 'chk846_' + (n++), patientId: C.id, date: `11月${day}日`, year: Y, status: '出席', exercises: {} }); d.ticketRecords.push({ id: 'chk846_' + (n++), patientId: B.id, date: `11月${day}日`, year: Y, status: '欠席', tokki: '入院のため' }); });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { a: A.id, b: B.id, c: C.id };
});
const open = async (view) => { await page.evaluate(([view]) => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: '2026-11', filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view || 'monitoring', pid: null, t: Date.now() })); }, [view || null]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rowOf = (nm) => page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first();
const ai = async (names) => { for (const nm of names) { const row = rowOf(nm); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(150); }
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3500);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptFor = (nm) => { const x = sent.filter(s => String((((s.messages || [])[0]) || {}).content || '').includes(`利用者: ${nm}`)).pop(); return x ? String(x.messages[0].content) : ''; };
const recOf = (id) => page.evaluate(([id]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.monitoringRecords || []).find(x => x.patientId === id && x.period === '2026年11月') || null; }, [id]);

const ids = await seed(); if (!ids) { console.log('NO PATIENT'); await b.close(); process.exit(1); }
await open(); const went = await ai(['検査 甲', '検査 乙', '検査 丙']);
const tA = promptFor('検査 甲'), tB = promptFor('検査 乙'), tC = promptFor('検査 丙');
R(went && !!tA && !!tB && !!tC, 'AI の下書きを呼べた(3 名ぶん)', sent.length);
const rA = await recOf(ids.a); const sa = rA && rA.sheet; const ca = (rA && rA.monAiCheck) || [];
R(!!sa && sa.goal.text === '持久力の運動は月の終わりには8分になりました。', 'A1 ② の前置き「階段や歩行の動作の記録はまだありませんが、」を外して保存', sa && sa.goal.text);
R(!!sa && sa.goal.sel === '一部達成' && ca.includes('② 目標の動作の記録が無いため、訓練の様子から選びました。確かめてください'), 'A2 ② の評価は そのまま・要確認に「目標の動作の記録が無いため…」', ca);
R(!!sa && sa.s2.text === '' && ca.includes('③ は、書ける記録が無かったため 空にしました。確かめて記入してください'), 'A3 「記録は確認できませんでした」だけの ③ は 空にして 要確認へ', sa && [sa.s2.text, ca]);
R(!!sa && sa.s3.text === 'お変わりなく通所されました。', 'A4 「血圧の記録はありませんでした」だけの ④ は「お変わりなく通所されました。」に', sa && sa.s3.text);
R(!!sa && sa.s4.text === '下肢の筋力の負荷を25kgに上げました。', 'A5 文の終わりの「…が、階段の記録はまだありません。」を外す', sa && sa.s4.text);
R(!!sa && !/記録(は|が)[^。]{0,6}(ありません|ない)/.test([sa.s1.text, sa.goal.text, sa.s2.text, sa.s3.text, sa.s4.text].join('')), 'A6 甲の 5 つの欄に「記録が…ありません」が残っていない');
const rB = await recOf(ids.b); const sb = rB && rB.sheet;
R(!!sb && /通所の記録がありませんでした/.test(sb.s1.text), 'B1 当月 0 回の方の「通所の記録がありませんでした」は そのまま(外さない)', sb && sb.s1.text);
const rC = await recOf(ids.c); const sc = rC && rC.sheet; const cc = (rC && rC.monAiCheck) || [];
R(!!sc && sc.goal.text === '持久力の運動には月を通して長く取り組まれ、階段の記録はまだありません。' && cc.includes('② に「記録がない」という言い方が残っています。直してください'), 'C1 直しきれない形は 文を壊さず残し、要確認に出す', sc && [sc.goal.text, cc]);
R(/前置きにも使わない（「〜の記録はまだありませんが、」「今月は〜の記録がありませんでしたが、」と書き出さない。記録がある話題から文を始める）。/.test(tA), 'D1 指示: 断り書きを 前置きにも使わない');
R(/本文には「目標の動作の記録はまだありません」と書かず、訓練の続き具合だけを書く。/.test(tA), 'D2 指示(計画書のある方の ②): 本文に「目標の動作の記録はまだありません」と書かない');
R(/特記（当月の記録[^\n]*:\n・11月10日: 検査の特記（歩行が安定）/.test(tA) && /血圧122/.test(tA), 'E1 前に チェックを外していたお店(特記・血圧)でも、特記と血圧が渡る');
const now = await page.locator('[data-testid="mon-src-now"]').first().innerText().catch(() => '');
R(/AIの材料：その月にある記録をすべて使います/.test(now) && !/使わない/.test(now) && !/対象外/.test(now) && !/各種設定/.test(now), 'E2 画面の「AIの材料」: その月にある記録をすべて使います', now.slice(0, 80));
const left = await page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).systemSettings || {}).monAiSources || null);
R(JSON.stringify(left) === JSON.stringify({ tokki: false, vital: false }), 'E3 前の設定の値は 消さない(見ないだけ)', left);
await open('settings');
const strip = page.locator('button:visible', { hasText: /^従業員名簿$/ }).first().locator('xpath=..');
const nKk = await strip.locator('button', { hasText: /^計画書$/ }).count(); const nMon = await strip.locator('button', { hasText: /^モニタリング/ }).count();
R(nKk >= 1 && nMon === 0 && (await page.locator('[data-testid="mon-src-setting"]').count()) === 0 && (await page.locator('[data-testid^="mon-src-"][type="checkbox"]').count()) === 0, 'E4 各種設定に「モニタリング」の項目も チェックも無い', { nKk, nMon });
// F trial847: その月に 記録が 1 つも無い材料は、行ごと渡さない(丙 = 出席の記録だけ・血圧 / 体調 / 運動 / 特記 なし)
const recC = tC.slice(tC.indexOf('■ 記録'), tC.indexOf('■ 出力'));
R(!!recC && !/取り組んだ運動メニュー/.test(recC) && !/運動メニューの変化/.test(recC), 'F1 運動の記録が無い方: 運動の行を渡さない(「記録なし」と書かない)');
R(!/バイタル/.test(recC) && !/脈拍: 平均/.test(recC), 'F2 血圧・脈拍・体温が無い方: バイタルの行を渡さない(「基準に当たる日は ありませんでした」と書かない)');
R(!/特記（当月の記録/.test(recC) && !/体調の聞き取り/.test(recC) && !/体調の理由/.test(recC), 'F3 特記・体調が無い方: 行を渡さない');
R(!/記入なし|記録なし|: なし\n(?!$)/.test(recC.replace(/お休み（[^\n]*\n/, '')), 'F4 丙の材料に「記入なし」「記録なし」が無い(お休みの行は別)', (recC.match(/[^\n]*(記入なし|記録なし)[^\n]*/) || [''])[0].slice(0, 80));
R(/通所実績: [^\n]*8回/.test(recC) && /日ごとの記録（/.test(recC), 'F5 通所の回数と 日ごとの記録(出席した日)は 渡る');
const recA = tA.slice(tA.indexOf('■ 記録'), tA.indexOf('■ 出力'));
R(/取り組んだ運動メニュー: バイク、レッグプレス/.test(recA) && /バイタル: 当月は/.test(recA) && /体調の聞き取り（/.test(recA) && !/体調の理由/.test(recA) && !/記入なし/.test(recA), 'F6 記録のある方(甲)は 今までどおり渡る・体調の理由が無ければ その見出しも出さない');
// G trial848: ケアマネジャーに送る文に「ケアマネジャーと共有し」「主治医への相談」を書かない・通院の結果を 要確認に出さない
R(!!sc && sc.s4.text === '持久力の運動を続けます。', 'G1 ⑤ の「内容をケアマネジャーと共有し、主治医への相談の要否を確認します。」を外して保存', sc && sc.s4.text);
R(!cc.some(x => /通院/.test(x)), 'G2 要確認に「通院の結果が記録にない」を出さない', cc);
R(/読むのはケアマネジャー本人なので、「ケアマネジャーと共有します」「ケアマネジャーに報告します」「ケアマネジャーに相談します」とは書かない。/.test(tA) && /「主治医」「医師」「医療機関」への相談・報告・確認は書かない/.test(tA) && !/主治医・ケアマネジャー・ご家族への共有が要るか/.test(tA), 'G3 指示: 共有・主治医を書かない');
R(/"check" にも「通院の結果が記録にありません」のように入れない。/.test(tA) && /空の欄があってよい（うめるための文は書かない）。/.test(tA), 'G4 指示: 通院の結果を 要確認に入れない・空の欄があってよい');
// H trial850(本部「『その間は通所されていません』は 当たり前なので要らない」「『8回とも… 7回とも普通』は 文がおかしい」)
R(!!sa && sa.s1.text === '持久力と下肢の筋力の運動に取り組まれました。通所時・帰宅時にうかがった体調は、いずれも普通とのことでした。', 'H1 体調の「8回とも、… 7回とも」を「通所時・帰宅時にうかがった体調は、いずれも」に', sa && sa.s1.text);
R(!!sc && sc.s1.text === '月の半ばから長期のお休みとなりました。', 'H2 「その間は通所されていません。」を外す', sc && sc.s1.text);
R(/通所時: 毎回「良い」/.test(recA) && !/回うかがった/.test(recA), 'H3 材料: 毎回 同じ答えの体調は 回数を渡さず「毎回」', (recA.match(/体調の聞き取り[^\n]*\n[^\n]*/) || [''])[0].slice(0, 160));
R(/体調をうかがった回数（「8回とも」「7回とも」「全8回」）は書かない。/.test(tA) && /「その間は通所されていません」「お休みの間のご利用はありません」と書き足さない。/.test(tA), 'H4 指示: 体調の回数を書かない・お休みのあいだ 通所していないと書き足さない');
console.log(`\nOK ${ok} / NG ${ng}`);
await b.close(); process.exit(ng ? 1 : 0);
