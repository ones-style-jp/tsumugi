// 2026-12-30 trial858 計画書の残り「訓練の種類ごとの実施回数を 評価とモニタリングに」
//   T 通所介護計画書: 見直しの「前回の計画書の評価」に 前回の期間の回数・保存済みの計画書の ①〜⑤ の評価の欄に その行の種類の回数(行っていない種類は 0 回)
//   K 個別機能訓練計画書: 前回の評価 / Ⅲ 実施後の対応 に 前回の期間の回数・保存済みの計画書の 訓練項目に この計画書の期間の回数(行の種類ごと)
//   U 運動器機能向上計画書(trial859): 保存済みの計画書の 月ごとの「月末の評価」のそばに、その月の回数(実施内容に書いた種類・書いていなければ ぜんぶ)
//   M モニタリングの AI に渡す文: 予定が残っている方 = 数字でなく「毎回」「ときどき」の言葉 ／ 予定が終わっている方 = 回数(通所実績と同じ数え方)。AI は /api/ai-draft を差し替え(本物は呼ばない)
//   実行: node chk/chk_1230kindcount.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const K = 'daycareAppData_v3'; const sent = [];
const newPage = async (time, vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(vp && vp.width < 600 ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.clock.install({ time: new Date(time) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.route('**/api/ai-draft', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
    sent.push(JSON.parse(route.request().postData() || '{}'));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ s1: { sel: '実施できた', text: '検査の文1。' }, goal: { sel: '', text: '検査の文2。' }, s2: { sel: '', text: '検査の文3。' }, s3: { sel: '変化なし', text: '検査の文4。' }, s4: { sel: '', text: '検査の文5。' }, check: [] }) }] }) }); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const tx = async (loc) => ((await loc.first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
const chips = (loc) => loc.locator('[data-k]').evaluateAll(els => els.map(e => `${e.getAttribute('data-k')}:${e.getAttribute('data-n')}`).join(','));
// 見本の方 1 名(要介護)に、運動項目と 6 回の通所(うち 1 回は 運動の記録なし)を入れる。下肢 5・持久力 3・バランス 2・上肢 0(お店の運動にはある)・温浴 2(数えない)
const seed = (page, opt) => page.evaluate(([K, opt]) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true };
  const A = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate && /要介護/.test(String(x.careLevel || '')))[0]; if (!A) return null;
  A.scheduleAmPm = ['', '', 'AM', '', '', 'AM', '']; A.scheduleHistory = []; A.scheduleChangeHistory = []; A.pauseHistory = []; A.startDate = '2025-01-01'; delete A.endDate;
  d.systemSettings.exerciseItems = [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', defaultUnit: 'kg' }, { id: 'u7', name: '⑦ﾁｪｽﾄP', type: 'text', defaultUnit: 'kg' }, { id: 'on', name: '温浴', type: 'text', defaultUnit: '分' }, { id: 'ind_s1', name: '個別運動①', type: 'individual' }];
  d.systemSettings.exerciseItemsHistory = []; d.systemSettings.individualExerciseItems = [{ id: 'ie_kata', name: '検査の片足立ち', defaultUnit: '回' }]; d.systemSettings.exerciseKinds = { ie_kata: 'balance' };
  d.holidays = (d.holidays || []).filter(h => !/^2026-1[012]/.test(String((h && (h.date || h)) || '')));
  d.monitoringRecords = (d.monitoringRecords || []).filter(x => x.period !== '2026年12月');
  d.ticketRecords = (d.ticketRecords || []).filter(t => t.patientId !== A.id); d.fitnessRecords = (d.fitnessRecords || []).filter(t => t.patientId !== A.id);
  d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12'].forEach(k => { if (d.monthlyShifts[k]) delete d.monthlyShifts[k][A.id]; });
  let n = 0; const mk = (m, day, ex) => ({ id: 'chk_kc_' + (n++), patientId: A.id, date: `${m}月${day}日`, year: 2026, status: '出席', bpUpSt: '118', bpDnSt: '72', plSt: '76', temp: '36.4', kibunArrival: 'good', ...(ex ? { exercises: ex } : {}) });
  const ball = { itemId: 'ie_kata', value: '○' };
  if (opt.mon) d.ticketRecords.push(mk(12, 1, { u1: '5分', u2: '20kg', on: '10分', ind_s1: ball }), mk(12, 4, { u1: '5分', u2: '20kg' }), mk(12, 8, { u1: '5分', u2: '○' }), mk(12, 11, { u1: '5分', u2: '20kg' }), mk(12, 15, { u1: '×', u2: '20kg' }));
  else d.ticketRecords.push(mk(10, 6, { u1: '5分', u2: '20kg', on: '10分', ind_s1: ball }), mk(10, 20, { u1: '5分', u2: '20kg' }), mk(11, 3, { u1: '×', u2: '20kg', u7: 'ー' }), mk(11, 17, { u2: '○', on: '10分', ind_s1: { itemId: 'ie_kata', value: '10回' } }), mk(12, 1, { u1: '5分', u2: '20kg' }), mk(12, 15, null));
  const SV = (c, ev) => ({ from: '', to: '', content: c, jisshi: ev ? '実施' : '', tassei: '', effect: '' });
  d.tsushoKeikakuRecords = (d.tsushoKeikakuRecords || []).filter(r => r.patientId !== A.id); d.kinouKeikakuRecords = (d.kinouKeikakuRecords || []).filter(r => r.patientId !== A.id);
  if (opt.tk) d.tsushoKeikakuRecords.push({ id: 'tk_chk_prev', patientId: A.id, planType: 'kaigo', createdDate: '令和8年10月1日', createdAt: 5, _savedAt: '2026-10-01T00:00:00.000Z', author: '見本 管理者', authorJob: '管理者',
    longGoal: '検査の長期目標', longSetDate: '令和8年10月1日', longDueDate: '令和9年3月31日', longAchieve: '', shortGoal: '検査の短期目標', shortSetDate: '令和8年10月1日', shortDueDate: '令和8年12月31日', shortAchieve: '',
    keii: '検査の経緯', honninKibou: '検査の希望', kazokuKibou: '検査の家族の希望', kenkoJotai: '検査の健康状態', iryoRisk: '検査の留意事項', shakaiSanka: '検査の社会参加', kyotakuKankyo: '検査の居宅',
    services: [SV('検査の体調の確認', true), SV('マシンを使った下肢の筋力運動で、立ち上がりと歩行の安定を図る', true), SV('上肢の筋力運動と、体幹とバランスの運動を行う', false), SV('', false), SV('', false)], flow: [{ time: '9:00', content: '検査' }] });
  if (opt.kk) d.kinouKeikakuRecords.push({ id: 'kk_chk_prev', patientId: A.id, createdDate: '令和8年10月1日', createdAt: 5, _savedAt: '2026-10-01T00:00:00.000Z', author: '見本 管理者', authorJob: '機能訓練指導員', byomei: '検査の病名',
    shortKinou: '検査の短期（機能）', shortKatsudo: '検査の短期（活動）', shortSanka: '', longKinou: '検査の長期（機能）', longKatsudo: '', longSanka: '', shortAchieve: '', longAchieve: '',
    programs: [{ content: '下肢の筋力向上訓練とバランス訓練を行う', _kinds: ['leg', 'balance'], ryui: '', freq: '週2回', time: '10分', staff: '' }, { content: '検査の集団体操', ryui: '', freq: '', time: '', staff: '' }] });
  d.undoukiRecords = (d.undoukiRecords || []).filter(r => r.patientId !== A.id);
  if (opt.uk) { A.careLevel = '要支援1'; d.systemSettings.undoukiSeparate = true; const MO = (m, c) => ({ month: m, shortGoal: '検査の短期目標', content: c, times: ['10', '', ''], form: '個別', achieve: '', evalText: '' });
    d.undoukiRecords.push({ id: 'uk_chk_prev', patientId: A.id, createdAt: 5, _savedAt: '2026-10-01T00:00:00.000Z', createdDate: '令和8年10月1日', periodFrom: '2026-10-01', periodTo: '2026-12-31', author: '見本 管理者', longGoal: '検査の長期目標',
      months: [MO('10月', '下肢の筋力向上訓練とバランス訓練を行う'), MO('11月', '検査の体操'), MO('12月', '上肢の筋力向上訓練を行う')], menu: ['見本バイク', '見本レッグプレス'] }); }
  localStorage.setItem(K, JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { id: A.id, name: A.name }; }, [K, opt || {}]);
const T0 = '2026-12-24T10:00:00+09:00';

// ───── T 通所介護計画書
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { tk: true }); R(!!A, 'T 準備: 要介護の方');
  await go(page, 'tsusho_keikaku', A.id);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  const pc = page.getByTestId('tk-prev-count');
  R((await pc.count()) === 1 && (await pc.getAttribute('data-visits')) === '6' && (await pc.getAttribute('data-withex')) === '5', 'T 見直しの「前回の計画書の評価」に 前回の期間の回数(通所 6 回・運動の記録がある回 5 回)', [await pc.count(), await pc.getAttribute('data-visits').catch(() => ''), await pc.getAttribute('data-withex').catch(() => '')]);
  R((await pc.getAttribute('data-from')) === '2026-10-01' && (await pc.getAttribute('data-to')) === '2026-12-23', 'T 期間は 前回の作成日から 今回の作成日の前の日まで', [await pc.getAttribute('data-from'), await pc.getAttribute('data-to')]);
  R((await chips(pc)) === 'leg:5,endurance:3,balance:2', 'T 種類ごとの回数は 多い順(下肢筋力 5・持久力 3・バランス 2)・温浴と 行っていない種類は出ない', await chips(pc));
  R(/令和8年10月1日〜12月23日/.test(await tx(pc)) && /通所6回（運動の記録がある回は5回）のうち/.test(await tx(pc)) && /下肢筋力5回/.test(await tx(pc)), 'T 行の文: 期間・通所の回数・下肢筋力 5 回', (await tx(pc)).slice(0, 90));
  R((await page.getByTestId('tk-eval-count-all').count()) === 0 && (await page.getByTestId('tk-eval-count').count()) === 0, 'T まだ保存していない 新しい計画書には この計画書の期間の回数は出ない');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); R(over <= 1, 'T 画面が横にはみ出さない', over);
  // 保存済みの前回の計画書を開く → ①〜⑤ の評価の欄に その行の種類の回数
  //   (見本の画面は クラウドが無く、端末の控えは 直近 35 日ぶんだけ残す作り → 開き直すと 古い月の記録が無くなる。新しい画面で 記録を入れてから開く。お店では 記録は クラウドから全部読む)
  await ctx.close(); }
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { tk: true }); await go(page, 'tsusho_keikaku', A.id);
  await page.locator('[data-testid="tk-row"]').first().locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(1300);
  const all = page.getByTestId('tk-eval-count-all');
  R((await all.count()) === 1 && (await all.getAttribute('data-visits')) === '6' && (await all.getAttribute('data-to')) === '2026-12-24' && (await chips(all)) === 'leg:5,endurance:3,balance:2', 'T 保存済みの計画書: 評価の欄を出すと この計画書の期間の回数(今日まで)', [await all.count(), await all.getAttribute('data-to').catch(() => ''), await chips(all).catch(() => '')]);
  const rows = page.getByTestId('tk-eval-fields');
  R((await rows.count()) === 5 && (await rows.nth(0).getByTestId('tk-eval-count').count()) === 0, 'T ① 体調の確認 の行には 出ない(訓練の種類の言葉が無い)', await rows.count());
  R((await chips(rows.nth(1).getByTestId('tk-eval-count'))) === 'leg:5', 'T ② 下肢の筋力運動 の行: 下肢筋力 5 回(「歩行の安定」は 歩行に数えない)', await chips(rows.nth(1).getByTestId('tk-eval-count')).catch(() => ''));
  R((await chips(rows.nth(2).getByTestId('tk-eval-count'))) === 'arm:0,trunk:0,balance:2' || (await chips(rows.nth(2).getByTestId('tk-eval-count'))) === 'arm:0,balance:2', 'T ③ 上肢・体幹とバランス の行: 行っていない上肢筋力は 0 回・バランス 2 回', await chips(rows.nth(2).getByTestId('tk-eval-count')).catch(() => ''));
  const zero = rows.nth(2).locator('[data-k="arm"]'); R(/orange/.test((await zero.getAttribute('class')) || '') && /emerald/.test((await rows.nth(1).locator('[data-k="leg"]').getAttribute('class')) || ''), 'T 0 回は オレンジ・行った種類は 緑');
  await page.getByTestId('tk-eval-toggle').click(); await page.waitForTimeout(300);
  R((await page.getByTestId('tk-eval-count-all').count()) === 0 && (await page.getByTestId('tk-eval-count').count()) === 0, 'T 評価の欄を隠すと 回数も隠れる');
  await ctx.close(); }
// 前回の計画書が無い・運動の記録が無い方
{ const { ctx, page } = await newPage(T0); const A = await seed(page, {}); await go(page, 'tsusho_keikaku', A.id);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  R((await page.getByTestId('tk-prev-count').count()) === 0 && (await page.getByTestId('tk-eval-count-all').count()) === 0, 'T 前回の計画書が無ければ 何も出ない');
  await ctx.close(); }
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { tk: true });
  await page.evaluate(([K, id]) => { const d = JSON.parse(localStorage.getItem(K)); d.ticketRecords.forEach(t => { if (t.patientId === id) delete t.exercises; }); localStorage.setItem(K, JSON.stringify(d)); }, [K, A.id]);
  await go(page, 'tsusho_keikaku', A.id); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  R((await page.getByTestId('tk-review-guide').count()) === 1 && (await page.getByTestId('tk-prev-count').count()) === 0, 'T 運動の記録が 1 回も無い期間は 出さない(「0 回」と並べない)');
  await ctx.close(); }
// スマホ
{ const { ctx, page } = await newPage(T0, { width: 390, height: 844 }); const A = await seed(page, { tk: true }); await go(page, 'tsusho_keikaku', A.id);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  R((await page.getByTestId('tk-prev-count').count()) === 1 && over <= 1, 'T スマホ(390px)でも出る・横にはみ出さない', over);
  await ctx.close(); }

// ───── K 個別機能訓練計画書
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { kk: true }); await go(page, 'kinou_keikaku', A.id);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  const pc = page.getByTestId('kk-prev-count'), ac = page.getByTestId('kk-after-count');
  R((await pc.count()) === 1 && (await pc.getAttribute('data-visits')) === '6' && (await chips(pc)) === 'leg:5,endurance:3,balance:2', 'K 見直しの「前回計画書の評価」に 前回の期間の回数', [await pc.count(), await chips(pc).catch(() => '')]);
  R((await ac.count()) === 1 && (await chips(ac)) === 'leg:5,endurance:3,balance:2' && (await ac.getAttribute('data-to')) === '2026-12-23', 'K「Ⅲ 個別機能訓練実施後の対応」にも 同じ回数', [await ac.count(), await ac.getAttribute('data-to').catch(() => '')]);
  R((await page.getByTestId('kk-own-count').count()) === 0 && (await page.getByTestId('kk-prog-kind-count').count()) === 0, 'K まだ保存していない 新しい計画書の訓練項目には 出ない');
  await ctx.close(); }
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { kk: true }); await go(page, 'kinou_keikaku', A.id);
  await page.locator('[data-testid="kk-row"]').first().locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(1300);
  const own = page.getByTestId('kk-own-count');
  R((await own.count()) === 1 && (await own.getAttribute('data-visits')) === '6' && (await own.getAttribute('data-to')) === '2026-12-24', 'K 保存済みの計画書: 訓練項目の上に この計画書の期間の回数', [await own.count(), await own.getAttribute('data-to').catch(() => '')]);
  const rk = page.getByTestId('kk-prog-kind-count');
  R((await rk.count()) === 1 && (await chips(rk)) === 'leg:5,balance:2' && /この計画書の期間に行った回数/.test(await tx(rk)), 'K 訓練の種類を選んである行に その種類の回数(下肢筋力 5・バランス 2)・種類の無い行には出ない', [await rk.count(), await chips(rk).catch(() => '')]);
  R((await page.getByTestId('kk-prev-count').count()) === 0, 'K 前回の計画書が無いので 前回の回数は出ない');
  await ctx.close(); }

// ───── U 運動器機能向上計画書(月ごとの 月末の評価)
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { uk: true }); await go(page, 'undouki_keikaku', A.id);
  await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(1300);
  R((await page.getByTestId('uk-content').count()) === 3 && (await page.getByTestId('uk-month-count').count()) === 0, 'U 見直して作った 新しい計画書には 出ない', [await page.getByTestId('uk-content').count(), await page.getByTestId('uk-month-count').count()]);
  await ctx.close(); }
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { uk: true }); await go(page, 'undouki_keikaku', A.id);
  await page.locator('[data-testid="uk-row"]').first().locator('button', { hasText: /^編集$/ }).click(); await page.waitForTimeout(1300);
  const mc = page.getByTestId('uk-month-count');
  R((await mc.count()) === 3, 'U 保存済みの計画書: 3 か月とも「月末の評価」の上に 回数', await mc.count());
  R((await mc.nth(0).getAttribute('data-from')) === '2026-10-01' && (await mc.nth(0).getAttribute('data-to')) === '2026-10-31' && (await mc.nth(0).getAttribute('data-visits')) === '2' && (await chips(mc.nth(0))) === 'leg:2,balance:1', 'U 1 か月目(10 月): 実施内容に書いた種類だけ(下肢筋力 2・バランス 1)', [await mc.nth(0).getAttribute('data-to').catch(() => ''), await chips(mc.nth(0)).catch(() => '')]);
  R((await mc.nth(1).getAttribute('data-from')) === '2026-11-01' && (await chips(mc.nth(1))) === 'leg:2,balance:1' && (await mc.nth(1).getByTestId('uk-month-count-range').count()) === 1, 'U 2 か月目(11 月): 実施内容に 種類の言葉が無ければ ぜんぶ(多い順・期間つき)', await chips(mc.nth(1)).catch(() => ''));
  R((await mc.nth(2).getAttribute('data-to')) === '2026-12-24' && (await chips(mc.nth(2))) === 'arm:0' && /運動の記録がある回は1回/.test(await tx(mc.nth(2))), 'U 3 か月目(12 月・今日まで): 書いてあるのに 記録に無い種類は 0 回', [await mc.nth(2).getAttribute('data-to').catch(() => ''), await chips(mc.nth(2)).catch(() => ''), (await tx(mc.nth(2))).slice(0, 60)]);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); R(over <= 1, 'U 画面が横にはみ出さない', over);
  await page.getByTestId('uk-month-count').first().evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); if (process.argv.includes('--shot')) await page.screenshot({ path: process.argv[process.argv.indexOf('--shot') + 1] });
  await ctx.close(); }

// ───── M モニタリングの AI に渡す文
const openMon = async (page) => { await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiMonJump', JSON.stringify({ ym: '2026-12', filter: 'none' })); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'monitoring', pid: null, t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const ai = async (page, nm) => { const row = page.locator('.tsu-mon-table tbody tr', { hasText: nm }).first(); if (await row.count() !== 1) return false; await row.locator('input[type="checkbox"]').first().check(); await page.waitForTimeout(200);
  await page.locator('button[title^="選んだ方（無ければ全員）をAIで下書き"]').first().click(); await page.waitForTimeout(400);
  await page.locator('button', { hasText: /^OK$/ }).last().click(); await page.waitForTimeout(3000);
  await page.locator('button', { hasText: /^OK$/ }).last().click({ timeout: 800 }).catch(() => {}); return true; };
const promptOf = (x) => String((((x || {}).messages || [])[0] || {}).content || '');
const lineOf = (t) => t.split('\n').find(l => /^訓練の種類ごとの/.test(l)) || '';
{ const { ctx, page } = await newPage(T0); const A = await seed(page, { mon: true }); const n0 = sent.length; // 12/24 = 予定(火・金)が まだ残っている
  await openMon(page); const went = await ai(page, A.name); const t = promptOf(sent[sent.length - 1]); const ln = lineOf(t);
  R(went && sent.length > n0, 'M AI の下書きを呼べた(渡す文を受け取った)', sent.length - n0);
  R(/^訓練の種類ごとの頻度（[^）]*）: 下肢の筋力: 毎回／持久力: ほとんどの回／バランス: ときどき$/.test(ln), 'M 予定が残っている方: 数字でなく言葉(下肢の筋力: 毎回／持久力: ほとんどの回／バランス: ときどき)', ln.slice(-70));
  R(!!ln && !/\d/.test(ln) && !/温め/.test(ln), 'M その行に 数字が無い・温浴は入らない');
  R(/記録の「訓練の種類ごとの頻度」は/.test(t) && /回数の数字は書かない。/.test(t) && !/記録の「訓練の種類ごとの回数」は/.test(t), 'M 指示に「〜を中心に」の決まり(数字を書かせない方)');
  R(t.indexOf('運動の種類（') < t.indexOf(ln) && t.indexOf(ln) < t.indexOf('運動メニューの変化:'), 'M 行の場所は「運動の種類」と「運動メニューの変化」のあいだ');
  await ctx.close(); }
{ const { ctx, page } = await newPage('2026-12-31T10:00:00+09:00'); const A = await seed(page, { mon: true }); const n0 = sent.length; // 12/31(木)= その方の予定は 終わっている
  await openMon(page); await ai(page, A.name); const t = promptOf(sent[sent.length - 1]); const ln = lineOf(t);
  R(sent.length > n0 && /^訓練の種類ごとの回数（[^）]*）: 通所 5 回のうち: 下肢の筋力 5回（毎回）／持久力 4回／バランス 1回$/.test(ln), 'M 予定が終わっている方: 回数(通所 5 回のうち: 下肢の筋力 5回（毎回）／持久力 4回／バランス 1回)', ln.slice(-70));
  R(/通所実績: [^\n]*5/.test(t), 'M 通所の回数は 通所実績の行と同じ(5 回)', (t.split('\n').find(l => /^通所実績/.test(l)) || '').slice(0, 60));
  R(/記録の「訓練の種類ごとの回数」は/.test(t) && /種類ごとの数字を並べない/.test(t), 'M 指示に「〜を中心に」の決まり(数字は並べない)');
  await ctx.close(); }
{ const { ctx, page } = await newPage('2026-12-31T10:00:00+09:00'); const A = await seed(page, { mon: true }); const n0 = sent.length;
  await page.evaluate(([K, id]) => { const d = JSON.parse(localStorage.getItem(K)); d.ticketRecords.forEach(t => { if (t.patientId === id) delete t.exercises; }); localStorage.setItem(K, JSON.stringify(d)); }, [K, A.id]);
  await openMon(page); await ai(page, A.name); const t = promptOf(sent[sent.length - 1]);
  R(sent.length > n0 && !lineOf(t) && !/記録の「訓練の種類ごとの/.test(t), 'M 運動の記録が無い月は 行も 決まりも 渡さない');
  await ctx.close(); }
await b.close();
console.log(ng === 0 ? `ALL PASS ${ok}` : `FAIL ${ng} / ${ok + ng}`); process.exit(ng ? 1 : 0);
