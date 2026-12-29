// 2026-12-29 trial853(本部の要望): 欠席・振替の小窓の「誰からの連絡か」を 必ず選ぶ(選ぶまで 確定のボタンは押せない)
//   G 月間スケジュールの欠席 / H 月間スケジュールの振替 / I 送迎表の振替 / J 提供記録入力の欠席 … 選ぶ前は押せない・「必須」の印・知らせ・選ぶと押せる・「その他」は書くまで押せない
//   (元は chk_1208from2 の流れ。保存の中身の確かめも そのまま残す)
//   K 部品: 申し送りの「誰から」は 今までどおり 選ばなくてよい
//   実行: node scripts/chk_1229fromreq.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const RES = 'tsumugi_resume_view';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
const base = new Date(); while (base.getDay() === 0) base.setDate(base.getDate() + 1);
const iso = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`; const label = `${base.getMonth() + 1}月${base.getDate()}日`; const mk = iso.slice(0, 7); const dn = base.getDate(); const dow = base.getDay();
const go = async (view, ampm, extra = {}) => { await page.evaluate(([v, a, ex, d, K]) => sessionStorage.setItem(K, JSON.stringify({ view: v, pid: null, date: d, ampm: a, t: Date.now(), ...ex })), [view, ampm, extra, iso, RES]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1800); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 600 }).catch(() => {}); };
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const faxOf = async (pid) => { const d = await data(); return (d.faxDataStore || {})[`${iso}_${pid}`] || null; };
const recOf = async (pid) => { const d = await data(); return (d.ticketRecords || []).filter(x => String(x.patientId) === String(pid) && x.date === label); };
// 準備: 午前の方 3 人に ご家族・ケアマネ の名前(検査用)を入れ、休み連絡の控えを空に
const pids = await page.evaluate(([dow, label, mk, dn]) => {
  const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.faxDataStore = {}; d.holidays = [];
  const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate && (x.scheduleAmPm || [])[dow] === 'AM' && !(d.ticketRecords || []).some(t => t.patientId === x.id && t.date === label && t.status !== '出席') && !Object.keys(((d.monthlyShifts || {})[mk] || {})[x.id] || {}).some(k => k.startsWith(`${dn}_`))).slice(0, 4);
  ps.forEach((p, i) => { p.familyName = `検査 家族${i}`; p.familyLastName = '検査'; p.familyFirstName = `家族${i}`; p.familyRelation = '長女'; p.emergencyContacts = []; p.cmName = '検査 ケアマネ'; p.pauseHistory = []; });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); return ps.map(p => String(p.id));
}, [dow, label, mk, dn]);
r.g0_threePatients = pids.length === 4; const [p1, p2, p3, p4] = pids;
const openMaster = async (pid) => { await go('master', 'AM'); const d = await data(); const nm = ((d.patients || []).find(x => String(x.id) === String(pid)) || {}).name; await page.locator('button:visible').filter({ hasText: new RegExp('^' + nm) }).first().click(); await page.waitForTimeout(1200); await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click({ timeout: 4000 }).catch(() => console.log('tab not found')); await page.waitForTimeout(800); await page.getByTestId(`ms-cell-${dn}-AM`).scrollIntoViewIfNeeded().catch(() => {}); };
const cellClick = async (ap) => { await page.getByTestId(`ms-cell-${dn}-${ap}`).click(); await page.waitForTimeout(400); };
const optsOf = (tid) => page.getByTestId(tid).locator('option').evaluateAll(els => els.map(e => e.textContent));

// ---- G) 月間スケジュール: 欠席 + 誰から ----
await openMaster(p1); await cellClick('AM');
await page.locator('button:visible', { hasText: /^欠席$/ }).first().click(); await page.waitForTimeout(500);
r.g1_pickShown = (await page.getByTestId('ms-abs-from').count()) === 1;
r.q_g1_disabled = await page.getByTestId('ms-abs-ok').isDisabled(); r.q_g2_badge = (await page.getByTestId('ms-abs-from-req').innerText()).trim() === '必須'; r.q_g3_need = /誰からの連絡かを選んでください/.test(await page.getByTestId('ms-abs-from-need').innerText()); r.q_g4_firstOpt = (await optsOf('ms-abs-from'))[0] === '（選んでください）';
{ const before = JSON.stringify(await recOf(p1)); await page.getByTestId('ms-abs-ok').click({ force: true, timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); r.q_g5_forceClickNoSave = JSON.stringify(await recOf(p1)) === before && (await page.getByTestId('ms-abs-from').count()) === 1; }
{ const o = await optsOf('ms-abs-from'); console.log('G opts', JSON.stringify(o)); r.g2_options = o.includes('ご本人') && o.some(x => /^ご家族（長女 検査 家族0）$/.test(x)) && o.some(x => /^ケアマネジャー（検査 ケアマネ）$/.test(x)) && o.some(x => /その他/.test(x)); }
await page.getByTestId('ms-abs-from').selectOption('ご家族（長女 検査 家族0）'); await page.waitForTimeout(200);
r.q_g6_enabled = !(await page.getByTestId('ms-abs-ok').isDisabled()) && (await page.getByTestId('ms-abs-from-need').count()) === 0;
await page.locator('button:visible', { hasText: /^体調不良$/ }).first().click().catch(() => {}); await page.waitForTimeout(150);
await page.locator('button:visible', { hasText: /^保存して反映$/ }).first().click(); await page.waitForTimeout(1500);
{ const f = await faxOf(p1), rs = await recOf(p1); console.log('G fax', JSON.stringify(f), JSON.stringify(rs.map(x => ({ s: x.status, t: x.tokki })))); r.g3_fromPreSaved = !!f && f.fromPre === 'ご家族（長女 検査 家族0）'; r.g4_recordAbsent = rs.length === 1 && rs[0].status === '欠席'; r.g5_notEdited = !!f && f.reporter === undefined && !f.reason && !f.status; }
// 欠席を取り消してから もう一度 欠席 → 初めから入っている → その他(自由に入力)に直す
await openMaster(p1); await cellClick('AM');
await page.locator('button:visible', { hasText: /^取り消し$/ }).first().click(); await page.waitForTimeout(600);
await page.locator('button:visible', { hasText: /「出席」に戻す/ }).first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(1200);
await openMaster(p1); await cellClick('AM');
await page.locator('button:visible', { hasText: /^欠席$/ }).first().click(); await page.waitForTimeout(500);
if (await page.getByTestId('ms-abs-from').count()) {
  r.g6_prefilled = (await page.getByTestId('ms-abs-from').inputValue()) === 'ご家族（長女 検査 家族0）';
  await page.getByTestId('ms-abs-from').selectOption({ index: (await optsOf('ms-abs-from')).length - 1 }); await page.waitForTimeout(200); r.q_g7_otherEmptyDisabled = await page.getByTestId('ms-abs-ok').isDisabled() && /書いてください/.test(await page.getByTestId('ms-abs-from-need').innerText());
  await page.getByTestId('ms-abs-from-other').fill('近所の方'); await page.waitForTimeout(150); r.q_g8_otherFilledEnabled = !(await page.getByTestId('ms-abs-ok').isDisabled());
  await page.locator('button:visible', { hasText: /^保存して反映$/ }).first().click(); await page.waitForTimeout(1500);
  const f = await faxOf(p1); console.log('G2 fax', JSON.stringify(f)); r.g7_otherSaved = !!f && f.fromPre === '近所の方';
} else { console.log('G reopen: 欠席 dialog not shown'); r.g6_prefilled = false; r.g7_otherSaved = false; }

// ---- H) 月間スケジュール: 振替(同じ日の午後へ)+ 誰から ----
await openMaster(p2); await cellClick('AM'); await page.locator('button:visible', { hasText: /^振替$/ }).first().click(); await page.waitForTimeout(500);
r.h1_pickShown = (await page.getByTestId('ms-furi-from').count()) === 1;
await page.getByTestId('ms-furi-sameday').click(); await page.waitForTimeout(200); r.q_h1_disabledAfterDay = await page.getByTestId('ms-furi-ok').isDisabled() && (await page.getByTestId('ms-furi-from-need').count()) === 1;
await page.locator('input[placeholder^="例: 発熱"]:visible').first().fill('通院');
await page.getByTestId('ms-furi-from').selectOption('ケアマネジャー（検査 ケアマネ）'); await page.waitForTimeout(200); r.q_h2_enabled = !(await page.getByTestId('ms-furi-ok').isDisabled());
await page.locator('button:visible', { hasText: /^確定$/ }).last().click(); await page.waitForTimeout(1500);
{ const f = await faxOf(p2), rs = await recOf(p2); console.log('H fax', JSON.stringify(f), JSON.stringify(rs.map(x => ({ s: x.status, fa: x.furikaeAmpm })))); r.h2_fromPreSaved = !!f && f.fromPre === 'ケアマネジャー（検査 ケアマネ）'; r.h3_recordFurikae = rs.length === 1 && rs[0].status === '振替'; }

// ---- I) 送迎表: 午前 → 午後へ動かす + 誰から ----
await go('transport', 'AM');
const drag = async (pid, fromSl, toSl) => {
  const d0 = await data(); const nm = ((d0.patients || []).find(x => String(x.id) === String(pid)) || {}).name;
  const row = page.locator(`[data-tpdrop="un"][data-tpiso="${iso}"][data-tpslot="${fromSl}"] span.select-none`, { hasText: nm }).first();
  const zone = page.locator(`[data-tpdrop="un"][data-tpiso="${iso}"][data-tpslot="${toSl}"]`).first();
  if (!(await row.count()) || !(await zone.count())) { console.log('drag target missing', await row.count(), await zone.count()); return false; }
  await row.scrollIntoViewIfNeeded(); const a = await row.boundingBox(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.waitForTimeout(700);
  await zone.scrollIntoViewIfNeeded().catch(() => {}); const z = await zone.boundingBox(); await page.mouse.move(z.x + z.width / 2, z.y + Math.min(z.height - 4, 12), { steps: 8 }); await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(600); return true; };
r.i1_drag = await drag(p3, 'AM', 'PM');
if (r.i1_drag) {
  r.i2_pickShown = (await page.getByTestId('tp-furi-from').count()) === 1; r.q_i1_disabled = await page.getByTestId('tp-furi-ok').isDisabled() && (await page.getByTestId('tp-furi-from-need').count()) === 1;
  await page.locator('input[placeholder="例: 通院のため"]:visible').first().fill('通院').catch(() => {});
  if (r.i2_pickShown) await page.getByTestId('tp-furi-from').selectOption('ご本人');
  await page.waitForTimeout(200); r.q_i2_enabled = !(await page.getByTestId('tp-furi-ok').isDisabled());
  await page.locator('button:visible', { hasText: /^振替を登録$/ }).first().click(); await page.waitForTimeout(1500);
  const f = await faxOf(p3), rs = await recOf(p3); console.log('I fax', JSON.stringify(f), JSON.stringify(rs.map(x => ({ s: x.status, fa: x.furikaeAmpm }))));
  r.i3_fromPreSaved = !!f && f.fromPre === 'ご本人'; r.i4_recordFurikae = rs.length === 1 && rs[0].status === '振替';
}
// ---- J) 提供記録入力: 欠席 ----
await go('record', 'AM');
{ const sel = page.locator(`tr[data-rv-pid="${p4}"] select`).first(); r.j0_row = (await sel.count()) === 1;
  if (r.j0_row) { await sel.selectOption('欠席'); await page.waitForTimeout(400);
    r.q_j1_disabled = await page.getByTestId('rv-status-ok').isDisabled() && (await page.getByTestId('rv-abs-from-need').count()) === 1 && (await page.getByTestId('rv-abs-from-req').count()) === 1;
    await page.getByTestId('rv-abs-from').selectOption('ご本人'); await page.waitForTimeout(200);
    r.q_j2_enabled = !(await page.getByTestId('rv-status-ok').isDisabled());
    await page.locator('button', { hasText: /^体調不良$/ }).first().click(); await page.waitForTimeout(150);
    await page.getByTestId('rv-status-ok').click(); await page.waitForTimeout(1500);
    const f = await faxOf(p4), rs = await recOf(p4); r.q_j3_saved = !!f && f.fromPre === 'ご本人' && rs.length === 1 && rs[0].status === '欠席';
    if (!r.q_j3_saved) console.log('J', JSON.stringify(f), JSON.stringify(rs.map(x => x.status)));
    // 休業・休止は 選ばなくてよい(欄が出ない)
    await sel.selectOption('休業').catch(() => {}); await page.waitForTimeout(400);
    if (await page.getByTestId('rv-status-ok').count()) { r.q_j4_kyugyoNotRequired = !(await page.getByTestId('rv-status-ok').isDisabled()) && (await page.getByTestId('rv-abs-from').count()) === 0; await page.locator('button:visible', { hasText: /^キャンセル$/ }).first().click().catch(() => {}); await page.waitForTimeout(300); }
  } }
// ---- K) 申し送りの「誰から」は 必須にしていない ----
{ const src = await (await page.request.get(`http://localhost:${PORT}/`)).text(); const m = src.match(/assets\/index-[^"']+\.js/); const js = m ? await (await page.request.get(`http://localhost:${PORT}/${m[0]}`)).text() : '';
  r.q_k1_memoOptional = js.includes('（選ばない）') && js.includes('（選んでください）'); }
r.z_noPageError = errs.length === 0;
const bad = Object.entries(r).filter(([, v]) => v !== true);
console.log(JSON.stringify(r, null, 1)); console.log(bad.length ? `NG ${bad.map(x => x[0]).join(',')}` : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad.length ? 1 : 0);
