// 2026-12-11 1211b 総点検で見つけた不具合: 再検のあと 血圧 → 脈(または 脈 → 血圧)の順に両方を測り直すと、
//   先に入れた方で「前の回の値」が自動で入り、あとの欄のテンキーがその値の後ろに続いて 脈 8872・血圧 150/90128 になる
//   ① 血圧 → 脈 の順: 脈は 72(8872 にならない)・血圧 128/76・「血圧だけ再検」の印は消える
//   ② 脈 → 血圧 の順: 血圧は 128/76(150/90128 にならない)・脈 72・「脈だけ再検」の印は消える
//   ③ 自動で入った欄のテンキーを開いて、何も打たずに確定 → 値は前の回のまま・印も残る(1203e の動きは変えない)
//   ④ ふつうの欄(自動で入った値でない)は今までどおり後ろに続く(88 を開いて 1 字消して 5 → 85)
//   ⑤ 再読み込みしても ①〜③ の値のまま
//   実行: node chk/chk_1211bprecheck.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept().catch(() => {})); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const go = async () => {
  await page.evaluate(() => { localStorage.setItem('tsumugiSidebarOpen', '0'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, ampm: 'AM', t: Date.now() })); });
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
};
// 日曜・休業日でも人が出るように、見本の 3 人を毎日午前の利用にして、きょうの記録を空にする
await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = d.patients.filter(x => x.status === '利用中' && !x.endDate).slice(0, 3);
  ps.forEach(p => { p.scheduleAmPm = ['AM', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; });
  d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] }; d.systemSettings.keypadDisabled = false;
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
});
await go();
const pids = await page.evaluate(() => [...document.querySelectorAll('#record-table tr[data-rv-pid]')].filter(tr => tr.querySelector('[data-testid^="bp-cell-"][data-testid$="bpSt_combo_AM"]') && tr.querySelector('[data-testid^="bp-re-St-"]')).map(tr => tr.dataset.rvPid).slice(0, 3));
ok(pids.length === 3, `用意: 午前の方が 3 人 出ている (${pids.join(',')})`);
const pad = () => page.locator('[data-testid="digital-keypad"]');
const press = async (keys) => { for (const k of keys) { const p = pad(); const bt = k === 'OK' ? p.locator('button', { hasText: /^確定$/ }) : k === 'BS' ? p.locator('button', { hasText: /1字/ }) : p.locator('button').filter({ hasText: new RegExp('^' + k.replace(/[.+/]/g, '\\$&') + '$') }).first(); await bt.click({ timeout: 3000 }); await page.waitForTimeout(130); } };
const bp = (pid) => page.locator(`[data-testid="bp-cell-${pid}-bpSt_combo_AM"]`);
const pl = (pid) => page.locator(`#record-table tr[data-rv-pid="${pid}"] input[inputmode="numeric"]`).first();
const read = (pid) => page.evaluate((pid) => { const tr = document.querySelector(`#record-table tr[data-rv-pid="${pid}"]`); const c = tr.querySelector('[data-testid$="bpSt_combo_AM"]'); const i = tr.querySelector('input[inputmode="numeric"]'); const m = tr.querySelector('[data-testid="bp-re-carry"]'); const k = ((tr.querySelector('[data-testid^="bp-re-St-"]') || {}).dataset || {}).reKind || ''; return { bp: (c.innerText || '').replace(/\s+/g, ''), pl: i ? i.value : '', mark: m ? m.innerText : (k === 'pl' ? '脈だけ再検' : k === 'bp' ? '血圧だけ再検' : '') }; }, pid); // trial730: 欄の下の行は無くなり、印は「再」のボタンの data-re-kind
const saved = (pid) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const rs = (d.ticketRecords || []).filter(x => String(x.patientId) === String(pid)); const r = rs.filter(x => Array.isArray(x.bpRe) && x.bpRe.length).pop() || {}; return { up: String(r.bpUpSt_AM || ''), dn: String(r.bpDnSt_AM || ''), pl: String(r.plSt_AM || ''), n: rs.length, withRe: rs.filter(x => Array.isArray(x.bpRe) && x.bpRe.length).length, keys: Object.keys(rs[rs.length - 1] || {}).filter(k => /bp|pl/i.test(k)).join(',') }; }, pid); // ★ 1211b: 欄は空でも、保存の値は前の回のまま
const first = async (pid) => { await bp(pid).click(); await page.waitForTimeout(250); await press(['1', '5', '0', '/', '9', '0', 'OK']); await pl(pid).click(); await page.waitForTimeout(250); await press(['8', '8', 'OK']); await page.waitForTimeout(400); await page.locator(`[data-testid="bp-re-St-${pid}"]`).click(); await page.waitForTimeout(800); { const g = page.locator('[data-testid="bp-re-go"]'); if (await g.count()) { await g.click(); await page.waitForTimeout(500); } } /* trial730: 「再」は小窓 → 「再検する」 */ };
if (pids.length === 3) {
  const [A, B, C] = pids;
  // ① 血圧 → 脈
  await first(A);
  await bp(A).click(); await page.waitForTimeout(250); await press(['1', '2', '8', '/', '7', '6', 'OK']); await page.waitForTimeout(400);
  let v = await read(A); ok(v.pl === '' && v.mark === '血圧だけ再検', `① 血圧だけ入れると、脈の欄は空のまま・「血圧だけ再検」(1211b) (脈${v.pl} / ${v.mark})`);
  await pl(A).click(); await page.waitForTimeout(250); await press(['7', '2', 'OK']); await page.waitForTimeout(400);
  v = await read(A); ok(v.pl === '72', `① つづけて脈を打つと 72(後ろに続かない) (脈${v.pl})`); ok(/^128\/76/.test(v.bp) && v.mark === '', `① 血圧は 128/76・印は消える (${v.bp.slice(0, 12)} / ${v.mark || 'なし'})`);
  // ② 脈 → 血圧
  await first(B);
  await pl(B).click(); await page.waitForTimeout(250); await press(['7', '2', 'OK']); await page.waitForTimeout(400);
  v = await read(B); ok(!/\d/.test(v.bp) && v.mark === '脈だけ再検', `② 脈だけ入れると、血圧の欄は空のまま・「脈だけ再検」(1211b) (${v.bp.slice(0, 12)} / ${v.mark})`);
  await bp(B).click(); await page.waitForTimeout(250); await press(['1', '2', '8', '/', '7', '6', 'OK']); await page.waitForTimeout(400);
  v = await read(B); ok(/^128\/76(?!\d)/.test(v.bp), `② つづけて血圧を打つと 128/76(後ろに続かない) (${v.bp.slice(0, 14)})`); ok(v.pl === '72' && v.mark === '', `② 脈は 72・印は消える (脈${v.pl} / ${v.mark || 'なし'})`);
  // ③ 自動で入った欄を開いて、何も打たずに確定
  await first(C);
  await bp(C).click(); await page.waitForTimeout(250); await press(['1', '3', '0', '/', '8', '0', 'OK']); await page.waitForTimeout(400);
  await pl(C).click(); await page.waitForTimeout(250); await press(['OK']); await page.waitForTimeout(400);
  v = await read(C); ok(v.pl === '' && v.mark === '血圧だけ再検', `③ 空の欄を開いて何も打たずに確定 → 空のまま・印も残る (脈${v.pl} / ${v.mark})`);
  // ④ ふつうの欄は今までどおり(A の脈 72 を開いて 1 字消して 5 → 75)
  await pl(A).click(); await page.waitForTimeout(250); await press(['BS', '5', 'OK']); await page.waitForTimeout(400);
  v = await read(A); ok(v.pl === '75', `④ 自分で入れた値の欄は今までどおり続きから直せる (脈${v.pl})`);
  await page.waitForTimeout(3500);
  await go();
  const a = await read(A), b2 = await read(B), c = await read(C);
  ok(a.pl === '75' && /^128\/76/.test(a.bp), `⑤ 再読み込み後 ① の方 (${a.bp.slice(0, 8)} 脈${a.pl})`);
  ok(b2.pl === '72' && /^128\/76(?!\d)/.test(b2.bp), `⑤ 再読み込み後 ② の方 (${b2.bp.slice(0, 8)} 脈${b2.pl})`);
  ok(c.pl === '' && /^130\/80/.test(c.bp) && c.mark === '血圧だけ再検', `⑤ 再読み込み後 ③ の方: 脈の欄は空・印 (${c.bp.slice(0, 8)} 脈${c.pl} / ${c.mark})`);
  const sc = await saved(C); ok(sc.pl === '88' && sc.up === '130', `⑤ ③ の方の保存の値は、脈が前の回の 88 のまま(分析・提供票などは今までどおり読める) (${sc.up}/${sc.dn} 脈${sc.pl} n=${sc.n} re=${sc.withRe} ${sc.keys})`);
}
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
