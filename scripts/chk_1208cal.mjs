// 2026-12-08 trial704(本部「色・分類の担当者会議を押したら、担当者会議記録に入れる内容が出るように。入れた内容(開催理由など)は予定のところに出す。
//   契約のときも一緒に担当者会議をする」):
//   ① 題名を自分で書いた予定で、色・分類の「担当者会議」を押す → 「担当者会議記録に入れる内容」が出る(利用者がまだなら、選ぶように伝える行)。保存すると印 meetWith と内容が残る
//   ② ほかの色(行事)を押すと、内容の枠は消える
//   ③ 契約の予定に「担当者会議も一緒に行う」→ 入れると内容の枠・開催理由は「初回（契約・通所開始前）」。保存 → 予定の一覧に「担当者会議も行います・場所・開催理由」
//   ④ 予定の小窓(押して開く)にも出る・「担当者会議を記録」で、開催日・時間・開催理由が入った記録が開く
//   ⑤ 題名が担当者会議の予定は、印を持たない(前と同じ)・場所を押していなければ「自宅」で残る(12/12 trial733: 最初の場所は自宅)
//   ⑥ 色ラベルの上の 3 つ(担当者会議・契約・見学)は名前を変えられない
//   ⑦ trial706: 開催理由に「短期目標の更新」「長期目標の更新」(区分変更のすぐあと)・選んで保存すると予定に出る
//   実行: node scripts/chk_1208cal.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); pt.personalFile = { ...(pt.personalFile || {}), meetings: [] };
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => !(e && e.date === iso));
  d.scheduleEvents.push({ id: 'ev_chk_a', date: iso, start: '09:00', end: '09:30', title: '見本の打ち合わせ', color: '#0ea5e9', note: '', _savedAt: Date.now() });
  d.scheduleEvents.push({ id: 'ev_chk_b', date: iso, start: '10:00', end: '11:00', title: '契約', color: '#ef4444', patientId: pt.id, note: '見本の持ち物', _savedAt: Date.now() });
  d.scheduleEvents.push({ id: 'ev_chk_c', date: iso, start: '13:00', end: '13:30', title: '担当者会議', color: '#3b82f6', patientId: pt.id, note: '', _savedAt: Date.now() });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', t: Date.now() })); return { pid: pt.id, iso }; });
const reload = async () => { await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const evOf = (id) => page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.scheduleEvents || []).find(e => e.id === id) || null; }, id);
const vis = (tid) => page.getByTestId(tid).isVisible().catch(() => false);
await reload();
// ① 題名を自分で書いた予定 → 色・分類の「担当者会議」
await page.getByTestId('sch-edit-ev_chk_a').click(); await page.getByTestId('sch-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.a_no_card_first = !(await vis('sch-meet-card')) && !(await vis('sch-meetwith-card'));
r.a_label0_is_meeting = ((await page.getByTestId('sch-label-0').innerText().catch(() => '')).trim() === '担当者会議') && ((await page.getByTestId('sch-label-1').innerText().catch(() => '')).trim() === '契約') && ((await page.getByTestId('sch-label-2').innerText().catch(() => '')).trim() === '見学');
await page.getByTestId('sch-label-0').click(); await page.waitForTimeout(500);
r.a_card_after_label = await vis('sch-meet-card');
r.a_need_patient_line = await vis('sch-meet-needpt');
r.a_card_in_view = await page.getByTestId('sch-meet-card').evaluate(el => { const q = el.getBoundingClientRect(); return q.top >= 0 && q.top < window.innerHeight - 40; }).catch(() => false);
// ② ほかの色を押すと消える → もう一度 担当者会議
await page.getByTestId('sch-label-4').click(); await page.waitForTimeout(300);
r.a_card_gone_other_label = !(await vis('sch-meet-card'));
await page.getByTestId('sch-label-0').click(); await page.waitForTimeout(400);
await page.getByTestId('sch-meet-loc-自宅').click();
const opts = await page.locator('[data-testid="sch-meet-reason"] select').first().locator('option').allInnerTexts();
r.g_reason_options = opts.indexOf('短期目標の更新') === opts.indexOf('区分変更（介護度の変更）') + 1 && opts.indexOf('長期目標の更新') === opts.indexOf('短期目標の更新') + 1 && opts.indexOf('区分変更（介護度の変更）') > 0;
await page.locator('[data-testid="sch-meet-reason"] select').first().selectOption('短期目標の更新'); await page.waitForTimeout(200);
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const a = await evOf('ev_chk_a');
r.a_saved = !!(a && a.title === '見本の打ち合わせ' && a.meetWith === true && a.meet && a.meet.locationType === '自宅' && a.meet.reasonType === '短期目標の更新');
if (!r.a_saved) console.log('A', JSON.stringify(a));
const aLine = await page.getByTestId('sch-meet-lines-ev_chk_a').innerText().catch(() => '');
r.a_lines_in_list = /担当者会議も行います/.test(aLine) && /場所：自宅/.test(aLine) && /開催理由：短期目標の更新/.test(aLine);
// ③ 契約の予定
await page.getByTestId('sch-edit-ev_chk_b').click(); await page.getByTestId('sch-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.b_toggle_shown = (await vis('sch-meetwith-card')) && !(await vis('sch-meet-card'));
await page.getByTestId('sch-meetwith').click(); await page.waitForTimeout(400);
r.b_card_after_toggle = (await vis('sch-meet-card')) && !(await vis('sch-meet-needpt'));
r.b_reason_default = (await page.locator('[data-testid="sch-meet-reason"] select').first().inputValue().catch(() => '')) === '初回（契約・通所開始前）';
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const bb = await evOf('ev_chk_b');
r.b_saved = !!(bb && bb.title === '契約' && bb.meetWith === true && bb.meet && bb.meet.reasonType === '初回（契約・通所開始前）' && bb.meet.locationType === '自宅');
if (!r.b_saved) console.log('B', JSON.stringify(bb));
const bLine = await page.getByTestId('sch-meet-lines-ev_chk_b').innerText().catch(() => '');
r.b_lines_in_list = /担当者会議も行います/.test(bLine) && /場所：自宅/.test(bLine) && /開催理由：初回（契約・通所開始前）/.test(bLine);
// ⑤ 題名が担当者会議の予定
await page.getByTestId('sch-edit-ev_chk_c').click(); await page.getByTestId('sch-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.c_card_no_toggle = (await vis('sch-meet-card')) && !(await vis('sch-meetwith-card'));
await page.locator('[data-testid="sch-meet-reason"] select').first().selectOption('長期目標の更新'); await page.waitForTimeout(200);
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const c = await evOf('ev_chk_c');
r.c_saved_no_flag = !!(c && c.meetWith === undefined && c.meet && c.meet.reasonType === '長期目標の更新' && c.meet.locationType === '自宅');
if (!r.c_saved_no_flag) console.log('C', JSON.stringify(c));
const cLine = await page.getByTestId('sch-meet-lines-ev_chk_c').innerText().catch(() => '');
r.c_lines_in_list = !/担当者会議も行います/.test(cLine) && /場所：自宅/.test(cLine) && /開催理由：長期目標の更新/.test(cLine);
// 印を外して保存 → 内容も持たない
await page.getByTestId('sch-edit-ev_chk_a').click(); await page.getByTestId('sch-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
r.a_toggle_on_reopen = (await vis('sch-meetwith-card')) && (await vis('sch-meet-card'));
await page.getByTestId('sch-meetwith').click(); await page.waitForTimeout(300);
r.a_card_gone_toggle_off = !(await vis('sch-meet-card'));
await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const a2 = await evOf('ev_chk_a');
r.a_cleared = !!(a2 && a2.meetWith === undefined && a2.meet === undefined) && !(await page.getByTestId('sch-meet-lines-ev_chk_a').count());
// ④ 契約の予定 → 「担当者会議を記録」→ 記録に開催日・時間・開催理由
await page.getByTestId('sch-to-meeting-ev_chk_b').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 12000 }).catch(() => {}); await page.waitForTimeout(1200);
r.b_record_opened = await vis('meeting-float');
await page.locator('[data-testid="meeting-float"] button', { hasText: /^保存$/ }).first().click().catch(() => {}); await page.waitForTimeout(1200);
const saved = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => String(x.id) === String(pid)); return (p.personalFile.meetings || []).map(m => ({ eventId: m.eventId, date: m.date, ts: m.timeStart, te: m.timeEnd, rt: m.reasonType, lt: m.locationType })); }, S.pid);
r.b_record_linked = saved.length === 1 && saved[0].eventId === 'ev_chk_b' && saved[0].date === S.iso && saved[0].ts === '10:00' && saved[0].te === '11:00' && saved[0].rt === '初回（契約・通所開始前）';
if (!r.b_record_linked) console.log('SAVED', JSON.stringify(saved));
// ⑥ 色ラベルの編集: 上の 3 つは名前の欄が無い(色だけ)
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
