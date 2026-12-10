// 2026-12-11 1211a 総点検で見つけた不具合の直し(その 1)
//   ① フェイスシートの見学日: 一度保存したフェイスシートは、空なら空のまま(開くたびに今日が入っていた)。初めて作る方は今日
//   ② 利用者マスタ 基本のお迎え時間: 時を消してから分を消すと「0:--」が残っていた → 空になる。分から先に消しても空
//   ③ 提供記録入力: 値を入れてすぐ日付を変えても、その入力が保存されている(自動保存を待たずに日付を変えると消えていた)
//   実行: node chk/chk_1211sweep.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const go = async (view, pid = null, date = null) => {
  await page.evaluate(({ view, pid, date }) => { sessionStorage.clear(); localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view, pid, date, ampm: 'AM', t: Date.now() })); }, { view, pid, date });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = iso(new Date()); const yest = iso(new Date(Date.now() - 86400000));
// 用意: 3 人を毎日午前に。1 人目 = 保存済みのフェイスシート(見学日は空)、2 人目 = フェイスシートなし
const P = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 3);
  ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  ps[0].personalFile = { categories: [], files: [], meetings: [], ...(ps[0].personalFile || {}) }; ps[0].personalFile.faceSheet = { ...(ps[0].personalFile.faceSheet || {}), receptionDate: '', createdDate: '2026-09-01', firstCreatedDate: '2026-09-01', updatedDate: '2026-09-01' };
  if (ps[1].personalFile) delete ps[1].personalFile.faceSheet;
  ps[0].pickupType = 'fixed'; ps[0].pickupTimes = ['8:15', '8:15', '8:15', '8:15', '8:15', '8:15', '8:15'];
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.keypadDisabled = false;
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return { ids: ps.map(p => p.id) };
});
// ① 見学日
const fsDate = async (pid) => { await go('master', pid); await page.locator('button:visible', { hasText: /^フェイスシートで編集$/ }).first().click(); await page.waitForTimeout(1500);
  return page.evaluate(() => { const lb = [...document.querySelectorAll('label, span, div')].find(x => x.childElementCount === 0 && (x.textContent || '').trim() === '見学日'); let n = lb; for (let i = 0; i < 4 && n; i++) { const inp = n.querySelector && n.querySelector('input[type="date"]'); if (inp) return inp.value; n = n.parentElement; } return 'なし'; }); };
const v1 = await fsDate(P.ids[0]); ok(v1 === '', `① 保存済みのフェイスシートで見学日が空 → 開いても空のまま (「${v1}」)`);
const v2 = await fsDate(P.ids[1]); ok(v2 === today, `① フェイスシートを初めて作る方は今日の日付 (「${v2}」)`);
// ② 基本のお迎え時間
const openSvc = async () => { await go('master', P.ids[0]); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(900); };
const hIn = page.locator('input[placeholder="9"]:visible'), mIn = page.locator('input[placeholder="30"]:visible');
const clear = async (l) => { await l.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.waitForTimeout(150); };
const lsPick = () => page.evaluate((pid) => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients.find(p => p.id === pid).pickupTimes || []), P.ids[0]);
const saveMaster = async () => { await page.locator('button:visible', { hasText: /^保存$/ }).last().click().catch(() => {}); await page.waitForTimeout(2500); };
await openSvc();
const nH = await hIn.count(); ok(nH >= 2, `② お迎え時間の欄が出ている (${nH})`);
if (nH >= 2) {
  const before = await lsPick();
  await clear(hIn.nth(0)); await clear(mIn.nth(0)); await page.keyboard.press('Tab'); await page.waitForTimeout(300); // 時 → 分 の順に消す
  await clear(mIn.nth(1)); await clear(hIn.nth(1)); await page.keyboard.press('Tab'); await page.waitForTimeout(300); // 分 → 時 の順に消す
  const ui = [await hIn.nth(0).inputValue(), await mIn.nth(0).inputValue(), await hIn.nth(1).inputValue(), await mIn.nth(1).inputValue()];
  ok(ui.every(x => x === ''), `② 消したあとの欄は 4 つとも空 (${JSON.stringify(ui)})`);
  await saveMaster(); const after = await lsPick();
  const changed = after.filter((x, i) => x !== before[i]);
  ok(changed.length === 2 && changed.every(x => x === ''), `② 保存された値は空(0:-- が残らない) (${JSON.stringify(after)})`);
  await openSvc(); const ui2 = [await hIn.nth(0).inputValue(), await mIn.nth(0).inputValue()];
  ok(ui2.every(x => x === ''), `② 再読み込みしても空 (${JSON.stringify(ui2)})`);
}
// ③ 値を入れてすぐ日付を変える
await go('record', null, today);
const pid = await page.evaluate(() => { const tr = [...document.querySelectorAll('#record-table tr[data-rv-pid]')].find(t => t.querySelector('[data-testid^="bp-cell-"][data-testid$="bpSt_combo_AM"]')); return tr ? tr.dataset.rvPid : null; });
ok(!!pid, `③ 用意: 午前の方が出ている (${pid})`);
if (pid) {
  const pad = () => page.locator('[data-testid="digital-keypad"]');
  const press = async (keys) => { for (const k of keys) { const bt = k === 'OK' ? pad().locator('button', { hasText: /^確定$/ }) : pad().locator('button').filter({ hasText: new RegExp('^' + k.replace(/[.+/]/g, '\\$&') + '$') }).first(); await bt.click({ timeout: 3000 }); await page.waitForTimeout(60); } };
  const bp = () => page.locator(`[data-testid="bp-cell-${pid}-bpSt_combo_AM"]`);
  const readBp = async () => ((await bp().innerText().catch(() => '')) || '').replace(/\s+/g, '');
  await bp().click(); await page.waitForTimeout(200); await press(['1', '3', '4', '/', '8', '2', 'OK']);
  const di = page.locator('[data-testid="rec-toolbar"] input[type="date"]').first();
  await di.fill(yest); await page.waitForTimeout(1000); // 自動保存(約 1.2 秒)を待たずに前の日へ
  await di.fill(today); await page.waitForTimeout(1000);
  const back = await readBp(); ok(/^134\/82/.test(back), `③ すぐ前の日へ → 今日へ戻ると入力が残っている (${back.slice(0, 10)})`);
  await page.waitForTimeout(2500); await go('record', null, today);
  const re = await readBp(); ok(/^134\/82/.test(re), `③ 再読み込みしても残っている (${re.slice(0, 10)})`);
}
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
