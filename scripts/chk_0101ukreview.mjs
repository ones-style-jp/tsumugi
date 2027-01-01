// 2027-01-01 trial867 計画書の続き
//   U 運動器機能向上計画書の「見直しで直すところ」: 前回の計画書があるときだけ出る・前回の 月ごとの評価(達成度・評価の文)を ここで入れると、保存で 前回の計画書へ入る・
//     今回の 長期目標 / 月ごとの短期目標 / 実施内容が 前回と同じかの札(前回が「達成」なのに 同じ文なら知らせる)・前回の期間の 種類ごとの回数・はじめての計画書には出ない
//   P 分析(個人)の 運動トレンド: 選んでいる期間の 訓練の種類ごとの実施回数(職員の画面だけ)
//   実行: node chk/chk_0101ukreview.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv.find(a => /^\d{4}$/.test(a)) || '4175';
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'OK   ' : 'NG   ') + m + (d !== undefined ? ' ' + JSON.stringify(d).slice(0, 400) : '')); c ? ok++ : ng++; };
const b = await chromium.launch(); const K = 'daycareAppData_v3';
const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); await ctx.clock.install({ time: new Date('2027-01-20T10:00:00+09:00') });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const go = async (view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid, t: Date.now() })), [view, pid]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const tx = async (loc) => ((await loc.first().innerText().catch(() => '')) || '').replace(/[\s　]+/g, '');
const ids = await page.evaluate((K) => { const d = JSON.parse(localStorage.getItem(K)); d.systemSettings = d.systemSettings || {};
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_adm', name: '見本 管理者', roleLabel: '管理者', isAdmin: true }));
  d.systemSettings.addons = { ...(d.systemSettings.addons || {}), tsusho_keikaku: true, kinou_keikaku: true }; d.systemSettings.undoukiSeparate = true;
  d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = [];
  const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate); const A = ps[0], B = ps[1], C = ps[2];
  A.careLevel = '要支援1'; B.careLevel = '要支援2'; C.careLevel = '要支援1';
  A.scheduleAmPm = ['', 'AM', '', '', 'AM', '', '']; A.scheduleHistory = []; A.scheduleChangeHistory = []; A.pauseHistory = []; A.startDate = '2025-01-01';
  d.systemSettings.exerciseItems = [{ id: 'u1', name: '①ﾊﾞｲｸ', type: 'text', defaultUnit: '分' }, { id: 'u2', name: '②ﾚｯｸﾞP', type: 'text', defaultUnit: 'kg' }, { id: 'u7', name: '⑦ﾁｪｽﾄP', type: 'text', defaultUnit: 'kg' }];
  d.systemSettings.exerciseItemsHistory = []; d.monthlyShifts = d.monthlyShifts || {}; ['2026-10', '2026-11', '2026-12', '2027-01'].forEach(k => { if (d.monthlyShifts[k]) delete d.monthlyShifts[k][A.id]; });
  d.ticketRecords = (d.ticketRecords || []).filter(t => t.patientId !== A.id);
  let n = 0; const mk = (y, m, day, ex) => ({ id: 'chk_ur_' + (n++), patientId: A.id, date: `${m}月${day}日`, year: y, status: '出席', bpUpSt: '118', bpDnSt: '72', plSt: '76', temp: '36.4', ...(ex ? { exercises: ex } : {}) });
  // 前回の期間(10/1〜12/31): 月 / 木。下肢 4・持久力 3
  d.ticketRecords.push(mk(2026, 10, 5, { u1: '5分', u2: '20kg' }), mk(2026, 10, 8, { u1: '5分', u2: '20kg' }), mk(2026, 11, 2, { u2: '20kg' }), mk(2026, 12, 3, { u1: '5分', u2: '○' }));
  // 今月(1 月): 下肢 3・持久力 1・上肢 2(4 回のうち 1 回は 運動の記録なし)
  d.ticketRecords.push(mk(2027, 1, 4, { u2: '20kg', u7: '10kg' }), mk(2027, 1, 7, { u1: '5分', u2: '20kg' }), mk(2027, 1, 11, { u2: '○', u7: '10kg' }), mk(2027, 1, 14, null));
  d.undoukiRecords = [{ id: 'uk_prev_0101', patientId: A.id, createdAt: 5, createdDate: '令和8年10月1日', _savedAt: '2026-10-01T00:00:00.000Z', title: '運動器機能向上計画書', periodFrom: '2026-10-01', periodTo: '2026-12-31', longGoal: '検査の長期目標',
    months: [{ month: '10月', shortGoal: '検査の短期1', content: '下肢の筋力向上訓練', times: ['10', '', ''], form: '個別', achieve: '達成', evalText: '検査の評価1' }, { month: '11月', shortGoal: '検査の短期2', content: '下肢の筋力向上訓練', times: ['10', '', ''], form: '個別', achieve: '', evalText: '' }, { month: '12月', shortGoal: '検査の短期3', content: '持久力をつける訓練', times: ['10', '', ''], form: '集団', achieve: '', evalText: '' }], menu: ['見本バイク'] }];
  // C: いちばん新しい計画書(11/1〜1/31)。11 月 = 評価なし(月が終わっている)・12 月 = 達成・1 月 = 評価なし(まだ終わっていない)
  d.undoukiRecords.push({ id: 'uk_c_0101', patientId: C.id, createdAt: 7, createdDate: '令和8年11月1日', _savedAt: '2026-11-01T00:00:00.000Z', title: '運動器機能向上計画書', periodFrom: '2026-11-01', periodTo: '2027-01-31', longGoal: '検査の長期C',
    months: [{ month: '11月', shortGoal: '検査C1', content: '下肢の筋力向上訓練', times: ['10', '', ''], form: '個別', achieve: '', evalText: '' }, { month: '12月', shortGoal: '検査C2', content: '歩行訓練', times: ['10', '', ''], form: '個別', achieve: '達成', evalText: '' }, { month: '1月', shortGoal: '検査C3', content: '歩行訓練', times: ['10', '', ''], form: '個別', achieve: '', evalText: '' }], menu: ['見本バイク'] });
  localStorage.setItem(K, JSON.stringify(d)); return { A: A.id, B: B.id, C: C.id, nameA: A.name, nameC: C.name }; }, K);

// ===== U: 見直しで直すところ =====
await go('undouki_keikaku', ids.A);
await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
const G = page.getByTestId('uk-review-guide');
R(await G.isVisible(), 'U 前回の計画書があると「見直しで直すところ」が出る');
R((await page.locator('[data-testid^="uk-prev-m"]').count()) === 3 && /令和8年10月1日/.test(await tx(page.getByTestId('uk-prev-eval'))), 'U 前回の計画書の 3 か月ぶん(作成日つき)', (await tx(page.getByTestId('uk-prev-eval'))).slice(0, 80));
R(/検査の短期1/.test(await tx(page.getByTestId('uk-prev-goal-0'))) && /検査の短期3/.test(await tx(page.getByTestId('uk-prev-goal-2'))), 'U 前回の短期目標が 月ごとに出る');
R((await page.getByTestId('uk-prev-none-0').count()) === 0 && await page.getByTestId('uk-prev-none-1').isVisible() && await page.getByTestId('uk-prev-none-2').isVisible(), 'U 評価が入っていない月に「未評価」');
R((await page.locator('[data-testid="uk-prev-ach-0"][data-v="達成"]').getAttribute('aria-pressed')) === 'true', 'U 入っている達成度は 押された形');
{ const c = page.getByTestId('uk-prev-count'); const t = await tx(c); R((await c.count()) === 1 && /通所4回/.test(t) && /下肢[^0-9]*4回/.test(t) && /持久力[^0-9]*3回/.test(t), 'U 前回の期間の 種類ごとの回数(通所 4 回・下肢 4・持久力 3)', t.slice(0, 120)); }
R((await page.getByTestId('uk-review-longGoal').getAttribute('data-same')) === '1' && /前回と同じ/.test(await tx(page.getByTestId('uk-review-longGoal'))) && (await page.getByTestId('uk-review-warn-longGoal').count()) === 0, 'U 長期目標: 前回と同じ(最後の月が 未評価のうちは 知らせない)');
R((await page.getByTestId('uk-review-short-0').getAttribute('data-same')) === '1' && await page.getByTestId('uk-review-warn-short-0').isVisible(), 'U 短期目標 1 か月目: 前回が「達成」で 同じ文 → 知らせる');
R((await page.getByTestId('uk-review-short-1').getAttribute('data-same')) === '1' && (await page.getByTestId('uk-review-warn-short-1').count()) === 0, 'U 短期目標 2 か月目: 同じ文だが 前回は未評価 → 知らせない');
R(/3か月のうち3か月が前回と同じ/.test(await tx(page.getByTestId('uk-review-content'))), 'U 実施内容: 3 か月のうち 3 か月が 前回と同じ', await tx(page.getByTestId('uk-review-content')));
{ const bx = await G.boundingBox(); const gl = await page.getByTestId('uk-goal').boundingBox(); R(bx && gl && bx.y < gl.y, 'U 枠は「目標と 3ヵ月の計画」の上'); }
// 前回の評価を入れる
await page.locator('[data-testid="uk-prev-ach-1"][data-v="一部"]').click(); await page.locator('[data-testid="uk-prev-ach-2"][data-v="達成"]').click(); await page.waitForTimeout(200);
await page.getByTestId('uk-prev-eval-2').locator('textarea').fill('検査の評価3'); await page.waitForTimeout(200);
R((await page.getByTestId('uk-prev-none-1').count()) === 0 && (await page.getByTestId('uk-prev-none-2').count()) === 0, 'U 達成度を押すと「未評価」が消える');
R(await page.getByTestId('uk-review-warn-longGoal').isVisible() && await page.getByTestId('uk-review-warn-short-2').isVisible(), 'U 最後の月を「達成」にすると 長期目標と 3 か月目に 知らせが出る');
// 今回の目標を直す
const goal = page.getByTestId('uk-goal'); const tas = goal.locator('textarea');
await tas.nth(0).fill('検査の新しい長期目標'); await tas.nth(1).fill('検査の新しい短期1'); await page.waitForTimeout(250);
R((await page.getByTestId('uk-review-longGoal').getAttribute('data-same')) === '0' && /変えました/.test(await tx(page.getByTestId('uk-review-longGoal'))) && (await page.getByTestId('uk-review-warn-longGoal').count()) === 0, 'U 長期目標を直すと「変えました」・知らせが消える');
R((await page.getByTestId('uk-review-short-0').getAttribute('data-same')) === '0' && (await page.getByTestId('uk-review-warn-short-0').count()) === 0, 'U 短期目標 1 か月目を直すと 知らせが消える');
await page.getByTestId('uk-content').first().locator('textarea').fill('歩行訓練'); await page.waitForTimeout(200);
R(/3か月のうち2か月が前回と同じ/.test(await tx(page.getByTestId('uk-review-content'))), 'U 実施内容を 1 つ直すと 2 か月が 前回と同じ', await tx(page.getByTestId('uk-review-content')));
await page.getByTestId('uk-review-go-goal').click(); await page.waitForTimeout(600);
if (process.env.TSU_SHOT) { await page.evaluate(() => document.querySelector('[data-testid="uk-review-guide"]').scrollIntoView({ block: 'start' })); await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.TSU_SHOT}/ukreview.png` }); }
await page.getByTestId('uk-save').click(); await page.waitForTimeout(1500);
const sv = await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const rs = (d.undoukiRecords || []).filter(r => r.patientId === pid); const pv = rs.find(r => r.id === 'uk_prev_0101'); const nw = rs.find(r => r.id !== 'uk_prev_0101');
  return { n: rs.length, pv: pv && pv.months.map(m => [m.achieve || '', m.evalText || '', m.shortGoal]), pvLong: pv && pv.longGoal, pvSaved: pv && pv._savedAt, nw: nw && { long: nw.longGoal, m: nw.months.map(m => [m.shortGoal, m.content, m.achieve || '', m.evalText || '']), from: nw.periodFrom } }; }, [K, ids.A]);
R(sv.n === 2 && sv.pv && sv.pv[0][0] === '達成' && sv.pv[0][1] === '検査の評価1' && sv.pv[1][0] === '一部' && sv.pv[2][0] === '達成' && sv.pv[2][1] === '検査の評価3', 'U 保存すると 前回の計画書に 評価が入る(入っていた分は そのまま)', sv.pv);
R(sv.pvLong === '検査の長期目標' && sv.pv[0][2] === '検査の短期1' && sv.pvSaved !== '2026-10-01T00:00:00.000Z', 'U 前回の計画書の 目標は変わらない・保存の時刻は新しくなる');
R(sv.nw && sv.nw.long === '検査の新しい長期目標' && sv.nw.m[0][0] === '検査の新しい短期1' && sv.nw.m[0][1] === '歩行訓練' && sv.nw.m.every(m => !m[2] && !m[3]) && sv.nw.from === '2027-01-20', 'U 今回の計画書は 新しい目標で保存・評価は空・期間は今日から', sv.nw);
// 開き直す: 前回の評価は 入った形で出る
await go('undouki_keikaku', ids.A); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
R(await page.getByTestId('uk-review-guide').isVisible() && (await page.locator('[data-testid^="uk-prev-none-"]').count()) === 0 && (await page.locator('[data-testid="uk-prev-ach-1"][data-v="一部"]').getAttribute('aria-pressed')) === 'true', 'U 開き直すと 前回の評価が 入った形で出る(未評価なし)');
// はじめての方には出ない
await go('undouki_keikaku', ids.B); await page.getByTestId('kk-flow-start').click(); await page.waitForTimeout(900);
R(await page.getByTestId('uk-goal').isVisible() && (await page.getByTestId('uk-review-guide').count()) === 0, 'U はじめての計画書には 枠が出ない');

// ===== E: 月末の評価が まだの月(一覧の「未評価」・作成予定の札) =====
await go('undouki_keikaku', ids.C);
{ const bt = page.getByTestId('uk-row-eval'); const t = await tx(bt);
  R((await bt.count()) === 1 && /未評価/.test(t) && /1か月目/.test(t) && !/2か月目/.test(t) && !/3か月目/.test(t), 'E 一覧の行に「未評価（1か月目）」(終わった月で 評価が空の月だけ)', t);
  await bt.click(); await page.waitForTimeout(1000);
  const bx = await page.getByTestId('uk-month-eval-0').boundingBox(); R(!!bx && bx.y > 60 && bx.y < 900, 'E 押すと 編集が開いて 1 か月目の「月末の評価」が 見える所に', bx && Math.round(bx.y));
  R((await page.getByTestId('uk-review-guide').count()) === 0, 'E この方は 前回の計画書が無いので 見直しの枠は出ない');
  await page.getByTestId('uk-month-eval-0').locator('select').first().selectOption('一部'); await page.waitForTimeout(200);
  await page.getByTestId('uk-save').click(); await page.waitForTimeout(1500);
  R((await page.getByTestId('uk-row').count()) >= 1 && (await page.getByTestId('uk-row-eval').count()) === 0, 'E 評価を入れて保存すると「未評価」が消える'); }
// 作成予定: A の前回ではなく いちばん新しい計画書を見る。C を もう一度 未評価にして 札を確かめる
await page.evaluate(([K, pid]) => { const d = JSON.parse(localStorage.getItem(K)); const r = d.undoukiRecords.find(x => x.id === 'uk_c_0101'); r.months[0].achieve = ''; r._savedAt = new Date().toISOString(); localStorage.setItem(K, JSON.stringify(d)); }, [K, ids.C]);
await go('kinou_yotei', null); await page.waitForTimeout(600);
{ const st = page.getByTestId('kk-stage-eval'); R((await st.count()) === 1, 'E 作成予定に「未評価」の札が出る', await tx(st));
  if (await st.count()) { await st.first().click(); await page.waitForTimeout(500); }
  const body = await tx(page.locator('#tsuContentScroller')); const chip = page.getByTestId('kk-yotei-eval');
  R((await chip.count()) >= 1 && body.includes(String(ids.nameC).replace(/[\s　]+/g, '')), 'E 「未評価」を押すと その方が並ぶ', (await chip.first().getAttribute('title').catch(() => '')) || '');
  R(/月末の評価/.test((await chip.first().getAttribute('title').catch(() => '')) || ''), 'E 札の説明は「月末の評価が まだ入っていません」'); }

// ===== P: 分析(個人)の 運動トレンド =====
await go('dash_personal', ids.A); await page.waitForTimeout(800);
{ const c = page.getByTestId('pd-kind-count'); await c.scrollIntoViewIfNeeded().catch(() => {}); const t = await tx(c);
  R((await c.count()) === 1 && /この期間の記録では/.test(t), 'P 運動トレンドに「この期間の記録では」の行が出る', t.slice(0, 140));
  R(/通所4回/.test(t) && /運動の記録がある回は3回/.test(t) && /下肢[^0-9]*3回/.test(t) && /上肢[^0-9]*2回/.test(t) && /持久力[^0-9]*1回/.test(t), 'P 今月(1 か月)の回数: 通所 4 回(記録あり 3 回)・下肢 3・上肢 2・持久力 1', t.slice(0, 160));
  R((await page.getByTestId('pd-kind-count-range').count()) === 0, 'P 期間の文字は出さない(上の期間と同じ)');
  const sec = await page.locator('#sec-exercise').boundingBox(); const bx = await c.boundingBox(); R(sec && bx && bx.y >= sec.y && bx.y < sec.y + 140, 'P 運動トレンドの見出しのすぐ下');
  if (process.env.TSU_SHOT) { await page.evaluate(() => document.getElementById('sec-exercise').scrollIntoView({ block: 'start' })); await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.TSU_SHOT}/pdkind.png` }); } }
await b.close();
console.log(`\nRESULT OK ${ok} / NG ${ng}`); process.exit(ng ? 1 : 0);
