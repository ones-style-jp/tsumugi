// 2026-12-08 trial707:
//   A 送迎表の運転者 → 日誌(本部「ある職員だけ自動で入らない」)
//     ① 職員の名前の後ろに空白がある・送迎表は姓だけ → 日誌を開くと運転者に印が付く(自動)
//     ② 前に開いた日誌(送迎表より新しい・運転者なし)→ 自動では変えない・「入っていません／入れる」が出る → 押すと印が付き、「手で変更」にはならない
//     ③ 日誌の職員にいない名前 → 「同じ名前の方がいません」
//     ④ もとの原因: スタッフ管理から入った職員(番号 ds_sync_…)は、取り込みの片付けが車の番号を読み違えて運転者の印を消していた(10/21〜)
//   B 会議の準備: 控えを残す期間(会議の日まで／翌日まで／3日後まで／1週間後まで)・選ぶと消える日が変わる・端末が覚える
//   実行: node scripts/chk_1208drv.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
// 営業日を 3 つ(今日から先・日曜を除く)
const days = []; { const t = new Date(); while (days.length < 4) { if (t.getDay() !== 0) days.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`); t.setDate(t.getDate() + 1); } }
const [D1, D2, D3, D4] = days;
const info = await page.evaluate(([D1, D2, D3, D4]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [0] }; d.holidays = []; d.systemSettings.transportEnabled = true;
  d.diarySettings = d.diarySettings || {}; d.diarySettings.cars = [{ id: 'c1', name: '1号車', type: '', cap: '8' }, { id: 'c2', name: '2号車', type: '', cap: '8' }];
  d.diarySettings.staff = [{ id: 'ds_sync_m_1', _syncedFromMemberId: 'm_1', name: '検査　運転 ', role: '介護職員' }, { id: 'ds_sync_m_2', _syncedFromMemberId: 'm_2', name: '見本 職員', role: '介護職員' }];
  const ps = d.patients.filter(p => p.status === '利用中' && !p.endDate).slice(0, 2); if (ps.length < 2) return null; const [A, B] = ps;
  ps.forEach(p => { p.scheduleAmPm = ['', 'AM', 'AM', 'AM', 'AM', 'AM', 'AM']; p.scheduleChangeHistory = []; p.pauseHistory = []; if (p.startDate && p.startDate > '2026-10-01') p.startDate = '2026-10-01'; });
  const now = Date.now();
  const plan = (drv) => ({ cars: { c1: [{ pid: A.id, t: '8:30' }, { pid: B.id, t: '8:40' }] }, walkers: [], others: [], un: [], arrive: { c1: '8:57' }, arriveAuto: {}, driver: { c1: drv }, _savedAt: now - 60000 });
  d.transportPlans = { [`${D1}_AM`]: plan('検査'), [`${D2}_AM`]: plan('検査 運転'), [`${D3}_AM`]: plan('別人 太郎'), [`${D4}_AM`]: plan('見本 職員') };
  d.diaryLogs = d.diaryLogs || {}; delete d.diaryLogs[`${D1}_AM`]; delete d.diaryLogs[`${D3}_AM`]; delete d.diaryLogs[`${D4}_AM`];
  // ② 前に開いて反映が済んでいる日誌(運転者は入らなかった)
  d.diaryLogs[`${D2}_AM`] = { pick: { [`${A.id}_c1`]: true, [`${B.id}_c1`]: true }, drop: { [`${A.id}_c1`]: true, [`${B.id}_c1`]: true }, carTimes: { c1: { arrive: '08:57' } }, driver: {}, _tpSrc: 'tp', _tpAt: now, _savedAt: now };
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); localStorage.removeItem('tsumugiMeetPackKeep');
  return { A: A.id }; }, [D1, D2, D3, D4]);
if (!info) { console.log('NO SEED'); process.exit(1); }
const openDiary = async (D) => { await page.evaluate((D) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'diary', pid: null, date: D, ampm: 'AM', t: Date.now() })), D); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {}); };
const saveDiary = async () => { const sv = page.locator('button:visible', { hasText: /^(保存|保存する)$/ }).first(); await sv.click().catch(() => {}); await page.waitForTimeout(1200); };
const logOf = (D) => page.evaluate((D) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return (d.diaryLogs || {})[`${D}_AM`] || null; }, D);
// ①
await openDiary(D1);
r.a1_src_auto = /送迎表から自動/.test(await page.getByTestId('diary-tp-src').innerText().catch(() => ''));
r.a1_no_gap = (await page.getByTestId('diary-tp-drv-gap').count()) === 0;
await saveDiary(); const l1 = await logOf(D1);
r.a1_driver_ticked = !!(l1 && l1.driver && l1.driver['a_c1_ds_sync_m_1'] === true);
if (!r.a1_driver_ticked) console.log('L1', JSON.stringify(l1 && { driver: l1.driver, src: l1._tpSrc }));
// ②
await openDiary(D2);
r.a2_gap_shown = /検査 運転/.test(await page.getByTestId('diary-tp-drv-gap').innerText().catch(() => '')) && (await page.getByTestId('diary-tp-drv-add').count()) === 1;
await page.getByTestId('diary-tp-drv-add').click(); await page.waitForTimeout(400);
r.a2_gap_gone = (await page.getByTestId('diary-tp-drv-gap').count()) === 0;
r.a2_not_manual = !/手で変更/.test(await page.getByTestId('diary-tp-src').innerText().catch(() => ''));
await saveDiary(); const l2 = await logOf(D2);
r.a2_driver_saved = !!(l2 && l2.driver && l2.driver['a_c1_ds_sync_m_1'] === true && !l2._tpManual);
if (!r.a2_driver_saved) console.log('L2', JSON.stringify(l2 && { driver: l2.driver, man: l2._tpManual }));
// ③
await openDiary(D3);
const g3 = await page.getByTestId('diary-tp-drv-miss').innerText().catch(() => '');
r.a3_miss_shown = /別人 太郎/.test(g3) && /同じ名前の方がいません/.test(g3) && (await page.getByTestId('diary-tp-drv-add').count()) === 0;
// ④ 名前は同じ・番号が ds_sync_…(安定版 1208a まではここで運転者が消えていた)
await openDiary(D4); await saveDiary(); const l4 = await logOf(D4);
r.a4_sync_id_ticked = !!(l4 && l4.driver && l4.driver['a_c1_ds_sync_m_2'] === true) && !!(l4.pick && Object.keys(l4.pick).length === 2);
if (!r.a4_sync_id_ticked) console.log('L4', JSON.stringify(l4 && { driver: l4.driver, pick: l4.pick }));
// B 会議の準備
const pid = info.A;
await page.evaluate((pid) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'dash_personal', pid, t: Date.now() })); }, pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
await page.getByTestId('dash-meet-prep').first().click(); await page.getByTestId('meet-prep-modal').waitFor({ timeout: 6000 }); await page.waitForTimeout(400);
const md = (iso, add) => { const [y, m, dd] = iso.split('-').map(Number); const t = new Date(y, m - 1, dd + add); return `${t.getMonth() + 1}月${t.getDate()}日`; };
await page.getByTestId('meet-prep-day').fill(D1);
r.b_default_next_day = (await page.getByTestId('meet-prep-keep-1').getAttribute('aria-pressed')) === 'true' && (await page.getByTestId('meet-prep-keep-until').innerText()).startsWith(md(D1, 1));
await page.getByTestId('meet-prep-keep-0').click(); await page.waitForTimeout(200);
r.b_same_day = (await page.getByTestId('meet-prep-keep-until').innerText()).startsWith(md(D1, 0));
await page.getByTestId('meet-prep-keep-7').click(); await page.waitForTimeout(200);
r.b_week = (await page.getByTestId('meet-prep-keep-until').innerText()).startsWith(md(D1, 7));
await page.getByTestId('meet-prep-keep-3').click(); await page.waitForTimeout(200);
await page.getByTestId('meet-prep-pin').fill('135792'); await page.getByTestId('meet-prep-pin2').fill('135792'); await page.getByTestId('meet-prep-go').click();
await page.getByTestId('meet-prep-done').waitFor({ timeout: 20000 }).catch(() => {});
r.b_done_until = new RegExp(md(D1, 3) + 'まで').test(await page.getByTestId('meet-prep-done').innerText().catch(() => ''));
r.b_count_until = new RegExp(md(D1, 3) + 'まで').test(await page.getByTestId('meet-prep-count').innerText().catch(() => ''));
r.b_remembered = (await page.evaluate(() => localStorage.getItem('tsumugiMeetPackKeep'))) === '3';
await page.getByTestId('meet-prep-clear').click().catch(() => {}); await page.waitForTimeout(400);
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
