// 2026-12-03 1203e ユーザー「再検査で脈だけ(血圧だけ)入れると、提供記録の血圧が空・提供票は1回目が出たり空だったり。脈だけ再検などがパッと見で分かるように」
//   見本の 1 人を毎日午後の利用に。前の日と今日の記録を「1 回目を控えて欄を空にしたあと、脈だけ入れた」形にする
//   ① 起動すると 前の日の記録の血圧に 1 回目の値が入り、控えに「脈だけ再検」の印・まとめの値もそろう
//   ② 今日の提供記録入力(午後)の開始の血圧に 1 回目の値が出て、「脈だけ再検」と出る
//   ③ 提供票: 開始の欄は 1 回目(108/68 脈91)・再検の欄に「②時刻 脈82」(2026-12-04 trial689・trial690 で短く・本部「2回目は再検の欄に、脈だけなら2回目 脈」)
//   実行: node chk/chk_1203bpcarry.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4173';
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); fails++; });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const t = new Date(); const d3 = new Date(t.getFullYear(), t.getMonth(), t.getDate() - (t.getDate() > 1 ? 1 : 3)); // 提供票は今月だけ出すので、きのう(1 日なら 前の日・③は先月になる)
const P = await page.evaluate(({ y3, m3, dd3 }) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const p = d.patients.find(x => x.status === '利用中' && !x.endDate);
  p.scheduleAmPm = ['PM', 'PM', 'PM', 'PM', 'PM', 'PM', 'PM']; p.scheduleChangeHistory = []; p.pauseHistory = []; p.startDate = '2025-01-01'; d.holidays = []; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [] };
  const rec = (y, m, dd, id, up, dn, pl1, pl2) => ({ id, patientId: p.id, name: p.name, kana: p.kana || '', date: `${m}月${dd}日`, year: y, status: '出席', temp_PM: '36.4', bpUpSt_PM: '', bpDnSt_PM: '', plSt_PM: pl2, bpUpSt: '', bpDnSt: '', plSt: pl2, exercises: {}, tokki: '', bpRe: [{ phase: 'St', ampm: 'PM', n: 1, up, dn, pl: pl1, time: '13:40', at: `${id}#x` }], _savedAt: 1 });
  d.ticketRecords = (d.ticketRecords || []).filter(r => r.patientId !== p.id);
  d.ticketRecords.push(rec(y3, m3, dd3, 'tr_bpc_past', '108', '68', '91', '82'));
  d.ticketRecords.push(rec(t.getFullYear(), t.getMonth() + 1, t.getDate(), 'tr_bpc_today', '101', '62', '93', '81'));
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { id: p.id, name: p.name };
}, { y3: d3.getFullYear(), m3: d3.getMonth() + 1, dd3: d3.getDate() });
await page.evaluate((pid) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, t: Date.now(), ampm: 'PM' })), P.id);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const past = await page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).ticketRecords || []).find(r => r.id === 'tr_bpc_past'));
ok(past && past.bpUpSt_PM === '108' && past.bpDnSt_PM === '68' && past.plSt_PM === '82', `① 前の日の記録の血圧に 1 回目の値 (${past && past.bpUpSt_PM}/${past && past.bpDnSt_PM} 脈${past && past.plSt_PM})`);
ok(past && past.bpUpSt === '108' && past.plSt === '82', `① まとめの値もそろう (${past && past.bpUpSt} 脈${past && past.plSt})`);
ok(past && past.bpRe && past.bpRe[0].carry === 'bp', '① 控えに「脈だけ再検」の印');
const cell = await page.getByTestId(`bp-cell-${P.id}-bpSt_combo_PM`).innerText().catch(() => '');
ok(!/\d/.test(cell), `② 今日の開始の血圧の欄は空のまま(1211b: 測り直していない方は欄に出さない) (${cell.replace(/\n/g, ' ')})`);
const lbl = await (async () => { const t = await page.locator('[data-testid="bp-re-carry"]').first().innerText().catch(() => ''); if (t) return t; const k = await page.locator(`[data-testid="bp-re-St-${P.id}"]`).first().getAttribute('data-re-kind').catch(() => ''); return k === 'pl' ? '脈だけ再検' : k === 'bp' ? '血圧だけ再検' : ''; })(); // trial730: 印は「再」のボタンの data-re-kind
ok(lbl === '脈だけ再検', `② 「脈だけ再検」と出る (${lbl})`);
// ④ 入力の流れ: 今日の記録を 120/70 脈80 にして「再検」→ 脈だけ 79 を打つ → 血圧は 120/70 のまま・「脈だけ再検」
await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings.keypadDisabled = true; const r = d.ticketRecords.find(x => x.id === 'tr_bpc_today'); Object.assign(r, { bpUpSt_PM: '120', bpDnSt_PM: '70', plSt_PM: '80', bpUpSt: '120', bpDnSt: '70', plSt: '80', bpRe: [], _savedAt: Date.now() }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, t: Date.now(), ampm: 'PM' })); }, P.id);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
await page.locator(`[data-testid="bp-re-St-${P.id}"]:visible`).first().click(); await page.waitForTimeout(500); { const g = page.locator('[data-testid="bp-re-go"]'); if (await g.count()) { await g.click(); await page.waitForTimeout(500); } } /* trial730: 「再」は小窓 → 「再検する」 */
const plIn = page.locator(`tr[data-rv-pid="${P.id}"] input[inputmode="numeric"]`).first();
await plIn.fill('79'); await page.waitForTimeout(600);
const cell2 = await page.locator(`tr[data-rv-pid="${P.id}"]`).first().evaluate(tr => { const c = tr.querySelector('[data-testid$="bpSt_combo_PM"]'); return c ? (c.innerText + ' ' + [...c.querySelectorAll('input')].map(i => i.value).join('/')) : [...tr.querySelectorAll('input')].map(i => i.value).join(' '); }).catch(() => '');
const lbl2 = await (async () => { const t = await page.locator('[data-testid="bp-re-carry"]').first().innerText().catch(() => ''); if (t) return t; const k = await page.locator(`[data-testid="bp-re-St-${P.id}"]`).first().getAttribute('data-re-kind').catch(() => ''); return k === 'pl' ? '脈だけ再検' : k === 'bp' ? '血圧だけ再検' : ''; })();
ok(!/120/.test(cell2) && /79/.test(cell2) && lbl2 === '脈だけ再検', `④ 再検のあと脈だけ打つと、血圧の欄は空のまま・「脈だけ再検」(1211b) (${cell2.replace(/\n/g, ' ')} / ${lbl2})`);
// ③ 提供票
await page.evaluate((pid) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'ticket', pid, t: Date.now() })), P.id);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button', { hasText: 'あとで' }).click({ timeout: 300 }).catch(() => {});
const body = await page.locator('body').innerText();
ok(/108\/68\s*\(91\)/.test(body), '③ 提供票の開始の欄は 1 回目 108/68(91)');
ok(/②[^\n]*脈82/.test(body) && !/②[^\n]*108\/68/.test(body), '③ 提供票の再検の欄に「② … 脈82」(血圧は書かない・2026-12-04 trial690 短く)');
await b.close(); console.log(fails ? `FAIL ${fails}` : 'ALL PASS'); process.exit(fails ? 1 : 0);
