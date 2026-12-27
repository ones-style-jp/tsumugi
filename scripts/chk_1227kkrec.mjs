// 2026-12-27 trial835(本部「計画書の訓練内容を 日々の提供記録へ」)
//   A 個別機能訓練計画書の訓練項目の行で「日々の記録で付ける運動」を選ぶ → 下の枠に 今の個別運動と 選んだ運動が出る
//   B 「提供記録入力に反映する」→ 確かめの文 → その方の個別運動の枠が 計画書の順になる(計画書に無い運動は 空いた枠に残る)
//     ・今までの基準値(10回)は そのまま ・値を入れた日の記録は変わらない ・反映のあとは「反映済みです」
//   C 計画書を保存 → 行に _exIds が残る
//   D 提供記録入力: その方の個別運動に 計画書の運動が はじめから選ばれている
//   E 個別運動のメニューが無い店舗: 個別運動の欄は出ない(訓練の種類は出る)
//   K (trial836) 行ごとに「訓練の種類」を選ぶ → 文の候補・この方の その種類の運動・個別運動の一覧は その種類だけ
//   S (trial836) 各種設定: 運動の名前の右に 訓練の種類(自動 = 名前から)・選ぶと その場で保存・自動に戻すと消える
//   実行: node chk/chk_1227kkrec.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : (process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175'); })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const dialogs = [];
const newPage = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid, extra) => { await page.evaluate(([v, pid, extra]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, ampm: 'AM', t: Date.now(), ...(extra || {}) })), [view, pid, extra || null]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ld = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const pad = (n) => String(n).padStart(2, '0'); const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = new Date(); const prevDay = new Date(today); prevDay.setDate(today.getDate() - 7);
const setup = (page, withMenu, dayIso, prevIso) => page.evaluate(([withMenu, dayIso, prevIso]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  const p = d.patients.filter(x => x.status === '利用中' && /要介護/.test(x.careLevel || ''))[0];
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kinou_keikaku: true };
  d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== p.id);
  const base = (d.systemSettings.exerciseItems || []).filter(x => x && x.type !== 'individual');
  d.systemSettings.exerciseItems = [...base, { id: 'ind_s1', name: '個別運動①', type: 'individual' }, { id: 'ind_s2', name: '個別運動②', type: 'individual' }];
  d.systemSettings.exerciseItemsHistory = [];
  d.systemSettings.individualExerciseItems = withMenu ? [{ id: 'ie_a', name: '立ち上がり', defaultUnit: '回' }, { id: 'ie_b', name: '歩行練習', defaultUnit: '分' }, { id: 'ie_c', name: '階段昇降', defaultUnit: '回' }, { id: 'ie_d', name: '自転車こぎ', defaultUnit: '分' }] : [];
  p.individualExercises = [{ itemId: 'ie_a', defaultValue: '10回' }, { itemId: 'ie_c', defaultValue: '' }]; p.individualExercisesHistory = [];
  p.individualExerciseSlotDefaults = { ind_s1: 'ie_a', ind_s2: 'ie_c' };
  p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleHistory = []; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; delete p.endDate;
  d.holidays = []; d.monthlyShifts = {};
  const x = new Date(prevIso + 'T00:00:00');
  d.ticketRecords = (d.ticketRecords || []).filter(r => r.patientId !== p.id);
  d.ticketRecords.push({ id: 'tr_chk835_prev', patientId: p.id, name: p.name, date: `${x.getMonth() + 1}月${x.getDate()}日`, year: x.getFullYear(), status: '出席', tokki: '', exercises: { ind_s1: { itemId: 'ie_a', value: '10回' } } });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { id: p.id, name: p.name }; }, [withMenu, dayIso, prevIso]);
const openNew = async (page) => { const bl = (await page.getByTestId('kk-flow-blank').count()) ? page.getByTestId('kk-flow-blank') : page.getByTestId('kk-flow-start'); await bl.first().click(); await page.waitForTimeout(1200); };
const tx = async (page, tid) => ((await page.getByTestId(tid).first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
{
  const { ctx, page } = await newPage();
  const P = await setup(page, true, iso(today), iso(prevDay)); await go(page, 'kinou_keikaku', P.id); await openNew(page);
  // A
  const row = page.getByTestId('kk-prog-ex').first(); await row.scrollIntoViewIfNeeded();
  R((await page.getByTestId('kk-prog-ex').count()) >= 1 && /まだ選んでいません/.test(await row.innerText()), 'A 訓練項目の行に「日々の記録で付ける運動」(まだ選んでいません)');
  R(/今:個別運動①立ち上がり／個別運動②階段昇降/.test(await tx(page, 'kk-ex-now')) && await page.getByTestId('kk-ex-apply').isDisabled(), 'A 下の枠: 今の個別運動が出る・選ぶ前は反映できない', await tx(page, 'kk-ex-now'));
  await page.getByTestId('kk-prog-ex-open').first().click(); await page.waitForTimeout(300);
  R((await row.getByTestId('kk-prog-ex-btn').count()) === 4, 'A 「＋ 運動を選ぶ」→ お店のメニュー 4 つ', await row.getByTestId('kk-prog-ex-btn').count());
  await row.getByTestId('kk-prog-ex-btn').filter({ hasText: '歩行練習' }).click(); await row.getByTestId('kk-prog-ex-btn').filter({ hasText: '立ち上がり' }).click(); await page.waitForTimeout(200);
  await page.getByTestId('kk-prog-ex-open').first().click(); await page.waitForTimeout(300);
  R((await row.getByTestId('kk-prog-ex-btn').count()) === 2 && /選び直す/.test(await row.innerText()), 'A 閉じると 選んだ 2 つだけ出る', (await row.innerText()).replace(/\s+/g, ' '));
  R(/歩行練習・立ち上がり/.test(await tx(page, 'kk-ex-picked')) && !(await page.getByTestId('kk-ex-apply').isDisabled()), 'A 下の枠: 計画書で選んだ運動(選んだ順)・反映できる', await tx(page, 'kk-ex-picked'));
  if (process.env.SHOT_DIR) { await page.getByTestId('kk-ex-box').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/kkrec_A.png` }); }
  // B
  dialogs.length = 0; await page.getByTestId('kk-ex-apply').click(); await page.waitForTimeout(1500);
  const msg = dialogs.find(m => /個別運動を、次のようにします/.test(m)) || '';
  R(/個別運動①: 歩行練習（今: 立ち上がり）/.test(msg) && /個別運動②: 立ち上がり（今: 階段昇降）/.test(msg) && /値を入れた日の記録は変わりません/.test(msg), 'B 確かめの文: 枠ごとの 新しい運動と今の運動', msg.replace(/\n+/g, ' / ').slice(0, 160));
  let d = await ld(page); let p = d.patients.find(x => x.id === P.id);
  R(JSON.stringify(p.individualExerciseSlotDefaults) === JSON.stringify({ ind_s1: 'ie_b', ind_s2: 'ie_a' }), 'B 個別運動の枠が 計画書の順になる', p.individualExerciseSlotDefaults);
  R(JSON.stringify(p.individualExercises) === JSON.stringify([{ itemId: 'ie_a', defaultValue: '10回' }, { itemId: 'ie_c', defaultValue: '' }, { itemId: 'ie_b', defaultValue: '' }]), 'B 使う運動に 歩行練習が足される・今までの基準値(10回)と 階段昇降は そのまま', p.individualExercises);
  const tr = d.ticketRecords.find(r => r.id === 'tr_chk835_prev');
  R(!!tr && JSON.stringify(tr.exercises) === JSON.stringify({ ind_s1: { itemId: 'ie_a', value: '10回' } }), 'B 値を入れた日の記録は変わらない', tr && tr.exercises);
  R((await page.getByTestId('kk-ex-same').count()) === 1 && await page.getByTestId('kk-ex-apply').isDisabled() && /今:個別運動①歩行練習／個別運動②立ち上がり/.test(await tx(page, 'kk-ex-now')), 'B 反映のあと: 「反映済みです」・今の欄も新しい運動', await tx(page, 'kk-ex-now'));
  // C
  await page.locator('input[list="kk-prog-content"]').first().fill('トイレに一人で行けるように、立ち上がり訓練と歩行練習を行う'); await page.waitForTimeout(200);
  await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(1800);
  d = await ld(page); const rec = (d.kinouKeikakuRecords || []).filter(r => r.patientId === P.id).pop();
  R(!!rec && JSON.stringify((rec.programs[0] || {})._exIds) === JSON.stringify(['ie_b', 'ie_a']), 'C 計画書を保存 → 行に選んだ運動が残る', rec && rec.programs && rec.programs[0]);
  // D
  await go(page, 'record', null, { date: iso(today) }); await page.waitForTimeout(800);
  const rowTxt = await page.evaluate((name) => { const nm = String(name).replace(/[\s　]+/g, ''); const els = [...document.querySelectorAll('main tr, main [data-rv-row], main [data-pid]')]; const el = els.find(e => (e.innerText || '').replace(/[\s　]+/g, '').includes(nm));
    if (!el) return null; return [...el.querySelectorAll('select')].map(s => ((s.selectedOptions[0] || {}).text || '').replace(/[\s　]+/g, '')).filter(t => /立ち上がり|歩行練習|階段昇降|自転車こぎ/.test(t)); }, P.name);
  R(JSON.stringify(rowTxt) === JSON.stringify(['歩行練習', '立ち上がり']), 'D 提供記録入力: その方の個別運動に 歩行練習・立ち上がりが この順で はじめから選ばれている(階段昇降は選べるが 選ばれていない)', rowTxt);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kkrec_D.png` });
  await ctx.close();
}
{
  const { ctx, page } = await newPage();
  const P = await setup(page, false, iso(today), iso(prevDay)); await go(page, 'kinou_keikaku', P.id); await openNew(page);
  R((await page.getByTestId('kk-prog-ex').count()) === 0 && (await page.getByTestId('kk-ex-box').count()) === 0 && (await page.locator('input[list="kk-prog-content"]').count()) >= 1 && (await page.getByTestId('kk-prog-kind').count()) >= 1, 'E 個別運動のメニューが無い店舗: 個別運動の欄は出ない(訓練の種類は出る)');
  await ctx.close();
}
{ // K 訓練の種類
  const { ctx, page } = await newPage();
  const P = await setup(page, true, iso(today), iso(prevDay)); await go(page, 'kinou_keikaku', P.id); await openNew(page);
  const kr = page.getByTestId('kk-prog-kind').first(); await kr.scrollIntoViewIfNeeded();
  R(/まだ選んでいません/.test(await kr.innerText()) && (await page.getByTestId('kk-prog-kind-sen').count()) === 0, 'K 訓練の種類: はじめは 選んでいない');
  await page.getByTestId('kk-prog-kind-open').first().click(); await page.waitForTimeout(300);
  R((await kr.getByTestId('kk-prog-kind-btn').count()) === 11, 'K 「＋ 種類を選ぶ」→ 11 種類(温め・ほぐしは 訓練に入れない)', await kr.getByTestId('kk-prog-kind-btn').count());
  await kr.getByTestId('kk-prog-kind-btn').filter({ hasText: /^下肢筋力$/ }).click(); await page.waitForTimeout(200);
  await page.getByTestId('kk-prog-kind-open').first().click(); await page.waitForTimeout(300);
  R(/この方のこの種類の運動（日々の記録）:.*立ち上がり/.test((await page.getByTestId('kk-prog-kind-mine').first().innerText()).replace(/[\s　]+/g, '')) && !/階段昇降/.test(await page.getByTestId('kk-prog-kind-mine').first().innerText()), 'K 下肢筋力を選ぶ → この方の その種類の運動(立ち上がり・階段昇降は歩行なので出ない)', (await page.getByTestId('kk-prog-kind-mine').first().innerText()).slice(0, 80));
  await page.getByTestId('kk-prog-kind-sen').first().click(); await page.waitForTimeout(200);
  R((await page.locator('input[list="kk-prog-content"]').first().inputValue()) === '下肢の筋力向上訓練を行う' && (await page.getByTestId('kk-prog-kind-sen').count()) === 0, 'K 「…を文に入れる」→ プログラム内容に 種類の言葉の文', await page.locator('input[list="kk-prog-content"]').first().inputValue());
  await page.getByTestId('kk-prog-ex-open').first().click(); await page.waitForTimeout(300);
  const exr = page.getByTestId('kk-prog-ex').first();
  R((await exr.getByTestId('kk-prog-ex-btn').count()) === 1 && /立ち上がり/.test(await exr.innerText()), 'K 個別運動の一覧は 下肢筋力の運動だけ(立ち上がり)', (await exr.innerText()).replace(/\s+/g, ' ').slice(0, 80));
  if (process.env.SHOT_DIR) { await kr.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOT_DIR}/kkrec_K.png` }); }
  await page.getByTestId('kk-save-close').click(); await page.waitForTimeout(1800);
  const d = await ld(page); const rec = (d.kinouKeikakuRecords || []).filter(r => r.patientId === P.id).pop();
  R(!!rec && JSON.stringify((rec.programs[0] || {})._kinds) === JSON.stringify(['leg']), 'K 保存 → 行に 訓練の種類が残る', rec && rec.programs && rec.programs[0]);
  await ctx.close();
}
{ // S 各種設定
  const { ctx, page } = await newPage();
  await setup(page, true, iso(today), iso(prevDay)); await go(page, 'settings', null);
  await page.locator('button:visible', { hasText: /^サービス提供内容/ }).first().click(); await page.waitForTimeout(800);
  const sel = page.locator('select[data-testid="ex-kind"][data-ex-id="ie_b"]'); await sel.scrollIntoViewIfNeeded().catch(() => {});
  R((await sel.count()) === 1 && (await sel.locator('option').first().innerText()) === '自動（歩行）' && (await sel.inputValue()) === '', 'S 個別運動メニューの「歩行練習」: はじめは 自動（歩行）', (await sel.count()) ? await sel.locator('option').first().innerText() : null);
  R((await page.locator('select[data-testid="ex-kind"]').count()) >= 4 && (await page.locator('select[data-testid="ex-kind"][data-ex-id="ind_s1"]').count()) === 0, 'S マシン運動と個別運動メニューに出る・個別運動の枠(個別運動①)には出ない', await page.locator('select[data-testid="ex-kind"]').count());
  await sel.selectOption('leg'); await page.waitForTimeout(1200);
  let d = await ld(page);
  R(((d.systemSettings || {}).exerciseKinds || {}).ie_b === 'leg' && (await sel.inputValue()) === 'leg', 'S 選ぶと その場で保存(下肢筋力)', (d.systemSettings || {}).exerciseKinds);
  await sel.selectOption(''); await page.waitForTimeout(1200); d = await ld(page);
  R(!('ie_b' in ((d.systemSettings || {}).exerciseKinds || {})), 'S 自動に戻すと 消える', (d.systemSettings || {}).exerciseKinds);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kkrec_S.png` });
  await ctx.close();
}
await b.close();
console.log(ng === 0 ? `ALL PASS ${ok}` : `FAIL ${ng} / ${ok + ng}`); process.exit(ng ? 1 : 0);
