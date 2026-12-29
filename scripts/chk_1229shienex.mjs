// 2026-12-29 trial852 本部「計画書の続き」= 残りの 2: 要支援の方の計画書でも(運動器機能向上計画書・個別サービス計画書)
//   U 運動器機能向上計画書: 3 か月の計画の下に「提供記録入力の個別運動」の枠。運動を選ぶ → 反映 → その方の個別運動に入る・紙には出ない・保存しても残る・署名の照合に入らない(単体テスト)
//   T 個別サービス計画書(要支援): Ⅳ 個別の運動の行は 訓練の種類の言葉(新しく作るとき・「提供記録の運動から入れる」)・名前の行は 種類の行に入れ替わる(手で書いた行は残る・頻度と留意点は引き継ぐ)・同じ枠
//   N お店に 個別運動のメニューが無ければ 枠は出ない
//   実行: node chk/chk_1229shienex.mjs [port]
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 500) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const dialogs = []; const K = 'daycareAppData_v3';
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate((K) => JSON.parse(localStorage.getItem(K)), K);
const setup = (page, { withMenu, sep }) => page.evaluate(([K, withMenu, sep]) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true }; d.systemSettings.undoukiSeparate = !!sep;
  const p = d.patients.filter(x => x.status === '利用中' && !x.endDate)[0]; p.careLevel = '要支援2'; p.careLevelFrom = '2026-04-01'; p.careLevelTo = '2027-03-31';
  const base = [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', defaultUnit: '分' }, { id: 'u3', name: '③ﾁｪｽﾄP', type: 'text', defaultUnit: '分' }, { id: 'hp', name: 'ホットパック', type: 'text', defaultUnit: '分' }];
  d.systemSettings.exerciseItems = [...base, { id: 'ind_s1', name: '個別運動①', type: 'individual' }, { id: 'ind_s2', name: '個別運動②', type: 'individual' }]; d.systemSettings.exerciseItemsHistory = [];
  d.systemSettings.individualExerciseItems = withMenu ? [{ id: 'ie_a', name: '立ち上がり', defaultUnit: '回' }, { id: 'ie_b', name: '歩行練習', defaultUnit: '分' }, { id: 'ie_c', name: '階段昇降', defaultUnit: '回' }, { id: 'ie_d', name: '自転車こぎ', defaultUnit: '分' }] : [];
  d.systemSettings.exerciseKinds = {};
  p.individualExercises = [{ itemId: 'ie_a', defaultValue: '10回' }, { itemId: 'ie_c', defaultValue: '' }]; p.individualExercisesHistory = []; p.individualExerciseSlotDefaults = { ind_s1: 'ie_a', ind_s2: 'ie_c' };
  // マシン運動: バイク 10分(持久力)・レッグ 3分(下肢)・チェスト 3分(上肢)・ホットパック 10分(温め・ほぐし = 訓練に数えない)
  const mach = base; p.plannedExercises = { u1: '10分', u2: '3分', u3: '3分', hp: '10分' }; p.plannedExercisesHistory = undefined;
  d.undoukiRecords = (d.undoukiRecords || []).filter(r => r.patientId !== p.id); d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== p.id);
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  return { id: p.id, name: p.name, mach: mach.map(x => x.name) }; }, [K, withMenu, sep]);
const tx = async (page, tid) => ((await page.getByTestId(tid).first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
const _kkNew = async (page) => { if (await page.getByTestId('kk-flow-blank').count()) return page.getByTestId('kk-flow-blank'); return page.getByTestId('kk-flow-start'); };
const pickFlow = async (page, t, label) => {
  const box = page.getByTestId(`${t}-ex-box`); await box.scrollIntoViewIfNeeded();
  R((await box.count()) === 1 && /まだ選んでいません/.test(await tx(page, `${t}-ex-pick`)), `${label} 「提供記録入力の個別運動」の枠(まだ選んでいません)`);
  R(/今:個別運動①立ち上がり／個別運動②階段昇降/.test(await tx(page, `${t}-ex-now`)) && await page.getByTestId(`${t}-ex-apply`).isDisabled(), `${label} 今の個別運動が出る・選ぶ前は反映できない`, await tx(page, `${t}-ex-now`));
  await page.getByTestId(`${t}-ex-open`).click(); await page.waitForTimeout(300);
  R((await page.getByTestId(`${t}-ex-btn`).count()) === 4, `${label} 「＋ 運動を選ぶ」→ お店のメニュー 4 つ`, await page.getByTestId(`${t}-ex-btn`).count());
  await page.getByTestId(`${t}-ex-btn`).filter({ hasText: '歩行練習' }).click(); await page.getByTestId(`${t}-ex-btn`).filter({ hasText: '自転車こぎ' }).click(); await page.waitForTimeout(200);
  await page.getByTestId(`${t}-ex-open`).click(); await page.waitForTimeout(300);
  R((await page.getByTestId(`${t}-ex-btn`).count()) === 2 && /選び直す/.test(await tx(page, `${t}-ex-pick`)), `${label} 閉じると 選んだ 2 つだけ`);
  R(/歩行練習・自転車こぎ/.test(await tx(page, `${t}-ex-picked`)) && !(await page.getByTestId(`${t}-ex-apply`).isDisabled()), `${label} 計画書で選んだ運動(選んだ順)・反映できる`, await tx(page, `${t}-ex-picked`));
  { const h = await page.getByTestId(`${t}-ex-apply`).evaluate(el => Math.round(el.getBoundingClientRect().height)); R(h >= 28, `${label} ボタンの高さ`, h); }
};
const applyFlow = async (page, t, label, P) => {
  dialogs.length = 0; await page.getByTestId(`${t}-ex-apply`).click(); await page.waitForTimeout(1500);
  const msg = dialogs.find(m => /個別運動を、次のようにします/.test(m)) || '';
  R(/個別運動①: 歩行練習（今: 立ち上がり）/.test(msg) && /個別運動②: 自転車こぎ（今: 階段昇降）/.test(msg) && /値を入れた日の記録は変わりません/.test(msg), `${label} 確かめの小窓に 枠ごとの前後`, msg.slice(0, 200));
  const d = await ld(page); const p = d.patients.find(x => x.id === P.id);
  R(p.individualExerciseSlotDefaults.ind_s1 === 'ie_b' && p.individualExerciseSlotDefaults.ind_s2 === 'ie_d', `${label} その方の個別運動の枠に入る`, p.individualExerciseSlotDefaults);
  R(['ie_a', 'ie_c', 'ie_b', 'ie_d'].every(id => (p.individualExercises || []).some(x => x.itemId === id)) && (p.individualExercises.find(x => x.itemId === 'ie_a') || {}).defaultValue === '10回', `${label} 前からの運動と基準値は残る・選んだ運動が足される`, p.individualExercises);
  R((await page.getByTestId(`${t}-ex-same`).count()) === 1 && await page.getByTestId(`${t}-ex-apply`).isDisabled() && (await page.getByTestId(`${t}-ex-box`).count()) === 1, `${label} 反映のあと「反映済みです」・入力の画面は開いたまま`);
};
// ───── U 運動器機能向上計画書
{ const { ctx, page } = await newPage(); const P = await setup(page, { withMenu: true, sep: true });
  await go(page, 'undouki_keikaku', P.id); await (await _kkNew(page)).first().click(); await page.waitForTimeout(1200);
  await pickFlow(page, 'uk', 'U'); await applyFlow(page, 'uk', 'U', P);
  const paper = await page.evaluate(() => { const el = document.getElementById('uk-print-area'); return el ? el.textContent : ''; });
  R(paper.length > 200 && !/歩行練習|自転車こぎ/.test(paper), 'U 選んだ運動は 紙に出ない', paper.length);
  await page.getByTestId('uk-save').click(); await page.waitForTimeout(1200);
  const d = await ld(page); const rec = (d.undoukiRecords || []).filter(x => x.patientId === P.id);
  R(rec.length === 1 && JSON.stringify(rec[0]._exIds) === JSON.stringify(['ie_b', 'ie_d']), 'U 保存しても 選んだ運動が残る', rec.map(x => x._exIds));
  if (process.env.SHOT_DIR) { await go(page, 'undouki_keikaku', P.id); await page.screenshot({ path: `${process.env.SHOT_DIR}/shienex_U.png`, fullPage: true }); }
  await ctx.close(); }
// ───── T 個別サービス計画書(要支援)
{ const { ctx, page } = await newPage(); const P = await setup(page, { withMenu: true, sep: false });
  await go(page, 'tsusho_keikaku', P.id); await (await _kkNew(page)).first().click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('tk-ex-card').count()) === 1, 'T Ⅳ 個別の運動の欄がある');
  const rows = async () => page.getByTestId('tk-ex-row').evaluateAll(els => els.map(el => [...el.querySelectorAll('input')].map(i => i.value)));
  let rs = await rows(); console.log('INFO マシン運動(はじめの 3 つ) =', JSON.stringify(P.mach), '/ 行 =', JSON.stringify(rs));
  const KIND = /訓練|体操/;
  R(rs.length >= 1 && rs.every(r => KIND.test(r[0])), 'T 新しく作ると 行は 訓練の種類の言葉', rs.map(r => r[0]));
  R(JSON.stringify(rs.map(r => r[0])) === JSON.stringify(['下肢の筋力向上訓練', '上肢の筋力向上訓練', '持久力をつける訓練', '歩行訓練']), 'T マシン運動と個別運動を 種類ごとに 1 行ずつ(温め・ほぐしは入れない)', rs.map(r => r[0]));
  R(rs[0][1] === '' && rs[1][1] === '3分' && rs[2][1] === '10分' && rs[3][1] === '', 'T 量は その種類の運動が 1 つのときだけ入る(下肢は レッグと立ち上がりの 2 つ → 空)', rs.map(r => r[1]));
  R(!rs.some(r => /ホットパック|温め|レッグ|バイク|チェスト|ﾚｯｸﾞ|ﾊﾞｲｸ|[①-⑳]/.test(r.join(' '))), 'T 行に 運動の名前・丸数字は出ない');
  R(!rs.some(r => /立ち上がり|階段昇降/.test(r[0])) && rs.some(r => /下肢の筋力向上訓練|歩行訓練/.test(r[0])), 'T 個別運動(立ち上がり・階段昇降)も 種類の言葉に(名前は出ない)', rs.map(r => r[0]));
  R(new Set(rs.map(r => r[0])).size === rs.length, 'T 同じ種類は 1 行にまとまる');
  { const ph = await page.getByTestId('tk-ex-content').first().getAttribute('placeholder'); const ls = await page.getByTestId('tk-ex-content').first().getAttribute('list'); const n = await page.locator('datalist#tk-ex-kinds option').count();
    R(/訓練の種類/.test(ph || '') && ls === 'tk-ex-kinds' && n === 11, 'T 行の欄に 種類の言葉の候補(11 個・温め・ほぐしは無い)', { ph, ls, n }); }
  // 名前の行(前の形)+ 手で書いた行 → 「提供記録の運動から入れる」
  const kindRows = rs.map(r => r[0]);
  await page.evaluate(() => 0); // (下は 画面の欄を書き換える)
  const setRows = async (L) => { // 今の行を消して 入れ直す
    for (let n = await page.getByTestId('tk-ex-row').count(); n > 0; n--) { await page.getByTestId('tk-ex-row').first().locator('button[aria-label="この行を消す"]').click(); await page.waitForTimeout(80); }
    for (let i = 0; i < L.length; i++) { await page.getByTestId('tk-ex-add').click(); await page.waitForTimeout(80); const row = page.getByTestId('tk-ex-row').nth(i);
      await row.getByTestId('tk-ex-content').fill(L[i][0]); await row.getByTestId('tk-ex-amount').fill(L[i][1] || ''); await row.getByTestId('tk-ex-freq').fill(L[i][2] || ''); await row.getByTestId('tk-ex-note').fill(L[i][3] || ''); } await page.waitForTimeout(200); };
  await setRows([['立ち上がり', '10回', '週2回', '手すりを持つ'], ['①バイク', '10分', '', '負荷は軽く'], ['自宅での散歩', '15分', '毎日', '']]);
  await page.getByTestId('tk-ex-fill').click(); await page.waitForTimeout(500); rs = await rows();
  { const en = rs.find(r => r[0] === '持久力をつける訓練'); R(!rs.some(r => r[0] === '①バイク') && !!en && en[1] === '10分' && en[3] === '負荷は軽く', 'T マシン運動の名前の行(①バイク)も 種類の行に入れ替わる', en); }
  R(!rs.some(r => r[0] === '立ち上がり') && rs.some(r => r[0] === '自宅での散歩' && r[1] === '15分' && r[2] === '毎日'), 'T 「提供記録の運動から入れる」: 名前の行は 種類の行に入れ替わる・手で書いた行は残る', rs);
  { const leg = rs.find(r => r[0] === '下肢の筋力向上訓練'); R(!!leg && leg[2] === '週2回' && leg[3] === '手すりを持つ', 'T 名前の行にあった 頻度と留意点は 種類の行に引き継ぐ', leg); }
  R(kindRows.every(k => rs.some(r => r[0] === k)), 'T 種類の行は 新しく作ったときと同じ', { kindRows, now: rs.map(r => r[0]) });
  await page.getByTestId('tk-ex-fill').click(); await page.waitForTimeout(400); { const r2 = await rows(); R(r2.length === rs.length, 'T もう一度押しても 行は増えない', r2.length); }
  await pickFlow(page, 'tk', 'T'); await applyFlow(page, 'tk', 'T', P);
  const paper = await page.evaluate(() => { const el = document.getElementById('tk-print-area'); return el ? el.textContent : ''; });
  R(/個別の運動（機能訓練）の実施内容/.test(paper) && /下肢の筋力向上訓練/.test(paper) && !/歩行練習|自転車こぎ/.test(paper), 'T 紙: 行は 種類の言葉・選んだ運動は出ない', paper.length);
  await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  const d = await ld(page); const rec = (d.tsushoKeikakuRecords || []).filter(x => x.patientId === P.id);
  R(rec.length === 1 && JSON.stringify(rec[0]._exIds) === JSON.stringify(['ie_b', 'ie_d']) && (rec[0].exercises || []).some(x => x.content === '下肢の筋力向上訓練'), 'T 保存しても 選んだ運動と 種類の行が残る', rec.map(x => [x._exIds, (x.exercises || []).map(e => e.content)]));
  if (process.env.SHOT_DIR) { await page.screenshot({ path: `${process.env.SHOT_DIR}/shienex_T.png`, fullPage: true }); }
  await ctx.close(); }
// ───── N メニューが無い店舗
{ const { ctx, page } = await newPage(); const P = await setup(page, { withMenu: false, sep: true });
  await go(page, 'undouki_keikaku', P.id); await (await _kkNew(page)).first().click(); await page.waitForTimeout(1200);
  R((await page.getByTestId('uk-content').count()) === 3 && (await page.getByTestId('uk-ex-box').count()) === 0, 'N 個別運動のメニューが無い店舗には 枠を出さない(運動器)');
  await ctx.close(); }
console.log(`\nOK ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
