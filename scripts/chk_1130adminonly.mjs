// 2026-11-30 trial670: 管理者だけに見せる予定・タスク(見せる範囲 = 全員／管理者だけ)
//   使い方: node chk/chk_1130adminonly.mjs [port]   (port は位置で渡す。既定 4175。見本データ VITE_E2E_DEMO=1 のビルド)
//   見本の画面の時計を 2026-12-09(水)にして見る(見本だけ・テスト店舗では時計を変えない)。見本のビルドはいつも管理者あつかいなので adminGateTest で外す
//   ①管理者: 入力画面に「見せる範囲」・予定とタスクを「管理者だけ」で保存(adminOnly:true・notify:false・ご家族へのお知らせを消す)・カレンダー(月・週・日)とホームに印つきで出る
//   ②何日か続く予定の範囲だけ変えると「どの日の分を直すか」を聞く
//   ③管理者でない人: カレンダー・ホーム・スマホの「今日の予定」に出ない・入力画面に「見せる範囲」が無い・ふつうの予定は今までどおり
//   ④管理者でない人が予定を足す・タスクを済みにする・予定を消す → 管理者だけの予定は 1 件も減らない(保存の一覧は絞らない)
//   ⑤管理者に戻ると また出る ⑥関所を通った直後の 15 秒は数えない
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const D = (n) => `2026-12-${String(9 + n).padStart(2, '0')}`; // D(0)=12/9(水)
const R = {}; const ok = (k, v, note) => { R[k] = !!v; console.log((v ? 'PASS ' : 'FAIL ') + k + (!v && note !== undefined ? ' ' + JSON.stringify(note) : '')); };
const NONADMIN = { id: 'na1', name: '職員A', roleLabel: '介護職員' }, ADMIN = { id: 'ad1', name: '職員B', roleLabel: '管理者', isAdmin: true };
const b = await chromium.launch();
const mk = async (vw, vh) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: vw < 700, isMobile: vw < 700 });
  await ctx.clock.install({ time: new Date('2026-12-09T10:00:00+09:00') });
  await ctx.addInitScript(() => { window.__tsumugiE2E = { ...(window.__tsumugiE2E || {}), adminGateTest: true }; });
  const page = await ctx.newPage(); page.on('dialog', d => { console.log('DIALOG', d.message().slice(0, 60)); d.accept(); }); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); R.no_pageerror = false; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(900); }
  return { ctx, page }; };
R.no_pageerror = true;
const seed = (page, rec, view, withData) => page.evaluate(({ rec, view, withData, d0, d2, d3 }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now();
  if (withData) { const pid = ((d.patients || [])[0] || {}).id;
    d.scheduleEvents = [
      { id: 'ev_n1', date: d0, title: '検査 ふつうの予定', start: '13:00', end: '14:00', note: '', color: '#3b82f6', _savedAt: now },
      { id: 'ev_n2', kind: 'task', date: d0, title: '検査 ふつうのタスク', start: '', end: '', color: '#047857', _savedAt: now },
      { id: 'ev_n3', date: d2, title: '検査 消すふつうの予定', start: '09:00', end: '', note: '', color: '#3b82f6', _savedAt: now },
      { id: 'ev_a3', date: d2, title: '検査 管理者の先の予定', start: '15:00', end: '', note: '', color: '#8b5cf6', adminOnly: true, _savedAt: now },
      { id: 'ev_a4', date: '2026-12-02', repeat: 'weekly', repeatEvery: 1, title: '検査 管理者の毎週', start: '16:00', end: '', note: '', color: '#8b5cf6', adminOnly: true, _savedAt: now },
      { id: 'ev_a5', kind: 'task', date: '2026-12-08', title: '検査 管理者の期限切れタスク', start: '', end: '', color: '#047857', adminOnly: true, _savedAt: now },
      { id: 'ev_s1', date: d3, endDate: '2026-12-14', title: '検査 3日の予定', start: '', end: '', note: '', color: '#3b82f6', _savedAt: now },
      { id: 'ev_p1', date: d0, title: '検査 お知らせつき', start: '11:00', end: '', note: '', color: '#3b82f6', patientId: pid, notify: true, _savedAt: now },
      { id: 'memo_1', kind: 'memo', color: '#f97316', date: d0, title: '検査 申し送り', patientId: '', by: '', at: new Date().toISOString(), _savedAt: now },
    ]; d.deletedIds = {}; d.holidays = []; if (d.systemSettings && d.systemSettings.facilityInfo) d.systemSettings.facilityInfo.closedDays = [0];
    d.familyPersonalAnnouncements = [{ id: 'schednews_ev_p1', patientId: pid, title: '【予定】検査 お知らせつき', body: '12月9日(水) 11:00', date: d0, postedAt: new Date().toISOString(), audience: ['family'], photos: [], _fromSchedule: 'ev_p1' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }
  localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify(rec)); sessionStorage.removeItem('tsumugiAdminVerified');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now() })); }, { rec, view, withData, d0: D(0), d2: D(2), d3: D(3) });
const go = async (page, rec, view, withData) => { await seed(page, rec, view, withData); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const evs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []));
const anns = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).familyPersonalAnnouncements || []).map(a => a.id));
const wait = (page, ms = 700) => page.waitForTimeout(ms);
const adminIds = async (page) => (await evs(page)).filter(e => e.adminOnly === true).map(e => e.id).sort();
const chips = (page) => page.evaluate(() => [...document.querySelectorAll('[data-evid]')].map(x => [x.getAttribute('data-evid'), x.getAttribute('data-adminonly') || '']));
const titleBox = (page) => page.locator('[data-testid="sch-modal"] input[placeholder*="タイトル"], [data-testid="sch-modal"] input[placeholder*="やること"]').first();

const { page } = await mk(1280, 900);
// ── ① 管理者 ──
await go(page, ADMIN, 'schedule', true);
{ const c = await chips(page); ok('admin_month_chips', c.some(x => x[0] === 'ev_a3' && x[1] === '1') && c.some(x => x[0] === 'ev_a4' && x[1] === '1') && c.some(x => x[0] === 'ev_n1' && x[1] === ''), c.slice(0, 12)); }
{ const t = await page.locator('body').innerText(); ok('admin_day_list', /検査 管理者の毎週/.test(t) && (await page.getByTestId('ev-adminonly').count()) >= 1); }
// 予定を「管理者だけ」で足す
await page.getByTestId('sch-event-add').click(); await wait(page, 400);
ok('admin_scope_card', (await page.getByTestId('sch-scope-card').count()) === 1 && (await page.getByTestId('sch-scope-all').getAttribute('aria-pressed')) === 'true');
await titleBox(page).fill('検査 管理者の予定'); await page.getByTestId('sch-start-time').fill('14:00').catch(() => {});
await page.getByTestId('sch-scope-admin').click(); await wait(page, 200);
ok('admin_scope_pressed', (await page.getByTestId('sch-scope-admin').getAttribute('aria-pressed')) === 'true');
await page.getByTestId('sch-modal-save').click(); await wait(page);
{ const e = (await evs(page)).find(x => x.title === '検査 管理者の予定'); ok('admin_event_saved', !!e && e.adminOnly === true && e.notify === false && e.date === D(0), e); }
// タスクを「管理者だけ」で足す
await page.getByTestId('sch-task-add').click(); await wait(page, 400);
await titleBox(page).fill('検査 管理者のタスク'); await page.getByTestId('sch-scope-admin').click(); await page.getByTestId('sch-modal-save').click(); await wait(page);
{ const e = (await evs(page)).find(x => x.title === '検査 管理者のタスク'); ok('admin_task_saved', !!e && e.adminOnly === true && e.kind === 'task', e); }
// 全員のまま足すと印を持たない
await page.getByTestId('sch-event-add').click(); await wait(page, 400); await titleBox(page).fill('検査 全員の予定'); await page.getByTestId('sch-scope-admin').click(); await page.getByTestId('sch-scope-all').click(); await page.getByTestId('sch-modal-save').click(); await wait(page);
{ const e = (await evs(page)).find(x => x.title === '検査 全員の予定'); ok('all_has_no_mark', !!e && !('adminOnly' in e), e); }
// お知らせつきの予定を「管理者だけ」に → お知らせの行が消える・notify:false・ご家族へのお知らせを消す
await page.locator('[data-evid="ev_p1"]').first().click(); await wait(page, 400); await page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await wait(page, 400);
ok('notify_row_before', (await page.getByTestId('sch-notify').count()) === 1);
await page.getByTestId('sch-scope-admin').click(); await wait(page, 200);
ok('notify_row_hidden', (await page.getByTestId('sch-notify').count()) === 0);
await page.getByTestId('sch-modal-save').click(); await wait(page);
{ const e = (await evs(page)).find(x => x.id === 'ev_p1'); const a = await anns(page); ok('notify_off_and_ann_removed', !!e && e.adminOnly === true && e.notify === false && !a.includes('schednews_ev_p1'), { e, a }); }
// ② 3 日の予定の範囲だけ変える → 聞く → すべて
await page.locator('[data-evid="ev_s1"]').first().click(); await wait(page, 400); await page.locator('button:visible', { hasText: /^編集$/ }).last().click(); await wait(page, 400);
await page.getByTestId('sch-scope-admin').click(); await page.getByTestId('sch-modal-save').click(); await wait(page, 500);
ok('scope_change_asks', (await page.getByTestId('edit-scope').count()) === 1);
await page.getByTestId('edit-scope-all').click().catch(() => {}); await wait(page);
{ const e = (await evs(page)).find(x => x.id === 'ev_s1'); ok('scope_all_applied', !!e && e.adminOnly === true && e.endDate === '2026-12-14', e); }
const ADM = await adminIds(page); const TOTAL = (await evs(page)).length; console.log('管理者だけ', ADM.length, '件 / 全部', TOTAL, '件');
ok('admin_count', ADM.length === 7, ADM);
// 週の表示
await page.locator('button:visible', { hasText: /^週$/ }).first().click(); await wait(page, 600);
{ const c = await chips(page); ok('admin_week_chips', c.filter(x => x[1] === '1').length >= 3, c); }
await page.screenshot({ path: `${process.env.S || '.'}/shots/chk_1130adminonly_week_admin.png` }).catch(() => {});
// ホーム
await go(page, ADMIN, 'dashboard', false);
{ const t = await page.locator('body').innerText(); const e = (await evs(page)).find(x => x.title === '検査 管理者の予定');
  ok('admin_home_today', (await page.getByTestId(`home-today-event-${e.id}`).count()) === 1 && (await page.getByTestId(`home-today-event-${e.id}`).getByTestId('ev-adminonly').count()) === 1 && (await page.getByTestId('home-today-event-ev_a4').count()) === 1);
  ok('admin_home_tasks', /検査 管理者のタスク（管理者だけ）/.test(t) && /検査 管理者の期限切れタスク（管理者だけ）/.test(t) && /検査 管理者の先の予定/.test(t), t.slice(0, 300)); }
await page.screenshot({ path: `${process.env.S || '.'}/shots/chk_1130adminonly_home_admin.png` }).catch(() => {});

// ── ③ 管理者でない人 ──
await go(page, NONADMIN, 'schedule', false);
{ const c = await chips(page); const t = await page.locator('body').innerText();
  ok('staff_month_hidden', c.length > 0 && c.every(x => x[1] !== '1') && !c.some(x => ADM.includes(x[0])) && c.some(x => x[0] === 'ev_n1'), c);
  ok('staff_text_hidden', !/管理者の予定|管理者のタスク|管理者の毎週|管理者の先の予定|管理者の期限切れ|お知らせつき|管理者だけ/.test(t) && /検査 ふつうの予定/.test(t) && /検査 ふつうのタスク/.test(t)); }
await page.locator('button:visible', { hasText: /^週$/ }).first().click(); await wait(page, 600);
{ const c = await chips(page); const t = await page.locator('body').innerText(); ok('staff_week_hidden', c.every(x => x[1] !== '1') && !/管理者の|3日の予定|お知らせつき/.test(t) && c.some(x => x[0] === 'ev_n1'), c); }
await page.locator('button:visible', { hasText: /^月$/ }).first().click(); await wait(page, 500);
// 入力画面に「見せる範囲」が無い。足す → 管理者だけの予定は減らない
await page.getByTestId('sch-event-add').click(); await wait(page, 400);
ok('staff_no_scope_card', (await page.getByTestId('sch-scope-card').count()) === 0);
await titleBox(page).fill('検査 職員が足した予定'); await page.getByTestId('sch-modal-save').click(); await wait(page);
{ const L = await evs(page); const e = L.find(x => x.title === '検査 職員が足した予定'); ok('staff_add_keeps_admin', !!e && !('adminOnly' in e) && L.length === TOTAL + 1 && JSON.stringify(await adminIds(page)) === JSON.stringify(ADM), { n: L.length, TOTAL }); }
// タスクを済みに・ふつうの予定を消す → 減らない
await page.getByTestId('sch-task-check-ev_n2').click(); await wait(page);
{ const L = await evs(page); const t2 = L.find(x => x.id === 'ev_n2'); ok('staff_task_done_keeps_admin', !!(t2 && t2.done && t2.done[D(0)] && !t2.done[D(0)].off) && L.length === TOTAL + 1 && JSON.stringify(await adminIds(page)) === JSON.stringify(ADM)); }
await page.locator('[data-evid="ev_n3"]').first().click(); await wait(page, 400);
await page.locator('button:visible', { hasText: /^削除$/ }).last().click(); await wait(page, 500);
for (const tid of ['del-scope-all', 'admin-gate']) { if (await page.getByTestId(tid).count()) console.log('after delete click:', tid); }
{ const L = await evs(page); const gone = !L.some(x => x.id === 'ev_n3'); const gate = (await page.getByTestId('admin-gate').count()) > 0 || (await page.getByTestId('admin-gate-close').count()) > 0;
  ok('staff_delete_keeps_admin', (gone ? L.length === TOTAL : (gate && L.length === TOTAL + 1)) && JSON.stringify(await adminIds(page)) === JSON.stringify(ADM), { gone, gate, n: L.length });
  // ⑥ 関所を通った直後(15 秒)でも出さない: 通った印を立てて描き直す
  await page.getByTestId('admin-gate-close').click({ timeout: 500 }).catch(() => {}); await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => { window.__tsuAdminPassAt = Date.now(); }); await page.locator('button:visible', { hasText: /^週$/ }).first().click(); await wait(page, 600);
  const c = await chips(page); ok('pass_window_not_counted', c.length > 0 && c.every(x => x[1] !== '1'), c); await page.evaluate(() => { window.__tsuAdminPassAt = 0; }); }
await page.screenshot({ path: `${process.env.S || '.'}/shots/chk_1130adminonly_week_staff.png` }).catch(() => {});
// ホーム(管理者でない人)
await go(page, NONADMIN, 'dashboard', false);
{ const t = await page.locator('body').innerText();
  ok('staff_home_hidden', !/管理者の予定|管理者のタスク|管理者の毎週|管理者の先の予定|管理者の期限切れ|お知らせつき|3日の予定|管理者だけ/.test(t) && /検査 ふつうの予定/.test(t), t.slice(0, 400));
  ok('staff_home_today_rows', (await page.getByTestId('home-today-event-ev_a4').count()) === 0 && (await page.getByTestId('home-today-event-ev_n1').count()) === 1); }
// ── ⑤ 管理者に戻す ──
await go(page, ADMIN, 'dashboard', false);
{ const t = await page.locator('body').innerText(); ok('admin_again_home', /検査 管理者の先の予定/.test(t) && (await page.getByTestId('home-today-event-ev_a4').count()) === 1 && /検査 職員が足した予定/.test(t)); }
ok('admin_rows_intact', JSON.stringify(await adminIds(page)) === JSON.stringify(ADM));
const DATA = await page.evaluate(() => localStorage.getItem('daycareAppData_v3'));
await page.context().close();

// ── スマホ: 上の帯を下へ引く「今日の予定」 ──
for (const [rec, key] of [[ADMIN, 'admin'], [NONADMIN, 'staff']]) { const { page } = await mk(390, 844);
  await page.evaluate((d) => localStorage.setItem('daycareAppData_v3', d), DATA); await go(page, rec, 'diary', false);
  const swipe = (x1, y1, x2, y2) => page.evaluate(([x1, y1, x2, y2]) => { const el = document.elementFromPoint(x1, y1) || document.body; const mk = (type, x, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y }); return new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }); }; el.dispatchEvent(mk('touchstart', x1, y1)); el.dispatchEvent(mk('touchend', x2, y2)); }, [x1, y1, x2, y2]);
  const hdr = await page.locator('header.tsu-app-header').boundingBox(); await swipe(200, Math.round(hdr.y + 20), 205, Math.round(hdr.y + 140)); await page.waitForTimeout(700);
  const tx = await page.getByTestId('tsu-today-sheet').innerText().catch(() => '');
  if (key === 'admin') ok('phone_admin_sheet', /検査 管理者の予定（管理者だけ）/.test(tx) && /検査 管理者の毎週（管理者だけ）/.test(tx) && /検査 管理者のタスク（管理者だけ）/.test(tx) && /検査 ふつうの予定/.test(tx), tx.slice(0, 300));
  else ok('phone_staff_sheet', !!tx && !/管理者の|お知らせつき|管理者だけ/.test(tx) && /検査 ふつうの予定/.test(tx), tx.slice(0, 300));
  await page.screenshot({ path: `${process.env.S || '.'}/shots/chk_1130adminonly_phone_${key}.png` }).catch(() => {});
  await page.context().close(); }
await b.close();
const ng = Object.entries(R).filter(([, v]) => !v).map(([k]) => k);
console.log(ng.length ? 'NG ' + ng.join(' / ') : 'ALL OK ' + Object.keys(R).length); process.exit(ng.length ? 1 : 0);
