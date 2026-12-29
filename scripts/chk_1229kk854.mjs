// 2026-12-29 trial854 本部「朝のお知らせに未評価の人数は いらない。計画書のところ・サイドバーで 分かるように」「計画書でまだ作っていないものは どんどん」
//   S サイドバーの計画書の名前の下に「未評価 N 名」→ 押すと 作成予定が「未評価」で絞られて開く(人数は 札と同じ)・評価を入れると消える
//   E 保存済みの計画書の行に「運動が未反映」(いちばん新しい計画書・選んだ運動が 個別運動の枠と ちがうとき)→ 押すと編集・反映済みなら出ない・運動を選んでいなければ出ない
//   実行: node chk/chk_1229kk854.mjs [port]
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
const jp = (d) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; const NOW = new Date();
const addD = (n) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d; };
// ───── E 運動が未反映(運動器機能向上計画書)
{ const { ctx, page } = await newPage(); const P = await setup(page, { withMenu: true, sep: true });
  const seed = (exIds, extra) => page.evaluate(([K, pid, exIds, cd, extra]) => { const d = JSON.parse(localStorage.getItem(K));
    d.undoukiRecords = (d.undoukiRecords || []).filter(r => r.patientId !== pid).concat([{ id: 'uk_chk_old', patientId: pid, createdDate: '2026年6月1日', level: '要支援2', longGoal: '前の計画', _exIds: ['ie_b'], createdAt: 1 }, { id: 'uk_chk_new', patientId: pid, createdDate: cd, level: '要支援2', longGoal: '検査の目標', _exIds: exIds, createdAt: 2, ...(extra || {}) }]);
    localStorage.setItem(K, JSON.stringify(d)); }, [K, P.id, exIds, jp(addD(-10)), extra || null]);
  await seed(['ie_b', 'ie_d']); await go(page, 'undouki_keikaku', P.id);
  const rows = page.getByTestId('uk-row'); R((await rows.count()) === 2, 'E 行が 2 つ', await rows.count());
  R((await page.getByTestId('uk-row-expend').count()) === 1 && (await rows.filter({ hasText: '検査の目標' }).getByTestId('uk-row-expend').count()) === 1, 'E いちばん新しい計画書の行だけに「運動が未反映」', await page.getByTestId('uk-row-expend').count());
  await page.getByTestId('uk-row-expend').click(); await page.waitForTimeout(900);
  R((await page.getByTestId('uk-ex-box').count()) === 1 && !(await page.getByTestId('uk-ex-apply').isDisabled()), 'E 押すと 編集の画面が開き「提供記録入力に反映する」が押せる');
  await page.getByTestId('uk-ex-apply').click(); await page.waitForTimeout(900);
  { const d = await ld(page); const p = d.patients.find(x => x.id === P.id); R(p.individualExerciseSlotDefaults.ind_s1 === 'ie_b' && p.individualExerciseSlotDefaults.ind_s2 === 'ie_d', 'E 反映で 個別運動の枠に入る', p.individualExerciseSlotDefaults); }
  await go(page, 'undouki_keikaku', P.id);
  R((await page.getByTestId('uk-row').count()) === 2 && (await page.getByTestId('uk-row-expend').count()) === 0, 'E 反映済みなら 印は出ない');
  await seed([]); await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const p = d.patients.find(x => x.id === pid); p.individualExerciseSlotDefaults = { ind_s1: 'ie_a', ind_s2: 'ie_c' }; localStorage.setItem(K, JSON.stringify(d)); }, [K, P.id]);
  await go(page, 'undouki_keikaku', P.id);
  R((await page.getByTestId('uk-row').count()) === 2 && (await page.getByTestId('uk-row-expend').count()) === 0, 'E 運動を選んでいない計画書には 出ない(前の計画書に選んであっても)');
  await seed(['ie_b', 'ie_d'], { draft: true }); await go(page, 'undouki_keikaku', P.id);
  R((await page.getByTestId('uk-row').filter({ hasText: '検査の目標' }).getByTestId('uk-row-expend').count()) === 0, 'E 一時保存の計画書の行には 出ない');
  await ctx.close(); }
// ───── S サイドバーの 未評価
{ const { ctx, page } = await newPage(); await setup(page, { withMenu: true, sep: true });
  const Q = await page.evaluate(([K, due, cd]) => { const d = JSON.parse(localStorage.getItem(K)); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || ''))).slice(0, 2);
    d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => !ps.some(p => p.id === r.patientId));
    ps.forEach((p, i) => d.tsushoKeikakuRecords.push({ id: 'tk_chk_' + i, patientId: p.id, planType: 'kaigo', createdDate: cd, shortGoal: '検査の短期目標', shortDueDate: due, longGoal: '検査の長期目標', createdAt: 5 + i }));
    localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '1'); return ps.map(p => p.id); }, [K, jp(addD(12)), jp(addD(-80))]);
  R(Q.length === 2, 'S 準備: 要介護の方 2 名に 短期目標の期限が 12 日後の計画書', Q);
  await go(page, 'home', null);
  const grp = page.locator('button', { hasText: /^計画書$/ }).first(); if (!(await page.getByTestId('side-eval-tsusho').count())) { await grp.click().catch(() => {}); await page.waitForTimeout(400); }
  const chip = page.getByTestId('side-eval-tsusho'); const n0 = Number(await chip.getAttribute('data-n').catch(() => '0'));
  R((await chip.count()) === 1 && n0 >= 2 && new RegExp(`未評価${n0}名`).test((await chip.innerText()).replace(/\s+/g, '')), 'S サイドバーの 通所介護計画書の下に「未評価 N 名」', n0);
  const bb = await chip.boundingBox(); const vw = page.viewportSize().width; R(!!bb && bb.x >= 0 && bb.x + bb.width <= 300, 'S 印は サイドバーの幅に収まる', bb && { x: Math.round(bb.x), w: Math.round(bb.width) });
  await chip.click(); await page.waitForTimeout(1200);
  const st = page.getByTestId('kk-stage-eval'); R((await st.count()) === 1 && (await st.getAttribute('data-on')) === '1' && Number(await st.getAttribute('data-n')) === n0, 'S 押すと 作成予定が「未評価」で絞られて開く・人数は 札と同じ', { on: await st.getAttribute('data-on').catch(() => ''), n: await st.getAttribute('data-n').catch(() => '') });
  // もう開いているときに もう一度(絞りを外してから 押す)
  await st.click(); await page.waitForTimeout(300); R((await st.getAttribute('data-on')) === '0', 'S 札を押すと 絞りが外れる');
  await page.getByTestId('side-eval-tsusho').click(); await page.waitForTimeout(600); R((await page.getByTestId('kk-stage-eval').getAttribute('data-on')) === '1', 'S 作成予定を開いたまま 印を押しても「未評価」で絞られる');
  // 名前を押したときは 絞らない
  await go(page, 'home', null); if (!(await page.getByTestId('side-eval-tsusho').count())) { await page.locator('button', { hasText: /^計画書$/ }).first().click().catch(() => {}); await page.waitForTimeout(400); }
  await page.locator('button', { hasText: /通所介護計画書/ }).first().click({ position: { x: 20, y: 8 } }); await page.waitForTimeout(1000);
  R((await page.getByTestId('kk-stage-eval').count()) === 1 && (await page.getByTestId('kk-stage-eval').getAttribute('data-on')) === '0', 'S 名前の方を押したときは 今までどおり(絞らない)');
  // 評価を入れると 人数が減る
  await page.evaluate(([K]) => { const d = JSON.parse(localStorage.getItem(K)); const r = d.tsushoKeikakuRecords.find(x => x.id === 'tk_chk_0'); r.shortAchieve = '達成'; localStorage.setItem(K, JSON.stringify(d)); }, [K]);
  await go(page, 'home', null); if (!(await page.getByTestId('side-eval-tsusho').count())) { await page.locator('button', { hasText: /^計画書$/ }).first().click().catch(() => {}); await page.waitForTimeout(400); }
  const n1 = Number(await page.getByTestId('side-eval-tsusho').getAttribute('data-n').catch(() => '0')); R(n1 === n0 - 1, 'S 評価を入れると 人数が 1 減る', { n0, n1 });
  await ctx.close(); }
console.log(`\nOK ${ok} / NG ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
