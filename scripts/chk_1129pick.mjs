// 2026-11-29 trial661(試験版だけ): プルダウン(候補が多くて中を送らないと全部見えないもの)を「ます目で全部いちどに見える選ぶ欄」に の検査(見本ビルド)
//   A 利用者マスタ サービス提供内容: 乗車にかかる時間 / 降車にかかる時間 … 候補が全部いちどに見える・後ろを動かしても消えない・選ぶ→保存で入る・一覧に無い値(20分)は消えない
//   B 個人ファイル 保険証の内容: 介護度 … 9 個が全部見える・選んで保存
//   C 送迎表の小窓(名前を押す): 乗車 / 降車にかかる時間 … 選んで「保存」で利用者に入る
//   D お知らせの過去履歴: 年・月 … 年を選ぶまで月は押せない・選ぶと絞り込まれる
//   E スマホ: 下からの紙で全部見える
//   使い方: node chk/chk_1129pick.mjs 4175
import { chromium } from 'playwright';
const PORT = process.argv[2] || '4175'; const BASE = `http://localhost:${PORT}`;
const b = await chromium.launch(); const R = []; const ok = (n, c, d) => { R.push([n, !!c]); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' ' + JSON.stringify(d) : '')); };
const PC = { viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };
const isoL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 送迎表は日曜を出さない → 日曜に回したときは次の月曜で見る
const now = new Date(); if (now.getDay() === 0) now.setDate(now.getDate() + 1); const dow = now.getDay(); const today = isoL(now); const YEAR = today.slice(0, 4);

const boot = async (opt, view) => { const ctx = await b.newContext(opt); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.push(['pageerror', false]); });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  const ids = await page.evaluate(([view, dow, today, YEAR]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
    const all = (d.patients || []).filter(p => p.status === '利用中' && !p.endDate); const ps = all.slice(0, 3); all.slice(3).forEach(p => { p.scheduleAmPm = ['', '', '', '', '', '', '']; });
    d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'car1', name: '1号車', type: '' }]; d.transportPlans = {};
    ps.forEach((p, i) => { p.pauseHistory = []; p.scheduleChangeHistory = []; p.startDate = '2025-01-01'; p.scheduleAmPm = ['', '', '', '', '', '', '']; p.scheduleAmPm[dow] = 'AM'; p.status = '利用中'; p.address = `架空市見本町${i + 1}-2-3`; });
    ps[0].pickupMinutes = ''; ps[0].dropMinutes = ''; ps[1].pickupMinutes = '20'; ps[1].dropMinutes = ''; ps[2].pickupMinutes = '2'; ps[2].dropMinutes = '';
    ['careLevelHistory', 'costBurdenHistory', '_fieldTs'].forEach(k => delete ps[0][k]); ps[0].careLevel = '要介護1';
    d.transportPlans[`${today}_AM`] = { cars: { car1: ps.map((p, i) => ({ pid: p.id, t: `8:${String(30 + i).padStart(2, '0')}`, mark: false })) }, walkers: [], others: [], un: [], memo: '', driver: {}, _savedAt: Date.now() - 86400000 };
    d.familyAnnouncements = [{ id: 'chk_a1', title: '検査のお知らせ 3月', body: '見本', date: `${YEAR}-03-10` }, { id: 'chk_a2', title: '検査のお知らせ 9月', body: '見本', date: `${YEAR}-09-05` }, { id: 'chk_a3', title: '検査のお知らせ 去年', body: '見本', date: `${Number(YEAR) - 1}-09-20` }];
    d.familyPersonalAnnouncements = []; d.familyPhotos = [];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.setItem('tsumugiTpDriveAck', String(Date.now()));
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: view.v, pid: view.p != null ? ps[view.p].id : null, date: today, ampm: 'AM', t: Date.now() }));
    return ps.map(p => p.id); }, [view, dow, today, YEAR]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); return { page, ids, ctx }; };
const pat = (page, id) => page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return d.patients.find(p => p.id === id); }, id);
// 開いた候補の様子: 全部の候補が画面の中に見えているか・一覧の中を送る必要があるか
const popInfo = (page, tid) => page.evaluate((tid) => { const pop = document.querySelector(`[data-testid="${tid}-pop"]`); if (!pop) return null; const lb = pop.querySelector('[role="listbox"]'); const r = pop.getBoundingClientRect(); const lr = lb.getBoundingClientRect();
  const opts = [...pop.querySelectorAll(`[data-testid="${tid}-opt"]`)]; const rs = opts.map(o => o.getBoundingClientRect());
  return { n: opts.length, inView: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight + 0.5 && r.right <= window.innerWidth + 0.5, noScroll: lb.scrollHeight <= lb.clientHeight + 1, allVisible: rs.every(x => x.top >= lr.top - 0.5 && x.bottom <= lr.bottom + 0.5 && x.height >= 44 - 0.5),
    bottom: Math.round(r.bottom), width: Math.round(r.width), vh: window.innerHeight, vw: window.innerWidth, wide: opts.filter((o, i) => rs[i].width > lr.width * 0.8).map(o => o.dataset.value), sel: opts.filter(o => o.getAttribute('aria-selected') === 'true').map(o => o.dataset.value), body: pop.parentElement === document.body }; }, tid);
const openPick = async (page, tid) => { const bt = page.locator(`[data-testid="${tid}"]:visible`).first(); await bt.scrollIntoViewIfNeeded(); await bt.click(); await page.waitForTimeout(300); };
const choose = async (page, tid, v) => { await openPick(page, tid); await page.locator(`[data-testid="${tid}-opt"][data-value="${v}"]`).click(); await page.waitForTimeout(300); };
const val = (page, tid) => page.locator(`[data-testid="${tid}"]:visible`).first().evaluate(e => ({ v: e.dataset.value, t: e.innerText.trim() }));

// ===== A 利用者マスタ =====
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 0 });
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600);
  ok('A1 乗車にかかる時間 / 降車にかかる時間 は選ぶ欄(ブラウザのプルダウンではない)', await page.locator('[data-testid="pm-pick-min"]').count() === 1 && await page.locator('[data-testid="pm-drop-min"]').count() === 1);
  let v = await val(page, 'pm-pick-min'); ok('A2 入っていないときは「未設定（1分として計算）」', v.v === '' && /未設定/.test(v.t), v);
  await openPick(page, 'pm-pick-min'); let i = await popInfo(page, 'pm-pick-min');
  ok('A3 候補 17 個(未設定・1〜15分・徒歩)が全部いちどに見える(一覧の中を送らない)', !!i && i.n === 17 && i.noScroll && i.allVisible && i.inView && i.body, i);
  ok('A4 「未設定」と「徒歩」は横いっぱいの 1 行', !!i && i.wide.length === 2 && i.wide.includes('') && i.wide.includes('walk'), i && i.wide);
  // 後ろの画面を動かそうとしても消えない
  await page.mouse.move(40, 40); await page.mouse.wheel(0, 400); await page.waitForTimeout(400);
  ok('A5 候補の外で画面を動かそうとしても、候補は消えない', await page.locator('[data-testid="pm-pick-min-pop"]').count() === 1);
  await page.locator('[data-testid="pm-pick-min-opt"][data-value="5"]').click(); await page.waitForTimeout(300);
  v = await val(page, 'pm-pick-min'); ok('A6 「5分」を選ぶと欄に入り、候補は閉じる', v.v === '5' && v.t === '5分' && await page.locator('[data-testid="pm-pick-min-pop"]').count() === 0, v);
  await openPick(page, 'pm-pick-min'); i = await popInfo(page, 'pm-pick-min'); ok('A7 開き直すと今の値(5分)に印', !!i && i.sel.length === 1 && i.sel[0] === '5', i && i.sel);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok('A8 Esc で候補だけ閉じる(利用者マスタは開いたまま)', await page.locator('[data-testid="pm-pick-min-pop"]').count() === 0 && await page.locator('[data-testid="pm-pick-min"]').count() === 1);
  await choose(page, 'pm-drop-min', '3'); v = await val(page, 'pm-drop-min'); ok('A9 降車にかかる時間 に「3分」', v.v === '3' && v.t === '3分', v);
  await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800);
  let p = await pat(page, ids[0]); ok('A10 保存すると利用者に入る(乗車 5・降車 3)', String(p.pickupMinutes) === '5' && String(p.dropMinutes) === '3', { pm: p.pickupMinutes, dm: p.dropMinutes });
  await choose(page, 'pm-pick-min', 'walk'); await choose(page, 'pm-drop-min', '');
  v = await val(page, 'pm-drop-min'); ok('A11 降車を「お迎えと同じ」に戻せる', v.v === '' && /お迎えと同じ/.test(v.t), v);
  await page.locator('.tsu-mhead-btns button:visible', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1800);
  p = await pat(page, ids[0]); ok('A12 「徒歩」を選んで保存すると walk・降車は空', p.pickupMinutes === 'walk' && String(p.dropMinutes || '') === '', { pm: p.pickupMinutes, dm: p.dropMinutes });
  await ctx.close(); }
// 一覧に無い値(20分)
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 1 });
  await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600);
  const v = await val(page, 'pm-pick-min'); ok('A13 一覧に無い値(前に入れた 20 分)は、そのまま「20分」と出る', v.v === '20' && v.t === '20分', v);
  await openPick(page, 'pm-pick-min'); const i = await popInfo(page, 'pm-pick-min'); ok('A14 候補にも 20分 があり、印が付く(開いただけで消えない)', !!i && i.n === 18 && i.sel[0] === '20' && i.noScroll && i.allVisible, i && { n: i.n, sel: i.sel });
  await page.locator('[data-testid="pm-pick-min-close"]').click(); await page.waitForTimeout(300);
  const p = await pat(page, ids[1]); ok('A15 × で閉じても値は 20 のまま', String(p.pickupMinutes) === '20' && (await val(page, 'pm-pick-min')).v === '20');
  await ctx.close(); }

// ===== B 個人ファイル 保険証の内容 =====
{ const { page, ids, ctx } = await boot(PC, { v: 'master', p: 0 });
  await page.locator('button:visible', { hasText: '個人ファイルで編集' }).first().click(); await page.waitForTimeout(1200);
  const sec = page.locator('div.mt-3', { hasText: '保険証の内容（選んで' }).last();
  ok('B1 個人ファイルの介護度は選ぶ欄', await sec.locator('[data-testid="ins-care-level"]').count() === 1);
  let v = await val(page, 'ins-care-level'); ok('B2 今の介護度(要介護1)が出ている', v.v === '要介護1' && v.t === '要介護1', v);
  await openPick(page, 'ins-care-level'); const i = await popInfo(page, 'ins-care-level');
  ok('B3 候補 9 個(未選択・事業対象者・要支援1〜要介護5)が全部いちどに見える', !!i && i.n === 9 && i.noScroll && i.allVisible && i.inView && i.sel[0] === '要介護1', i);
  await page.locator('[data-testid="ins-care-level-opt"][data-value="要介護3"]').click(); await page.waitForTimeout(300);
  await sec.locator('button', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1200);
  const p = await pat(page, ids[0]); ok('B4 要介護3 を選んで保存すると利用者に入る', p.careLevel === '要介護3', p.careLevel);
  await ctx.close(); }

// ===== C 送迎表の小窓 =====
{ const { page, ids, ctx } = await boot(PC, { v: 'transport' });
  const openPt = async (pid) => { const row = page.locator(`[data-tprow][data-tppid="${pid}"][data-tpiso="${today}"]`).first(); await row.locator('button[title^="タップ=場所"]').first().click(); await page.waitForTimeout(500); };
  await openPt(ids[2]);
  ok('C1 小窓の 乗車 / 降車にかかる時間 は選ぶ欄', await page.locator('[data-testid="tp-edit-min-pick"]').count() === 1 && await page.locator('[data-testid="tp-edit-dmin-pick"]').count() === 1);
  let v = await val(page, 'tp-edit-min-pick'); ok('C2 今の値(2分)が出ている', v.v === '2' && v.t === '2分', v);
  await openPick(page, 'tp-edit-min-pick'); const i = await popInfo(page, 'tp-edit-min-pick');
  ok('C3 候補 17 個が全部いちどに見える・小窓より手前に出る', !!i && i.n === 17 && i.noScroll && i.allVisible && i.inView, i);
  const top = await page.evaluate(() => { const o = document.querySelector('[data-testid="tp-edit-min-pick-opt"][data-value="7"]'); const r = o.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === o || o.contains(e)); });
  ok('C4 候補は小窓の上に重なって押せる', top);
  await page.locator('[data-testid="tp-edit-min-pick-opt"][data-value="7"]').click(); await page.waitForTimeout(300);
  await choose(page, 'tp-edit-dmin-pick', '4');
  const hid = await page.evaluate(() => [document.getElementById('tp-edit-min')?.value, document.getElementById('tp-edit-dmin')?.value]);
  ok('C5 選んだ値を小窓の「保存」が読める(7 / 4)', hid[0] === '7' && hid[1] === '4', hid);
  await page.locator('button:visible', { hasText: /^保存$/ }).last().click(); await page.waitForTimeout(1500);
  let p = await pat(page, ids[2]); ok('C6 「保存」で利用者に入る(乗車 7・降車 4)', String(p.pickupMinutes) === '7' && String(p.dropMinutes) === '4', { pm: p.pickupMinutes, dm: p.dropMinutes });
  // 20 分の方: 開いて何も選ばずに保存しても消えない(前はプルダウンに無い値が空に化けた)
  await openPt(ids[1]); v = await val(page, 'tp-edit-min-pick'); ok('C7 一覧に無い 20 分の方は「20分」と出る', v.v === '20' && v.t === '20分', v);
  await page.locator('button:visible', { hasText: /^保存$/ }).last().click(); await page.waitForTimeout(1500);
  p = await pat(page, ids[1]); ok('C8 何も選ばずに保存しても 20 のまま', String(p.pickupMinutes) === '20', p.pickupMinutes);
  await ctx.close(); }

// ===== D お知らせの過去履歴 =====
{ const { page, ctx } = await boot(PC, { v: 'family_admin' });
  await page.locator('button:visible', { hasText: /過去履歴|^履歴$/ }).first().click(); await page.waitForTimeout(700);
  ok('D1 年・月 は選ぶ欄', await page.locator('[data-testid="hist-year"]:visible').count() === 1 && await page.locator('[data-testid="hist-month"]:visible').count() === 1);
  ok('D2 年を選ぶまで、月は押せない', await page.locator('[data-testid="hist-month"]:visible').first().isDisabled());
  const cnt = () => page.evaluate(() => ['検査のお知らせ 3月', '検査のお知らせ 9月', '検査のお知らせ 去年'].map(t => [...document.querySelectorAll('div,td,span,b,p')].some(e => e.offsetParent && e.children.length === 0 && e.textContent.includes(t))));
  let c = await cnt(); ok('D3 全期間では 3 件とも出る', c.every(Boolean), c);
  await openPick(page, 'hist-year'); const i = await popInfo(page, 'hist-year'); ok('D4 年の候補(全期間・ことし・去年)が全部見える', !!i && i.n === 3 && i.noScroll && i.allVisible && i.inView && i.wide.includes(''), i);
  await page.locator(`[data-testid="hist-year-opt"][data-value="${YEAR}"]`).click(); await page.waitForTimeout(500);
  c = await cnt(); ok('D5 ことしを選ぶと、去年の分は出ない', c[0] && c[1] && !c[2], c);
  ok('D6 月が押せるようになる', !(await page.locator('[data-testid="hist-month"]:visible').first().isDisabled()));
  await openPick(page, 'hist-month'); const m = await popInfo(page, 'hist-month'); ok('D7 月の候補 13 個(全月・1〜12月)が全部見える', !!m && m.n === 13 && m.noScroll && m.allVisible && m.inView, m);
  await page.locator('[data-testid="hist-month-opt"][data-value="9"]').click(); await page.waitForTimeout(500);
  c = await cnt(); ok('D8 9月を選ぶと 9 月の分だけ', !c[0] && c[1] && !c[2], c);
  await choose(page, 'hist-year', ''); c = await cnt(); const mv = await val(page, 'hist-month');
  ok('D9 全期間に戻すと月も「全月」に戻り、3 件とも出る', c.every(Boolean) && mv.v === '', { c, mv });
  await ctx.close(); }

// ===== E スマホ =====
{ const { page, ids, ctx } = await boot(PHONE, { v: 'master', p: 0 });
  // スマホは名簿の引き出しが前に出ている → 後ろの幕を押して閉じる
  await page.evaluate(() => { const m = [...document.querySelectorAll('div.fixed.inset-0[aria-hidden="true"]')].find(e => /bg-black\/50/.test(e.className)); if (m) m.click(); }); await page.waitForTimeout(600);
  const tab = page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first();
  if (await tab.count()) { await tab.click(); await page.waitForTimeout(600); }
  const has = await page.locator('[data-testid="pm-pick-min"]:visible').count();
  ok('E1 スマホの利用者マスタにも選ぶ欄がある', has === 1, has);
  if (has) { await openPick(page, 'pm-pick-min'); const i = await popInfo(page, 'pm-pick-min');
    ok('E2 スマホは下からの紙(横いっぱい・下に付く)で、候補 17 個が全部見える', !!i && i.n === 17 && i.noScroll && i.allVisible && i.width === i.vw && i.bottom === i.vh, i);
    await page.locator('[data-testid="pm-pick-min-opt"][data-value="10"]').tap(); await page.waitForTimeout(300);
    const v = await val(page, 'pm-pick-min'); ok('E3 押して選べる(10分)', v.v === '10' && v.t === '10分', v); }
  await ctx.close(); }

await b.close(); const ng = R.filter(r => !r[1]); console.log(ng.length ? `FAIL ${ng.length}/${R.length}` : `ALL PASS ${R.length}`); process.exit(ng.length ? 1 : 0);
