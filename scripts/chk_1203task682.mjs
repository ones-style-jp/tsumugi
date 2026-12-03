// 2026-12-03 trial682 ユーザー「ほかに便利そうなものは全部」→ タスクの 担当・前の日にも知らせる・チェック項目・毎月(第◯営業日)
//   ① 新しいタスク: 繰り返し「毎月（第◯営業日）」で第3 → 期日が今月の第3営業日になる
//   ② 担当・前の日にも知らせる・チェック項目 2 つを入れて保存 → 中身が残る
//   ③ 確認の小窓で項目に 1 つ印 → 1/2・もう 1 つで 2/2 になり、その回が済みになる
//   ④ 担当が今入っている人なら「（あなた）」
//   実行: node chk/chk_1203task682.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seed = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] }; d.holidays = [];
  const st = (d.diarySettings && d.diarySettings.staff || []).filter(x => x && x.name); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  const me = (() => { try { return (JSON.parse(sessionStorage.getItem('tsumugiActiveRecorder') || 'null') || {}).name || ''; } catch { return ''; } })();
  return { staff: st.map(x => x.name), me }; });
console.log('staff', seed.staff.length, 'me', seed.me ? 'あり' : 'なし');
// 今月の第3営業日(日曜だけ休み)
const t = new Date(); let c = 0, third = null; for (let dd = 1; dd <= 31; dd++) { const x = new Date(t.getFullYear(), t.getMonth(), dd); if (x.getMonth() !== t.getMonth()) break; if (x.getDay() !== 0) { c++; if (c === 3) { third = iso(x); break; } } }
await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', pid: null, t: Date.now() })));
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
if (await page.getByTestId('sch-view-month').count()) { await page.getByTestId('sch-view-month').click(); await page.waitForTimeout(300); }
await page.getByTestId('sch-event-add').click(); await page.waitForTimeout(500);
await page.getByTestId('sch-kind-task').click(); await page.waitForTimeout(400);
const TITLE = `検査 682 ${Date.now() % 10000}`;
await page.locator('[data-testid="sch-modal"] input').first().fill(TITLE);
await page.getByTestId('sch-repeat').selectOption('monthly_nbiz'); await page.waitForTimeout(300);
await page.getByTestId('sch-nthbiz').fill('3'); await page.waitForTimeout(300);
const note = await page.getByTestId('sch-nbiz-note').innerText();
ok(/3 番目/.test(note), `① 第3営業日の説明 (${note.slice(0, 60)})`);
const who = seed.me && seed.staff.includes(seed.me) ? seed.me : seed.staff[0];
if (who) { await page.getByTestId('sch-assignee').click(); await page.waitForTimeout(300); await page.locator(`[data-testid="sch-assignee-opt"][data-value="${who}"]`).first().click(); await page.waitForTimeout(200); }
await page.getByTestId('sch-remindprev').click(); await page.waitForTimeout(150);
for (const tx of ['書類をそろえる', 'FAX を送る']) { await page.getByTestId('sch-ck-new').fill(tx); await page.getByTestId('sch-ck-add').click(); await page.waitForTimeout(150); }
ok((await page.getByTestId('sch-ck-row').count()) === 2, '② チェック項目が 2 つ並ぶ');
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const T = await page.evaluate((TITLE) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).find(e => e.title === TITLE), TITLE);
ok(T && T.repeat === 'monthly_nbiz' && Number(T.nthBiz) === 3 && T.date === third, `① 期日が今月の第3営業日 (${T && T.date} / ${third})`);
ok(T && T.remindPrev === true && (T.checklist || []).length === 2 && (!who || T.assignee === who), `② 担当・前の日・チェック項目が保存される (${T && T.assignee ? '担当あり' : '担当なし'})`);
// ③ 確認の小窓
const cell = page.locator(`[data-ds="${third}"]`).first();
await cell.locator(`text=${TITLE}`).first().click(); await page.waitForTimeout(500);
const ck = page.locator('[data-testid^="sch-evd-ck-"]');
ok((await ck.count()) === 2, '③ 確認の小窓にチェック項目が 2 つ');
await ck.nth(0).click(); await page.waitForTimeout(500);
const t1 = await page.getByTestId('sch-evd-checks').innerText(); ok(/1\/2/.test(t1), `③ 1 つ印で 1/2 (${t1.split('\n')[0]})`);
await page.locator('[data-testid^="sch-evd-ck-"]').nth(1).click(); await page.waitForTimeout(500);
const T2 = await page.evaluate((TITLE) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).scheduleEvents || []).find(e => e.title === TITLE), TITLE);
ok(T2 && T2.done && T2.done[third] && !T2.done[third].off, '③ 全部に印でその回が済み');
if (who) { const a = await page.getByTestId('sch-evd-assignee').innerText().catch(() => ''); ok(a.includes(who) && (!seed.me || who !== seed.me || /あなた/.test(a)), `④ 担当の表示 (${a.replace(who, '◯◯')})`); }
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
