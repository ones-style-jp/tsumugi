// 2026-12-03 trial680 ユーザー「タスクを毎月同じ日などにしたとき、定休日に当たったら前に出すか・後に出すか・そのままかを決めたい」
//   定休日 = 日曜だけ・休業日なし。今日から 2〜28 日先の日曜 T を「毎月 同じ日」のタスク(前の営業日)の回にする
//   ① カレンダーの一覧で T の前の日(土)に出て「もとは T」と出る・T には出ない
//   ② 新しいタスクで繰り返しを「毎月（同じ日）」にすると「前の営業日」が選ばれている・「後の営業日」に変えて保存 → closedShift = after
//   ③ 繰り返しに「毎月（最初の営業日）」がある
//   実行: node chk/chk_1203shift680.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const t = new Date(); let T = null; for (let k = 2; k <= 28; k++) { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + k); if (d.getDay() === 0 && d.getDate() <= 28) { T = d; break; } }
const Tiso = iso(T); const Sat = iso(new Date(T.getFullYear(), T.getMonth(), T.getDate() - 1)); const B = iso(new Date(T.getFullYear(), T.getMonth() - 1, T.getDate()));
console.log('T', Tiso, 'Sat', Sat, 'base', B);
await page.evaluate(({ B }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] }; d.holidays = [];
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => e.id !== 'tsk_shift'); d.scheduleEvents.push({ id: 'tsk_shift', kind: 'task', title: '検査 月の業務', date: B, repeat: 'monthly', repeatEvery: 1, closedShift: 'before', color: '#059669', _savedAt: Date.now() });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); }, { B });
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })));
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
if (await page.getByTestId('sch-view-list').count()) { // 試験版(一覧あり)
  await page.getByTestId('sch-view-list').click(); await page.waitForTimeout(600);
  const inSat = await page.locator(`[data-testid="sch-list-day-${Sat}"] [data-testid="sch-list-task-tsk_shift"]`).count();
  const inSun = await page.locator(`[data-testid="sch-list-day-${Tiso}"] [data-testid="sch-list-task-tsk_shift"]`).count();
  const lbl = await page.getByTestId('sch-list-shifted-tsk_shift').innerText().catch(() => '');
  ok(inSat === 1 && inSun === 0, `① 日曜(${Tiso})の回が前の土曜(${Sat})に出る`);
  ok(/もとは/.test(lbl), `① 「もとは」の印 (${lbl})`);
} else { // 安定版(一覧なし): 月の表のマス目
  const cell = (ds) => page.locator(`[data-ds="${ds}"]`).first();
  if (!(await cell(Sat).count())) console.log('INFO 月の表に土曜のマスが無い(次の月)');
  else { const tSat = await cell(Sat).innerText(), tSun = await cell(Tiso).innerText().catch(() => '');
    ok(tSat.includes('検査 月の業務') && !tSun.includes('検査 月の業務'), `① 日曜(${Tiso})の回が前の土曜(${Sat})のマスに出る`);
    await cell(Sat).locator('text=検査 月の業務').first().click(); await page.waitForTimeout(500);
    const lbl = await page.getByTestId('sch-evd-shifted').innerText().catch(() => '');
    ok(/もとは/.test(lbl), `① 確認の小窓に「もとは」 (${lbl})`); await page.keyboard.press('Escape'); await page.mouse.click(5, 5); await page.waitForTimeout(300); }
}
// ②
if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500);
await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(400);
const TITLE = `検査 680 ${Date.now() % 10000}`;
await page.locator('[data-testid="sch-modal"] input').first().fill(TITLE);
const opts = await page.getByTestId('sch-repeat').locator('option').allInnerTexts();
ok(opts.some(x => /最初の営業日/.test(x)), '③ 繰り返しに「毎月（最初の営業日）」がある');
await page.getByTestId('sch-repeat').selectOption('monthly'); await page.waitForTimeout(300);
ok((await page.getByTestId('sch-shift-before').getAttribute('aria-pressed')) === 'true', '② 新しいタスクは「前の営業日」が選ばれている');
await page.getByTestId('sch-shift-after').click(); await page.waitForTimeout(200);
ok((await page.getByTestId('sch-shift-after').getAttribute('aria-pressed')) === 'true', '② 「後の営業日」に変えられる');
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const saved = await page.evaluate((TITLE) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).find(e => e.title === TITLE), TITLE);
ok(saved && saved.kind === 'task' && saved.closedShift === 'after', `② 保存: closedShift=${saved && saved.closedShift}`);
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
