// 2026-12-02 trial676(ユーザー): カレンダー
//   ① 一覧(今日から 2 か月・日付つき・過ぎた日の済んでいないタスク・種類で絞る・繰り返しは次の 1 回・何日か続く申し送りは 1 回)
//   ② 予定の入力画面 → 申し送り: 同じ作り(種類の段・保存が上)で、タスクへ移れる(書きかけの内容と日付を持って)
//   ③ 時刻の欄の高さ = 日付の欄の高さ  ④ タスクの札は枠線なし(薄い緑の地)・管理者だけは点線をやめた
//   ⑤ 各種設定: 副の役職を選ぶと画面の中の小窓で いつからを聞く(ブラウザの聞く画面を出さない)・決めると選んだ役職のまま
//   実行: node scripts/chk_1202cal676.mjs [port]   ※見本データだけ
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (s, n) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const TODAY = iso(new Date());
const b = await chromium.launch();
const run = async (vw) => {
  const ctx = await b.newContext({ viewport: vw, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(vw.width < 640 ? { isMobile: true, hasTouch: true } : {}) }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 160))); let dialogs = 0; page.on('dialog', d => { dialogs++; d.accept(); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  await page.evaluate(([T, P3, F1, F2, F5]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
    const now = Date.now(); d.scheduleEvents = (d.scheduleEvents || []).filter(x => !/^c676_/.test(String(x.id)));
    d.scheduleEvents.push({ id: 'c676_ev', date: F1, start: '10:00', end: '11:00', title: '見本 あすの予定', color: '#3b82f6', _savedAt: now });
    d.scheduleEvents.push({ id: 'c676_task_over', kind: 'task', date: P3, title: '見本 過ぎたタスク', color: '#059669', _savedAt: now });
    d.scheduleEvents.push({ id: 'c676_task_today', kind: 'task', date: T, title: '見本 今日のタスク', color: '#059669', _savedAt: now });
    d.scheduleEvents.push({ id: 'c676_weekly', date: F2, start: '13:00', end: '14:00', title: '見本 毎週の予定', color: '#8b5cf6', repeat: 'weekly', repeatEvery: 1, _savedAt: now });
    d.scheduleEvents.push({ id: 'c676_memo', kind: 'memo', date: F2, endDate: F5, title: '見本 3日続く申し送り', _savedAt: now });
    d.diarySettings = d.diarySettings || {}; d.diarySettings.staff = [{ id: 'stA', role: '管理者', name: '検 管理' }, { id: 'stB', role: '介護職員', name: '検 介護' }];
    localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
    sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'demo_rec', name: '見本 職員', roleLabel: '介護職員' }));
    sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })); }, [TODAY, add(TODAY, -3), add(TODAY, 1), add(TODAY, 2), add(TODAY, 4)]);
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 400 }).catch(() => {});
  const P = vw.width < 640 ? 'phone_' : 'pc_';
  // ④ タスクの札
  const chip = page.locator('[data-testid="sch-month-grid"] [data-task="1"], [data-testid="sch-month-grid"] div[data-evid="c676_task_today"]').first();
  if (await chip.count()) { const st = await chip.evaluate(el => { const c = getComputedStyle(el); return { bw: c.borderTopWidth, bg: c.backgroundColor }; }); r[P + 'task_chip_noborder'] = st.bw === '0px' && st.bg === 'rgb(220, 252, 231)'; if (!r[P + 'task_chip_noborder']) console.log(P, st); }
  // ① 一覧
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(500);
  const L = page.getByTestId('sch-list'); r[P + 'list_shown'] = (await L.count()) === 1;
  const txt = await L.innerText();
  r[P + 'list_over_task'] = (await page.getByTestId('sch-list-over').count()) === 1 && /見本 過ぎたタスク/.test(await page.getByTestId('sch-list-over').innerText());
  r[P + 'list_today_task'] = (await page.getByTestId(`sch-list-day-${TODAY}`).count()) === 1 && /今日/.test(await page.getByTestId(`sch-list-day-${TODAY}`).innerText()) && /見本 今日のタスク/.test(await page.getByTestId(`sch-list-day-${TODAY}`).innerText());
  r[P + 'list_event_dated'] = /見本 あすの予定/.test(await page.getByTestId(`sch-list-day-${add(TODAY, 1)}`).innerText().catch(() => ''));
  r[P + 'list_weekly_once'] = (txt.match(/見本 毎週の予定/g) || []).length === 1;
  r[P + 'list_memo_once'] = (txt.match(/見本 3日続く申し送り/g) || []).length === 1;
  await page.getByTestId('sch-list-kind-task').click(); await page.waitForTimeout(250);
  const tt = await L.innerText(); r[P + 'list_filter_task'] = /見本 今日のタスク/.test(tt) && !/見本 あすの予定/.test(tt) && !/見本 3日続く申し送り/.test(tt);
  await page.getByTestId('sch-list-kind-memo').click(); await page.waitForTimeout(250);
  const tm = await L.innerText(); r[P + 'list_filter_memo'] = /見本 3日続く申し送り/.test(tm) && !/見本 今日のタスク/.test(tm);
  await page.getByTestId('sch-list-kind-all').click(); await page.waitForTimeout(250);
  await page.getByTestId('sch-list-check-c676_task_today').click(); await page.waitForTimeout(600);
  r[P + 'list_check_done'] = (await page.getByTestId('sch-list-check-c676_task_today').getAttribute('aria-checked')) === 'true';
  // ② 予定の入力画面 → 申し送り → タスク
  await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(400);
  // ③ 高さ(タスクにして時刻が空のとき)
  await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(250);
  const hd = await page.getByTestId('sch-start-date').boundingBox(), ht = await page.getByTestId('sch-start-time').boundingBox();
  r[P + 'time_height_same'] = !!hd && !!ht && Math.abs(hd.height - ht.height) < 1; if (!r[P + 'time_height_same']) console.log(P, hd, ht);
  await page.locator('[data-testid="sch-modal"] input').first().fill('見本 書きかけ');
  await page.getByTestId('sch-kind-memo').click(); await page.waitForTimeout(400);
  r[P + 'memo_same_frame'] = (await page.getByTestId('memo-editor').count()) === 1 && (await page.getByTestId('memo-kind-task').count()) === 1 && (await page.getByTestId('memo-save').count()) === 1;
  r[P + 'memo_carries_title'] = (await page.getByTestId('memo-text').inputValue()) === '見本 書きかけ';
  await page.getByTestId('memo-text').fill('見本 書きかけ2');
  await page.getByTestId('memo-kind-task').click(); await page.waitForTimeout(400);
  r[P + 'memo_to_task'] = (await page.getByTestId('memo-editor').count()) === 0 && (await page.getByTestId('sch-modal').count()) === 1 && (await page.getByTestId('sch-kind-task').evaluate(el => el.style.background === 'white'));
  r[P + 'task_carries_title'] = (await page.locator('[data-testid="sch-modal"] input').first().inputValue()) === '見本 書きかけ2';
  await page.getByTestId('sch-modal-close').click(); await page.waitForTimeout(300);
  // ⑤ 副の役職
  if (vw.width >= 640) {
    await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000);
    const tab = page.locator('button:visible', { hasText: /^従業員名簿$/ }); if (await tab.count()) { await tab.first().click(); await page.waitForTimeout(800); } // ★ trial780
    // ★ 2026-12-23: 副の役職は「役職の変更」の小窓で付ける(行には 札で出る)
    const rowN = (n) => page.locator('[data-testid^="staff-row-"]').nth(n); const r2of = async (n) => (await rowN(n).getByTestId('staff-role2').count()) ? await rowN(n).getByTestId('staff-role2').getAttribute('data-role2') : '';
    const before = dialogs; await rowN(1).locator('[data-testid^="staff-role-change-"]').click(); await page.waitForTimeout(400);
    r.role2_ask_inapp = (await page.getByTestId('staff-role-pop').count()) === 1 && dialogs === before;
    await page.getByTestId('staff-role-pop-act-sub').click(); await page.waitForTimeout(200); await page.getByTestId('staff-role-pop-sub-sel').selectOption('生活相談員'); { const q = page.getByTestId('staff-role-pop-qual'); if (await q.count()) await q.selectOption({ index: 1 }); } await page.getByTestId('staff-role-pop-sub-ok').click(); await page.waitForTimeout(400); await page.getByTestId('staff-role-pop-close').click(); await page.waitForTimeout(400);
    r.role2_kept = (await r2of(1)) === '生活相談員';
    await page.waitForTimeout(3000); r.role2_kept_3s = (await r2of(1)) === '生活相談員';
    // 選んだだけで 閉じる → 元のまま
    const v0 = await r2of(0);
    await rowN(0).locator('[data-testid^="staff-role-change-"]').click(); await page.waitForTimeout(300); await page.getByTestId('staff-role-pop-act-sub').click(); await page.waitForTimeout(200); await page.getByTestId('staff-role-pop-sub-sel').selectOption({ index: 1 }); await page.getByTestId('staff-role-pop-close').click(); await page.waitForTimeout(300);
    r.role2_cancel_keeps = (await r2of(0)) === v0;
  }
  r[P + 'no_pageerror'] = errs.length === 0; if (errs.length) console.log(errs);
  await ctx.close();
};
await run({ width: 1366, height: 900 });
await run({ width: 390, height: 844 });
await b.close();
const ok = Object.values(r).every(v => v === true); console.log(r, ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
