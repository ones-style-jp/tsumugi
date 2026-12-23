// 2026-12-19 trial780(本部「従業員の追加・変更・削除は 各種設定の 1 か所だけ。そこから 最初の画面・日誌・送迎・シフト表・計画書へ」)
//   ① 各種設定の並び: 事業所情報のすぐ下に「従業員名簿」・日誌の項目には入口だけ
//   ② 最初の画面にだけいる方を名簿に入れる(保存で行になる・この日だけの行しか無い方は いつから=今日)
//   ③ 区分 応援 ④ 外す(画面の中の小窓・保存しても最初の画面の名簿からは消えない) ⑤ 完全に削除(名簿からも消える・墓石)
//   ⑥ 名前を直すと最初の画面の名簿も同じ番号のまま直る ⑦ ログイン・PIN の小窓 ⑧ スタッフ切替: 追加・編集が無い・従業員名簿への入口・応援 / この日だけの枠
//   ⑨ 提供記録入力: この日だけの機能訓練指導員が候補に出る
//   実行: node scripts/chk_1219roster.mjs [port]   ※ 最初の画面(どなたですか？)は見本では出ないので、テスト店舗の台本で見る
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const errs = [];
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date(); const T = isoOf(today); const yd = new Date(today); yd.setDate(yd.getDate() - 1); const Y = isoOf(yd);
const w = (ms) => page.waitForTimeout(ms);
const data = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { staff: d.diarySettings.staff || [], members: d.storeMembers || [], tomb: (d.deletedIds && d.deletedIds.storeMembers) || {} }; });
const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(2000); };
const save = async () => { const sv = page.locator('button:visible', { hasText: /^保存$/ }); await sv.first().click(); await w(1300); };

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await w(800); }
await page.evaluate(([T]) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.diarySettings = d.diarySettings || {}; d.systemSettings = d.systemSettings || {}; d.systemSettings.facilityInfo = { ...(d.systemSettings.facilityInfo || {}), closedDays: [], kobetsuKinouAddon: true }; /* 個別機能訓練の指導員の欄を出す */ d.holidays = [];
  d.diarySettings.staff = [
    { id: 'stA', role: '管理者', name: '検 管理' },
    { id: 'stB', role: '介護職員', name: '検 介護' },
    { id: 'stC', role: '看護師', name: '検 看護' },
    { id: 'stD', role: '介護職員', name: '検 代表' },
    { id: 'stK', role: '機能訓練指導員', name: '検 機能' },
    { id: 'sH1', role: '機能訓練指導員', name: '検 応援機能', ampm: 'both', _tempHelp: true, _helpDate: T },
    { id: 'sH2', role: '介護職員', name: '検 応援介護', ampm: 'both', _tempHelp: true, _helpDate: T },
    { id: 'sH3', role: '看護師', name: '検 前から', ampm: 'both', _tempHelp: true, _helpDate: '2026-12-01' },
  ];
  d.storeMembers = [
    { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 },
    { id: 'm2', name: '検 介護', roleLabel: '介護職員', _savedAt: 1 },
    { id: 'm3', name: '検 看護', roleLabel: '看護師', _savedAt: 1 },
    { id: 'm4', name: '検 新人', roleLabel: '介護職員', _savedAt: 1 },   // 最初の画面にだけいる方
    { id: 'm5', name: '検 前から', roleLabel: '看護師', _savedAt: 1 },   // この日だけの行しか無い方
  ];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1'); /* スタッフ切替は 記録者がいるときだけ出る */ }, [T]);
await goSettings();

// ① 並び・入口
const order = await page.locator('[data-testid^="settings-vtab-"]').evaluateAll(els => els.map(e => e.dataset.testid.replace('settings-vtab-', '')));
r.tab_after_facility = order[0] === 'facility' && order[1] === 'staff';
await page.getByTestId('settings-vtab-diary').click(); await w(700);
r.diary_tab_pointer = (await page.getByTestId('ds-staff-moved').count()) === 1 && (await page.locator('[data-testid^="staff-row-"]').count()) === 0;
await page.getByTestId('ds-open-roster').click(); await w(700);
r.pointer_opens_roster = (await page.locator('[data-testid="staff-row-stB"]').count()) === 1;

// ② 最初の画面にだけいる方
const orph = page.getByTestId('roster-orphans');
r.orphans_listed = (await orph.count()) === 1 && /2 名/.test(await orph.innerText()) && /検 新人/.test(await orph.innerText()) && /検 前から/.test(await orph.innerText());
r.help_today_box = (await page.getByTestId('roster-help-today').count()) === 1 && /検 応援介護/.test(await page.getByTestId('roster-help-today').innerText());
await page.getByTestId('roster-adopt').click(); await w(600);
r.orphans_gone_after_adopt = (await page.getByTestId('roster-orphans').count()) === 0 && (await page.locator('[data-testid="staff-row-ds_sync_m4"]').count()) === 1;
{ const q = page.locator('[data-testid^="staff-row-"]', { hasText: '検 前から' }).locator('select[data-need="1"]'); r.adopt_needs_qual = (await q.count()) === 1; if (await q.count()) { await q.first().selectOption({ index: 1 }); await w(300); } } // ★ 2026-12-23: 資格が要る役職(看護師)で名簿に入った方は 資格を入れてから保存
await save();
let d1 = await data(); const rNew = d1.staff.find(s => s.id === 'ds_sync_m4'); const rOld = d1.staff.find(s => !s._tempHelp && s.name === '検 前から');
r.adopt_saved = !!rNew && rNew.role === '介護職員' && !rNew._from && !!rOld && rOld._from === T && rOld._syncedFromMemberId === 'm5' && rOld.role === '看護師';
r.members_kept_after_adopt = d1.members.length === 5;

// ③ 区分 応援
await page.getByTestId('staff-kind-stD').selectOption('ouen'); await w(400);
r.ouen_badge = (await page.getByTestId('staff-ouen-stD').count()) === 1;
// ④ 外す(小窓・きのうまで)
await page.getByTestId('staff-retire-stC').click(); await w(500);
r.retire_inapp = (await page.getByTestId('staff-retire-ask').count()) === 1;
await page.getByTestId('staff-retire-ask-date').fill(Y); await page.getByTestId('staff-retire-ask-ok').click(); await w(600);
r.retire_to_past = (await page.getByTestId('staff-past-stC').count()) === 1;
// ⑥ 名前を直す(検 介護 → 検 介護太)
const openName = async (row) => { const b = row.locator('[data-testid^="staff-name-"]:not([data-testid^="staff-name-edit-"])'); if (await b.count()) { await b.first().click(); await new Promise(r => setTimeout(r, 250)); } }; // ★ trial784: 名前は ふだん 1 つの文字。押すと 姓 / 名 の欄
const row = page.getByTestId('staff-row-stB'); await openName(row); const first = row.locator('input[placeholder="名"]'); await first.fill('介護太'); await first.blur(); await w(300);
r.acct_after_save_note = /ログイン・PIN は保存のあと/.test(await row.innerText());
await save();
let d2 = await data();
r.ouen_saved = (d2.staff.find(s => s.id === 'stD') || {})._ouen === true;
r.retire_saved_member_kept = (d2.staff.find(s => s.id === 'stC') || {})._to === Y && d2.members.some(m => m.id === 'm3') && !d2.tomb.m3;
const m2 = d2.members.find(m => m.id === 'm2');
r.rename_member_same_id = !!m2 && m2.name === '検 介護太' && (d2.staff.find(s => s.id === 'stB') || {}).name === '検 介護太';

// ⑦ ログイン・PIN の小窓
await w(500); const acct = page.getByTestId('staff-acct-stB');
r.acct_button = (await acct.count()) === 1;
if (await acct.count()) { await acct.click(); await w(500); r.acct_modal = (await page.getByTestId('member-account-modal').count()) === 1 && /検 介護太 さんのログイン・PIN/.test(await page.getByTestId('member-account-modal').innerText()); await page.getByTestId('member-account-close').click(); await w(300); }

// ⑤ 完全に削除(過去の職員 → 完全に削除 → 保存 → 名簿からも消える・墓石)
await page.getByTestId('staff-past').locator('summary').click(); await w(300);
// 外したあとの行にも ログイン・PIN(本人のログインを止められるように)
await page.getByTestId('staff-past-acct-stC').click(); await w(500); r.past_acct_modal = (await page.getByTestId('member-account-modal').count()) === 1 && /検 看護 さんのログイン・PIN/.test(await page.getByTestId('member-account-modal').innerText()); await page.getByTestId('member-account-close').click(); await w(300);
await page.getByTestId('staff-past-stC').locator('button', { hasText: '完全に削除' }).click(); await w(600);
r.hard_delete_row_gone = (await page.getByTestId('staff-past-stC').count()) === 0;
await save();
let d3 = await data();
r.hard_delete_member_tomb = !d3.staff.some(s => s.id === 'stC') && !d3.members.some(m => m.id === 'm3') && !!d3.tomb.m3 && d3.members.some(m => m.id === 'm1') && d3.members.some(m => m.id === 'm4');
r.help_rows_kept = d3.staff.some(s => s.id === 'sH1') && d3.staff.some(s => s.id === 'sH2');

// ⑧ スタッフ切替
const sw = page.locator('button', { hasText: 'スタッフ切替' }).first();
if (await sw.count()) { await sw.click(); await w(500);
  const side = await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const box = el && el.parentElement; return box ? box.innerText : ''; });
  r.switch_no_add_edit = !!side && !/スタッフを追加/.test(side) && !/編集/.test(side);
  r.switch_groups = /応援/.test(side) && /この日だけ/.test(side) && /検 応援介護/.test(side) && /検 代表/.test(side) && !/検 看護/.test(side);
  await page.getByTestId('settings-vtab-facility').click(); await w(400);
  await page.getByTestId('side-open-roster').click(); await w(900);
  r.switch_opens_roster = (await page.locator('[data-testid="staff-row-stB"]').count()) === 1;
} else { r.switch_found = false; }

// ⑨ 提供記録入力: この日だけの機能訓練指導員
await page.evaluate(([T]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'record', pid: null, t: Date.now(), date: T, ampm: 'AM' })), [T]); await page.reload({ waitUntil: 'networkidle' }); await w(2500);
const kin = await page.evaluate(() => [...document.querySelectorAll('option')].map(o => o.value).filter(v => /検 (応援機能|機能|応援介護)/.test(v)));
r.kinou_help_listed = kin.includes('検 応援機能') && kin.includes('検 機能') && !kin.includes('検 応援介護');
r.kinou_default_regular = kin.indexOf('検 機能') >= 0 && kin.indexOf('検 機能') < kin.indexOf('検 応援機能');

r.no_pageerror = errs.length === 0;
await page.screenshot({ path: '/tmp/chk_1219roster.png' }).catch(() => {});
const bad = Object.entries(r).filter(([, v]) => v !== true);
console.log(r, bad.length ? 'FAIL ' + bad.map(x => x[0]).join(',') : 'ALL PASS'); if (errs.length) console.log(errs);
await b.close(); process.exit(bad.length ? 1 : 0);
