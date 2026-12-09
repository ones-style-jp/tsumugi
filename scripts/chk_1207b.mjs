// 2026-12-07 trial702(本部が電波なしで担当者会議をしてみての直し):
//   ① 会議の控えで既往歴・留意点を直して保存 → もう一度(内容だけ直して)保存しても、端末の控え(tsuMeetQ)に既往歴・留意点が残る
//   ② 写真・書類: 入れる所の既定は「介護保険証」・今の介護度が選ばれている・要介護度と期間を選んで撮る → 一覧に 基本情報の「介護保険証」と内容
//   ③ 向きの確認に「微調整」(＋で 0.5 度ずつ)
//   ④ カレンダーの担当者会議の予定(場所・開催理由つき)→「担当者会議を記録」→ 開催日・時間・場所・開催理由が入った記録が開く
//   ⑤ 個人ファイルの担当者会議記録に、記録の無い予定が出る → 保存すると消える(記録と結び付く)
//   ⑥ 予定の入力画面に「担当者会議記録に入れる内容」(担当者会議の予定だけ)
//   実行: node scripts/chk_1207b.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const PIN = '135792';
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const t = new Date(); const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const pt = (d.patients || []).find(x => x.status === '利用中' && !x.endDate); pt.careLevel = '要介護1'; pt.careLevelFrom = '2025-12-01'; pt.careLevelTo = '2026-11-30'; pt.kiou = '見本の既往歴'; pt.ryui = '見本の留意点'; pt.personalFile = { ...(pt.personalFile || {}), meetings: [] };
  d.scheduleEvents = (d.scheduleEvents || []).filter(e => !(e && /担当者会議/.test(e.title || '')));
  d.scheduleEvents.push({ id: 'ev_chk_meet', date: iso, start: '14:15', end: '15:00', title: '担当者会議', color: '#3b82f6', patientId: pt.id, note: '見本の備考', meet: { locationType: 'その他', locationOther: '見本の公民館', reasonType: '介護認定の更新', reasonNote: '見本の補足', careBefore: '要介護1', careAfter: '要介護2' }, _savedAt: Date.now() });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0');
  sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid: pt.id, t: Date.now() })); return { pid: pt.id, iso }; });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
// 会議の準備
await page.getByTestId('dash-meet-prep').first().click(); await page.waitForTimeout(600);
await page.getByTestId('meet-prep-pin').fill(PIN); await page.getByTestId('meet-prep-pin2').fill(PIN); await page.getByTestId('meet-prep-go').click();
await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => {}); await page.getByTestId('meet-prep-close').click(); await page.waitForTimeout(300);
await page.evaluate(() => window.dispatchEvent(new CustomEvent('tsumugi-meet-pack-open'))); await page.getByTestId('meet-pack-pin').waitFor({ timeout: 8000 }); await page.waitForTimeout(400);
await page.getByTestId('meet-pack-pin-input').fill(PIN); await page.getByTestId('meet-pack-unlock').click(); await page.getByTestId('meet-pack-view').waitFor({ timeout: 15000 }); await page.waitForTimeout(1200);
// ① 新しい記録: 予定があるので時間・場所・開催理由も入る
await page.getByTestId('meet-pack-tab-meet').click(); await page.waitForTimeout(300); await page.getByTestId('meet-pack-new').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 8000 }); await page.waitForTimeout(800);
r.pack_new_prefill = (await page.locator('[data-testid="meeting-float"] input[aria-label="開始"]').inputValue()) === '14:15' && (await page.locator('[data-testid="meeting-float"] input[placeholder^="場所を入力"]').inputValue()) === '見本の公民館';
await page.getByTestId('meet-kiou').fill('見本の既往歴（直した）'); await page.getByTestId('meet-ryui').fill('見本の留意点（直した）');
const saveBtn = page.locator('[data-testid="meeting-float"] button', { hasText: /^保存$/ }).first();
await saveBtn.click(); await page.waitForTimeout(1200);
await page.getByTestId('meet-content').fill('見本の内容 2 回目'); await saveBtn.click(); await page.waitForTimeout(1500);
const q = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('tsuMeetQ:')); return k ? JSON.parse(localStorage.getItem(k)) : null; });
r.q_one = Array.isArray(q) && q.length === 1;
r.q_kept_kiou_ryui = !!(q && q[0] && q[0].kiou === '見本の既往歴（直した）' && q[0].ryui === '見本の留意点（直した）');
r.q_meeting_latest = !!(q && q[0] && q[0].m && q[0].m.content === '見本の内容 2 回目' && q[0].m.timeStart === '14:15' && q[0].m.reasonType === '介護認定の更新');
if (!r.q_kept_kiou_ryui) console.log('Q', JSON.stringify(q).slice(0, 300));
await page.getByTestId('meeting-float-close').click().catch(() => {}); await page.waitForTimeout(500);
// ② 写真・書類
await page.getByTestId('meet-pack-tab-photo').click(); await page.waitForTimeout(500);
r.default_insurance = (await page.getByTestId('meet-pack-pcat-docInsurance').getAttribute('aria-pressed')) === 'true' && await page.getByTestId('meet-pack-ins').isVisible();
r.current_level_selected = (await page.getByTestId('meet-pack-cl-要介護1').getAttribute('aria-pressed')) === 'true';
await page.getByTestId('meet-pack-cl-要介護3').click(); await page.getByTestId('meet-pack-clfrom').fill('2026-12-01'); await page.getByTestId('meet-pack-clyr-3').click(); await page.waitForTimeout(200);
r.period_auto = (await page.getByTestId('meet-pack-clto').inputValue()) === '2029-11-30';
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#7fb069'; g.fillRect(0, 0, 320, 200); return c.toDataURL('image/png').split(',')[1]; });
await page.getByTestId('meet-pack-pfile').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
// ③ 微調整
await page.getByTestId('tsu-rotate').waitFor({ timeout: 8000 });
r.fine_visible = await page.getByTestId('tsu-rotate-fine').isVisible();
for (let i = 0; i < 4; i++) await page.getByTestId('tsu-rotate-fine-plus').click();
r.fine_value = (await page.getByTestId('tsu-rotate-finev').innerText()) === '+2°' && (await page.getByTestId('tsu-rotate-img').getAttribute('data-deg')) === '2';
await page.getByTestId('tsu-rotate-right').click(); r.fine_kept_after_90 = (await page.getByTestId('tsu-rotate-img').getAttribute('data-deg')) === '92';
await page.getByTestId('tsu-rotate-left').click();
await page.getByTestId('tsu-rotate-ok').click(); await page.waitForTimeout(2500);
const rowTxt = await page.getByTestId('meet-pack-prow').first().innerText().catch(() => '');
r.row_slot_and_ins = rowTxt.includes('基本情報の「介護保険証」') && rowTxt.includes('要介護3') && rowTxt.includes('2026/12/1') && rowTxt.includes('介護保険証（');
await page.getByTestId('meet-pack-pcat-docBurden').click(); await page.waitForTimeout(200);
r.burden_fields = await page.getByTestId('meet-pack-bur').isVisible();
await page.getByTestId('meet-pack-cbfrom').fill('2026-08-01'); await page.waitForTimeout(200); r.burden_to_auto = (await page.getByTestId('meet-pack-cbto').inputValue()) === '2027-07-31';
await page.getByTestId('meet-pack-pcat-cat_2').click(); await page.waitForTimeout(200); r.other_cat_no_fields = !(await page.getByTestId('meet-pack-ins').count()) && !(await page.getByTestId('meet-pack-bur').count());
await page.getByTestId('meet-pack-close').click(); await page.waitForTimeout(500);
// ④ カレンダー → 担当者会議を記録
await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await page.getByTestId('sch-to-meeting-ev_chk_meet').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 10000 }).catch(() => {}); await page.waitForTimeout(1200);
const F = page.locator('[data-testid="meeting-float"]');
r.cal_date = (await F.locator('input[aria-label="開催日"]').inputValue().catch(() => '')) === S.iso;
r.cal_time = (await F.locator('input[aria-label="開始"]').inputValue().catch(() => '')) === '14:15' && (await F.locator('input[aria-label="終了"]').inputValue().catch(() => '')) === '15:00';
r.cal_place = (await F.locator('input[placeholder^="場所を入力"]').inputValue().catch(() => '')) === '見本の公民館';
r.cal_reason = (await F.locator('[data-testid="meet-who"] ~ div select').first().inputValue().catch(() => '')) === '介護認定の更新' || (await F.locator('select').evaluateAll(els => els.some(e => e.value === '介護認定の更新')));
r.cal_reason_note = (await F.locator('input[placeholder^="補足"]').inputValue().catch(() => '')) === '見本の補足';
// ⑤ 個人ファイルの一覧に予定(記録はまだ)→ 保存すると消える
r.planned_row_before = await page.getByTestId('meet-planned-ev_chk_meet').isVisible().catch(() => false);
await F.locator('button', { hasText: /^保存$/ }).first().click(); await page.waitForTimeout(1500);
await page.getByTestId('meeting-float-close').click().catch(() => {}); await page.waitForTimeout(800);
r.planned_row_gone = !(await page.getByTestId('meet-planned-ev_chk_meet').count());
const saved = await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => String(x.id) === String(pid)); return (p.personalFile.meetings || []).map(m => ({ eventId: m.eventId, date: m.date, ts: m.timeStart, loc: m.location, rt: m.reasonType })); }, S.pid);
r.saved_linked = saved.length === 1 && saved[0].eventId === 'ev_chk_meet' && saved[0].ts === '14:15' && saved[0].loc === '見本の公民館' && saved[0].rt === '介護認定の更新';
if (!r.saved_linked) console.log('SAVED', JSON.stringify(saved));
// もう一度「担当者会議を記録」→ 同じ記録が開く(増えない)
await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await page.getByTestId('sch-to-meeting-ev_chk_meet').click(); await page.getByTestId('meeting-float').waitFor({ timeout: 10000 }).catch(() => {}); await page.waitForTimeout(1000);
await page.locator('[data-testid="meeting-float"] button', { hasText: /^保存$/ }).first().click().catch(() => {}); await page.waitForTimeout(1000); await page.getByTestId('meeting-float-close').click().catch(() => {}); await page.waitForTimeout(600);
r.reopen_same_record = (await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.patients.find(x => String(x.id) === String(pid)).personalFile.meetings || []).length; }, S.pid)) === 1;
// ⑥ 予定の入力画面
await page.evaluate(() => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'schedule', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await page.locator('button', { hasText: /^編集$/ }).first().click(); await page.getByTestId('sch-modal').waitFor({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(500);
r.form_meet_card = await page.getByTestId('sch-meet-card').isVisible().catch(() => false);
r.form_loc_selected = (await page.getByTestId('sch-meet-loc-その他').getAttribute('aria-pressed').catch(() => '')) === 'true' && (await page.getByTestId('sch-meet-locother').inputValue().catch(() => '')) === '見本の公民館';
await page.getByTestId('sch-meet-loc-自宅').click(); await page.getByTestId('sch-modal-save').click(); await page.waitForTimeout(1200);
const ev = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.scheduleEvents || []).find(e => e.id === 'ev_chk_meet'); });
r.form_saved_meet = !!(ev && ev.meet && ev.meet.locationType === '自宅' && ev.meet.reasonType === '介護認定の更新');
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
