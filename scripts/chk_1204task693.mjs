// 2026-12-04 trial693 ユーザーの 4 件
//   B「予定→タスク→申し送りと切り替えると、真ん中寄せなので上の位置がずれる。上の高さは変えずに」
//   C「担当の名前が重なっている・日誌でその日だけ足した方も入っている。各種設定の日誌の職員だけに。ほかは『その他』で足して、あとで入れたり消したりできるように」
//   D「見せる範囲が管理者だけのときは、担当は出さない」
//   E「タスクのチェック項目は、タスクの下に並べて、それぞれチェックできるように」
//   実行: node chk/chk_1204task693.mjs [port]   (見本データ VITE_E2E_DEMO=1 のビルド)
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch();
const mk = async (vw, vh) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: vw < 700, isMobile: vw < 700 });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
  return { ctx, page }; };
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = isoOf(new Date());
const seed = (page) => page.evaluate((today) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now();
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.holidays = []; delete d.systemSettings.taskOtherStaff;
  d.diarySettings = d.diarySettings || {}; const st = (d.diarySettings.staff || []).filter(x => x && !String(x.id).startsWith('s693'));
  st.push({ id: 's693a', role: '介護職員', name: '検査 太郎' }, { id: 's693b', role: '生活相談員', name: '検査　太郎' }, { id: 's693c', role: '介護職員', name: '検査太郎' }, // 同じ方が 3 回(役職ちがい・全角の空白・空白なし)
    { id: 's693h', role: '介護職員', name: '応援 一郎', _tempHelp: true, _helpDate: today, ampm: 'both' }, // 日誌でその日だけ足した方
    { id: 's693o', role: '介護職員', name: '退職 次郎', _to: '2026-01-31' }); // 在籍の終わった方
  d.diarySettings.staff = st;
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => !String(e.id).startsWith('ev_t693'));
  d.scheduleEvents.push({ id: 'ev_t693', kind: 'task', date: today, title: '検査 月初業務', start: '', end: '', color: '#047857', checklist: [{ id: 'c1', text: '検査 項目いち' }, { id: 'c2', text: '検査 項目に' }], _savedAt: now },
    { id: 'ev_t693b', kind: 'task', date: today, title: '検査 項目なしのタスク', start: '', end: '', color: '#047857', _savedAt: now });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); }, today);
const go = async (page, view) => { await page.evaluate((view) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid: null, t: Date.now() })), view); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {}); };
const data = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const top = async (page, tid) => { const bx = await page.getByTestId(tid).boundingBox(); return bx ? Math.round(bx.y) : null; };
const hgt = async (page, tid) => { const bx = await page.getByTestId(tid).boundingBox(); return bx ? Math.round(bx.height) : null; };

// ===== iPad / PC =====
{ const { ctx, page } = await mk(1180, 820); await seed(page); await go(page, 'schedule');
  if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
  // B
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500);
  const t1 = await top(page, 'sch-modal'); await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(400);
  const t2 = await top(page, 'sch-modal'); await page.getByTestId('sch-kind-memo').click(); await page.waitForTimeout(500);
  const t3 = await top(page, 'memo-modal'); await page.getByTestId('memo-kind-event').click(); await page.waitForTimeout(500);
  const t4 = await top(page, 'sch-modal');
  ok(t1 != null && t1 === t2 && t2 === t3 && t3 === t4, `B 予定→タスク→申し送り→予定で、上の位置が同じ (${t1}/${t2}/${t3}/${t4})`);
  ok(t1 >= 16 && t1 <= 120, `B 上に寄せて出る (${t1}px)`);
  // C: 一覧
  await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(400);
  await page.locator('[data-testid="sch-modal"] input').first().fill('検査 693 担当');
  await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(400);
  const vals = await page.locator('[data-testid="sch-assignee-opt"]').evaluateAll(els => els.map(e => e.getAttribute('data-value')));
  const key = (x) => String(x || '').normalize('NFKC').replace(/[\s　]+/g, '');
  ok(vals.filter(v => key(v) === '検査太郎').length === 1, `C 同じ名前(役職ちがい・全角の空白・空白なし)は 1 つ (${vals.filter(v => key(v) === '検査太郎').length})`);
  ok(new Set(vals.map(key)).size === vals.length, 'C 一覧に重なりが無い');
  ok(!vals.some(v => key(v) === '応援一郎'), 'C 日誌でその日だけ足した方は出ない');
  ok(!vals.some(v => key(v) === '退職次郎'), 'C 在籍の終わった方は出ない');
  ok(vals[vals.length - 1] === '__task_other', 'C いちばん下に「その他の方を足す・消す」');
  // C: その他で足す
  await page.locator('[data-testid="sch-assignee-opt"][data-value="__task_other"]').click(); await page.waitForTimeout(400);
  ok((await page.getByTestId('sch-other-box').count()) === 1, 'C その他の小窓が出る');
  await page.getByTestId('sch-other-input').fill('本部　花子'); await page.getByTestId('sch-other-add').click(); await page.waitForTimeout(700);
  ok((await page.getByTestId('sch-other-box').count()) === 0 && (await page.getByTestId('sch-assignee').innerText()).includes('本部 花子'), 'C 足すと小窓が閉じて、担当に入る');
  let d = await data(page); ok(JSON.stringify(d.systemSettings.taskOtherStaff) === JSON.stringify(['本部 花子']) && d.systemSettings._fieldTs && d.systemSettings._fieldTs.taskOtherStaff > 0, `C 設定に残る・項目の時刻が刻まれる (${JSON.stringify(d.systemSettings.taskOtherStaff)})`);
  ok((await page.getByTestId('sch-modal').count()) === 1, 'C うしろの入力画面は開いたまま');
  // 名簿にいる方の名前を「その他」に入れても、足さずにその方を選ぶ
  await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300); await page.locator('[data-testid="sch-assignee-opt"][data-value="__task_other"]').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-other-input').fill('検査太郎'); await page.getByTestId('sch-other-add').click(); await page.waitForTimeout(600);
  d = await data(page); ok(d.systemSettings.taskOtherStaff.length === 1 && key(await page.getByTestId('sch-assignee').innerText()).includes('検査太郎'), 'C 名簿にいる方は「その他」に足さず、そのまま選ぶ');
  // その他の方を選び直して保存
  await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300);
  ok((await page.locator('[data-testid="sch-assignee-opt"][data-value="本部 花子"]').count()) === 1, 'C 足した方が一覧に出る');
  await page.locator('[data-testid="sch-assignee-opt"][data-value="本部 花子"]').click(); await page.waitForTimeout(300);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  d = await data(page); let T = (d.scheduleEvents || []).find(e => e.title === '検査 693 担当');
  ok(T && T.assignee === '本部 花子', 'C その他の方を担当にして保存できる');
  // その他から消す(編集で開く → 消す → 担当が外れる・一覧から消える)
  await page.locator(`[data-testid="sch-task-${T.id}"] button`, { hasText: '編集' }).click(); await page.waitForTimeout(500);
  await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300); await page.locator('[data-testid="sch-assignee-opt"][data-value="__task_other"]').click(); await page.waitForTimeout(300);
  ok((await page.getByTestId('sch-other-row').count()) === 1, 'C 小窓に足した方が並ぶ');
  await page.getByTestId('sch-other-del').click(); await page.waitForTimeout(600);
  d = await data(page); ok((d.systemSettings.taskOtherStaff || []).length === 0 && (await page.getByTestId('sch-other-row').count()) === 0, 'C 消すと一覧から外れる');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok((await page.getByTestId('sch-other-box').count()) === 0 && (await page.getByTestId('sch-modal').count()) === 1, 'C Esc は小窓だけ閉じる');
  ok(/決めない/.test(await page.getByTestId('sch-assignee').innerText()), 'C 消した方を担当にしていた入力中のタスクは「決めない」に戻る');
  // 保存されているほかのタスクの担当は、消してもそのまま(名簿にありません で残る)
  await page.locator('[data-testid="sch-modal"] button[aria-label="閉じる"], [data-testid="sch-modal-close"]').first().click().catch(() => {}); await page.waitForTimeout(400);
  if (await page.getByTestId('sch-modal').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
  d = await data(page); T = (d.scheduleEvents || []).find(e => e.title === '検査 693 担当'); ok(T && T.assignee === '本部 花子', 'C 保存してあるタスクの担当は、消してもそのまま');
  if (await page.getByTestId('sch-modal').count() === 0) { await page.locator(`[data-testid="sch-task-${T.id}"] button`, { hasText: '編集' }).click(); await page.waitForTimeout(500); }
  await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300);
  ok((await page.locator('[data-testid="sch-assignee-opt"][data-value="本部 花子"]').innerText()).includes('名簿にありません'), 'C 一覧にいない今の担当は「名簿にありません」で残す');
  await page.getByTestId('sch-assignee-close').click(); await page.waitForTimeout(300);
  // D
  ok((await page.getByTestId('sch-scope-card').count()) === 1, 'D 見せる範囲の欄がある(管理者)');
  await page.getByTestId('sch-scope-admin').click(); await page.waitForTimeout(300);
  ok((await page.getByTestId('sch-assignee').count()) === 0, 'D 管理者だけにすると担当の行が出ない');
  await page.getByTestId('sch-scope-all').click(); await page.waitForTimeout(300);
  ok((await page.getByTestId('sch-assignee').count()) === 1 && (await page.getByTestId('sch-assignee').innerText()).includes('本部 花子'), 'D 全員に戻すと担当の行が戻る(選んでいた方のまま)');
  await page.getByTestId('sch-scope-admin').click(); await page.waitForTimeout(200);
  await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
  d = await data(page); T = (d.scheduleEvents || []).find(e => e.title === '検査 693 担当');
  ok(T && T.adminOnly === true && !T.assignee, `D 管理者だけで保存すると担当は空 (${JSON.stringify(T && T.assignee)})`);
  // E: カレンダーの日の欄
  const subs = page.getByTestId('sch-task-ev_t693-subs');
  ok((await subs.count()) === 1 && (await subs.getAttribute('data-done')) === '0/2', 'E 日の欄: タスクの下に項目が 2 つ並ぶ');
  ok((await page.getByTestId('sch-task-ev_t693b-subs').count()) === 0, 'E 項目の無いタスクには何も足さない');
  { const a = await page.getByTestId('sch-task-ev_t693').boundingBox(); const s2 = await subs.boundingBox(); ok(s2.y >= a.y + a.height - 1 && s2.x > a.x, 'E 項目はタスクの行の下・少し右に下げて並ぶ'); }
  await page.getByTestId('sch-task-ev_t693-sub-c1').click(); await page.waitForTimeout(600);
  d = await data(page); T = d.scheduleEvents.find(e => e.id === 'ev_t693');
  ok(T.done && T.done[`${today}#c1`] && !T.done[`${today}#c1`].off && !(T.done[today] && !T.done[today].off) && (await subs.getAttribute('data-done')) === '1/2', 'E 1 つ押すと 1/2(タスクはまだ済みでない)');
  ok((await page.getByTestId('sch-task-ev_t693-sub-c1').getAttribute('aria-checked')) === 'true', 'E 押した項目に印');
  // 一覧
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(500);
  const ls = page.getByTestId('sch-list-task-ev_t693-subs').first();
  ok((await ls.count()) === 1 && (await ls.getAttribute('data-done')) === '1/2', 'E 一覧: タスクの下に項目(1/2)');
  await page.getByTestId('sch-list-task-ev_t693-sub-c2').first().click(); await page.waitForTimeout(700);
  d = await data(page); T = d.scheduleEvents.find(e => e.id === 'ev_t693');
  ok(T.done[today] && !T.done[today].off, 'E 全部に印でタスクが済みになる');
  await page.getByTestId('sch-list-task-ev_t693-sub-c2').first().click(); await page.waitForTimeout(700);
  d = await data(page); T = d.scheduleEvents.find(e => e.id === 'ev_t693');
  ok(T.done[today] && T.done[today].off === true && T.done[`${today}#c2`].off === true, 'E 1 つ外すとタスクの済みも戻る');
  // ホーム
  await go(page, 'dashboard');
  const hs = page.getByTestId(`home-task-task_ev_t693_${today}-subs`);
  ok((await hs.count()) === 1 && (await hs.getAttribute('data-done')) === '1/2', 'E ホーム: タスクの下に項目(1/2)');
  ok((await page.getByTestId(`home-task-task_ev_t693b_${today}-subs`).count()) === 0 && (await page.getByTestId(`home-task-task_ev_t693b_${today}`).count()) === 1, 'E ホーム: 項目の無いタスクは今までどおり');
  await page.getByTestId(`home-task-task_ev_t693_${today}-sub-c2`).click(); await page.waitForTimeout(900);
  d = await data(page); T = d.scheduleEvents.find(e => e.id === 'ev_t693');
  ok(T.done[today] && !T.done[today].off && (await page.getByTestId(`home-task-task_ev_t693_${today}`).count()) === 0, 'E ホーム: 全部に印で済みになり、ホームから消える');
  await ctx.close(); }

// ===== スマホ =====
{ const { ctx, page } = await mk(390, 844); await seed(page); await go(page, 'schedule');
  await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(600);
  const t1 = await top(page, 'sch-modal'), h1 = await hgt(page, 'sch-modal'); await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(500);
  const t2 = await top(page, 'sch-modal'), h2 = await hgt(page, 'sch-modal'); await page.getByTestId('sch-kind-memo').click(); await page.waitForTimeout(600);
  const t3 = await top(page, 'memo-modal'), h3 = await hgt(page, 'memo-modal');
  ok(t1 != null && Math.abs(t1 - t2) <= 1 && Math.abs(t2 - t3) <= 1, `B スマホ: 3 つとも上の位置が同じ (${t1}/${t2}/${t3}・高さ ${h1}/${h2}/${h3})`);
  await page.getByTestId('memo-kind-task').click(); await page.waitForTimeout(500);
  // その他の小窓がスマホの幅に収まる
  await page.getByTestId('sch-assignee').scrollIntoViewIfNeeded(); await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(400);
  await page.locator('[data-testid="sch-assignee-opt"][data-value="__task_other"]').click(); await page.waitForTimeout(400);
  { const bx = await page.locator('[data-testid="sch-other-box"] [role="dialog"]').boundingBox(); ok(bx && bx.x >= 0 && bx.x + bx.width <= 390 && bx.y >= 0, `C スマホ: その他の小窓が画面に収まる (${bx && Math.round(bx.x)}〜${bx && Math.round(bx.x + bx.width)})`); }
  await page.getByTestId('sch-other-close').click(); await page.waitForTimeout(300);
  // E: 今日の予定の小窓
  await go(page, 'dashboard');
  const swipe = (x1, y1, x2, y2) => page.evaluate(([x1, y1, x2, y2]) => { const el = document.elementFromPoint(x1, y1) || document.body; const mk2 = (type, x, y) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y }); return new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }); }; el.dispatchEvent(mk2('touchstart', x1, y1)); el.dispatchEvent(mk2('touchend', x2, y2)); }, [x1, y1, x2, y2]);
  const hdr = await page.locator('header.tsu-app-header').boundingBox();
  await swipe(200, Math.round(hdr.y + 20), 205, Math.round(hdr.y + 140)); await page.waitForTimeout(700);
  const ps = page.getByTestId('tsu-today-task-ev_t693-subs');
  ok((await page.getByTestId('tsu-today-sheet').count()) === 1 && (await ps.count()) === 1 && (await ps.getAttribute('data-done')) === '0/2', 'E スマホ「今日の予定」: タスクの下に項目が並ぶ');
  { const bx = await page.getByTestId('tsu-today-task-ev_t693-sub-c1').boundingBox(); ok(bx && bx.height >= 44, `E スマホ: 押せる高さ 44px 以上 (${bx && Math.round(bx.height)})`); }
  await page.getByTestId('tsu-today-task-ev_t693-sub-c1').click(); await page.waitForTimeout(700);
  const d = await data(page); const T = d.scheduleEvents.find(e => e.id === 'ev_t693');
  ok(T.done && T.done[`${today}#c1`] && !T.done[`${today}#c1`].off && (await ps.getAttribute('data-done')) === '1/2', 'E スマホ: 押すと印が付く(1/2)');
  await ctx.close(); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
