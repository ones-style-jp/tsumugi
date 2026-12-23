// 2026-12-02 1202d(ユーザー「各種設定で副の役職を設定すると すぐ『なし』に戻る・ほかにも戻るところがあれば」)
//   ① 副の役職: 画面の中の小窓で いつからを聞き、決めると選んだまま(ブラウザの聞く画面を出さない)
//   ② 副の役職が「管理者」の人(管理者として登録)を保存しても、主の役職を書き換えず副の役職も消さない
//   ③ 在籍の「いつまで」: 打っている途中では行が消えず、欄を離れたときに決まる
//   ④ お知らせ・写真の保存期間「削除しない」を選ぶと そのまま出る
//   実行: node scripts/chk_1202settings.mjs [port]   ※見本データだけ
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const T = new Date(); const Y1 = new Date(T); Y1.setDate(Y1.getDate() - 1);
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 160))); let dialogs = 0; page.on('dialog', d => { dialogs++; d.accept(); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.diarySettings = d.diarySettings || {};
  d.diarySettings.staff = [{ id: 'stA', role: '介護職員', role2: '管理者', name: '検 兼務' }, { id: 'stB', role: '介護職員', name: '検 介護' }, { id: 'stC', role: '看護師', name: '検 看護' }];
  d.storeMembers = [{ id: 'm1', name: '検 兼務', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000);
await page.getByTestId('settings-vtab-staff').click(); await page.waitForTimeout(800); // ★ trial780: 担当職員の表は「従業員名簿」へ
// ①
// ★ 2026-12-23: 副の役職は「役職の変更」の小窓で付ける(画面の中の小窓・ブラウザの入力の窓は出さない)。行には 札で出る
const d0 = dialogs; await page.getByTestId('staff-role-change-stB').click(); await page.waitForTimeout(300);
r.role2_inapp = (await page.getByTestId('staff-role-pop').count()) === 1 && dialogs === d0;
await page.getByTestId('staff-role-pop-act-sub').click(); await page.waitForTimeout(200); await page.getByTestId('staff-role-pop-sub-sel').selectOption('生活相談員'); { const q = page.getByTestId('staff-role-pop-qual'); if (await q.count()) await q.selectOption({ index: 1 }); } await page.getByTestId('staff-role-pop-sub-ok').click(); await page.waitForTimeout(400); await page.getByTestId('staff-role-pop-close').click(); await page.waitForTimeout(300);
r.role2_inapp = r.role2_inapp && dialogs === d0;
r.role2_kept = (await page.getByTestId('staff-row-stB').getByTestId('staff-role2').getAttribute('data-role2').catch(() => '')) === '生活相談員';
// ③
const to = page.getByTestId('staff-to-stC'); await to.fill(iso(Y1)); await page.waitForTimeout(300);
r.to_typing_keeps_row = (await page.getByTestId('staff-retire-stC').count()) === 1;
await to.blur(); await page.waitForTimeout(500);
r.to_blur_moves_past = (await page.getByTestId('staff-past-stC').count()) === 1 && (await page.getByTestId('staff-retire-stC').count()) === 0;
// ② 保存
const sv = page.locator('button:visible', { hasText: /^保存$/ }); if (await sv.count()) { await sv.first().click(); await page.waitForTimeout(1500); }
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')).diarySettings.staff);
const A = st.find(x => x.id === 'stA'), B2 = st.find(x => x.id === 'stB'), C = st.find(x => x.id === 'stC');
r.admin_role2_kept = !!A && A.role === '介護職員' && A.role2 === '管理者';
r.role2_saved = !!B2 && B2.role2 === '生活相談員'; r.to_saved = !!C && C._to === iso(Y1);
// ④
await page.getByTestId('settings-vtab-data').click(); await page.waitForTimeout(800);
const ret = page.locator('select').filter({ has: page.locator('option', { hasText: '削除しない' }) }).first();
if (await ret.count()) { await ret.selectOption({ label: await ret.locator('option', { hasText: '削除しない' }).first().innerText() }); await page.waitForTimeout(800); r.retention_zero_shown = (await ret.inputValue()) === '0'; }
else r.retention_zero_shown = 'no select';
r.no_pageerror = errs.length === 0; if (errs.length) console.log(errs);
await b.close();
const ok = Object.values(r).every(v => v === true); console.log(r, ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
