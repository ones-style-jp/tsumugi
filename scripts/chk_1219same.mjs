// 2026-12-19 trial781(本部「副の役職を入れても反映されない」「同じ名前の人がいたら そっちでも同期」「在籍は入社した時 → 同じ名前の行にも自動で」「同姓同名は?」)
//   ① 副の役職: 名簿で選ぶ → 決める → 保存 → スタッフ切替の一覧に「主／副」で出る・開き直しても残る
//   ② 在籍・区分: 同じ名前の行(役職ちがい)にも同じ値が入る・在籍の終わった前の行は触らない・外す(いつまで)も両方に
//   ③ 同じ名前の知らせ: 同じ名前の行に出る・ほかの方には出ない
//   実行: node scripts/chk_1219same.mjs [port]   ※ PIN の名前での引き当ては単体テスト(roster.test.js)とテスト店舗の台本で見る
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const r = {}; const errs = [];
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }); const page = await ctx.newPage();
page.on('pageerror', e => errs.push(e.message.slice(0, 200))); page.on('dialog', d => d.accept().catch(() => {}));
const w = (ms) => page.waitForTimeout(ms);
const data = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { staff: d.diarySettings.staff || [], members: d.storeMembers || [] }; });
const goSettings = async () => { await page.evaluate(() => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'settings', pid: null, t: Date.now() }))); await page.reload({ waitUntil: 'networkidle' }); await w(2000); await page.getByTestId('settings-vtab-staff').click(); await w(800); };
const save = async () => { const sv = page.locator('button:visible', { hasText: /^保存$/ }); await sv.first().click(); await w(1300); };
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await w(800);
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3'));
  d.diarySettings = d.diarySettings || {};
  d.diarySettings.staff = [
    { id: 'stA', role: '管理者', name: '検 管理' },
    { id: 'stA2', role: '生活相談員', name: '検　管理', _from: '2026-10-01' },          // 同じ方の役職ちがいの行(空白のちがい)
    { id: 'stA0', role: '介護職員', name: '検 管理', _from: '2026-01-01', _to: '2026-06-30' }, // 在籍の終わった前の行
    { id: 'stB', role: '介護職員', name: '検 介護' },
    { id: 'stC', role: '看護師', name: '検 看護' },
  ];
  d.storeMembers = [ { id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true, _savedAt: 1 }, { id: 'm2', name: '検 介護', roleLabel: '介護職員', _savedAt: 1 }, { id: 'm3', name: '検 看護', roleLabel: '看護師', _savedAt: 1 } ];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d));
  sessionStorage.setItem('tsumugiActiveRecorder', JSON.stringify({ id: 'm1', name: '検 管理', roleLabel: '管理者', isAdmin: true })); sessionStorage.setItem('tsumugiAdminVerified', '1'); });
await goSettings();

// ③ 同じ名前の知らせ
r.same_notice_on_both = (await page.getByTestId('staff-same-stA').count()) === 1 && (await page.getByTestId('staff-same-stA2').count()) === 1 && /生活相談員/.test(await page.getByTestId('staff-same-stA').innerText());
r.same_notice_not_on_others = (await page.getByTestId('staff-same-stB').count()) === 0 && (await page.getByTestId('staff-same-stC').count()) === 0;

// ③' 名前を打った直後にも知らせが出る(前は ほかの操作をするまで出なかった)
await page.getByTestId('staff-add-機能訓練指導員').click(); await w(500);
{ const row = page.locator('[data-testid="staff-group-機能訓練指導員"] [data-testid^="staff-row-"]').last(); await row.locator('input[placeholder="姓"]').type('検'); await row.locator('input[placeholder="名"]').type('看護'); await row.locator('input[placeholder="名"]').blur(); await w(500);
  const nid = (await row.getAttribute('data-testid')).replace('staff-row-', '');
  r.same_notice_right_after_typing = (await page.getByTestId('staff-same-' + nid).count()) === 1 && (await page.getByTestId('staff-same-stC').count()) === 1;
  await row.locator('input[placeholder="名"]').fill('機能'); await row.locator('input[placeholder="名"]').blur(); await w(500);
  r.same_notice_gone_after_rename = (await page.getByTestId('staff-same-' + nid).count()) === 0 && (await page.getByTestId('staff-same-stC').count()) === 0; }

// ① 副の役職
const sel = page.getByTestId('staff-row-stB').getByTestId('staff-role2');
await sel.selectOption('生活相談員'); await w(400); await page.getByTestId('staff-role-ask-ok').click(); await w(500);
r.role2_shown_in_row = (await page.getByTestId('staff-row-stB').getByTestId('staff-role2').inputValue()) === '生活相談員';

// ② 在籍・区分: 同じ名前の行にも
await page.getByTestId('staff-from-stA').fill('2026-04-01'); await w(400);
r.from_copied_in_ui = (await page.getByTestId('staff-from-stA2').inputValue()) === '2026-04-01';
await page.getByTestId('staff-kind-stA2').selectOption('ouen'); await w(400);
r.kind_copied_in_ui = (await page.getByTestId('staff-kind-stA').inputValue()) === 'ouen';
await page.getByTestId('staff-kind-stA').selectOption(''); await w(400);
await save();
let d1 = await data(); const g = (id) => d1.staff.find(s => s.id === id) || {};
r.from_saved_both = g('stA')._from === '2026-04-01' && g('stA2')._from === '2026-04-01';
r.past_row_untouched = g('stA0')._from === '2026-01-01' && g('stA0')._to === '2026-06-30';
r.kind_back_both = !g('stA')._ouen && !g('stA2')._ouen;
r.others_untouched = !g('stB')._from && !g('stC')._from;
r.role2_saved = g('stB').role2 === '生活相談員' && (d1.members.find(m => m.id === 'm2') || {}).role2 === '生活相談員';

// ① スタッフ切替の一覧に 主／副
await page.locator('button', { hasText: 'スタッフ切替' }).first().click(); await w(600);
const side = await page.evaluate(() => { const el = document.querySelector('[data-testid="side-open-roster"]'); const box = el && el.parentElement; return box ? box.innerText : ''; });
r.switch_shows_role2 = /検 介護\s*\(介護職員／生活相談員\)/.test(side.replace(/\n/g, ' '));
r.switch_text = side.replace(/\n/g, ' | ').slice(0, 260);
await goSettings();
r.role2_after_reload = (await page.getByTestId('staff-row-stB').getByTestId('staff-role2').inputValue()) === '生活相談員';

// ② 外す(いつまで)も 同じ名前の行に
const y = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
await page.getByTestId('staff-to-stA2').fill(y); await page.getByTestId('staff-to-stA2').blur(); await w(600);
const d2draft = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="staff-row-"]')].map(e => e.dataset.testid));
r.retire_hides_both_rows = !d2draft.includes('staff-row-stA') && !d2draft.includes('staff-row-stA2');
// 保存しない(管理者を外したままにしない)
r.no_pageerror = errs.length === 0;
const txt = r.switch_text; delete r.switch_text;
console.log(JSON.stringify(r, null, 1)); if (errs.length) console.log(errs); console.log('switch:', txt);
console.log(Object.values(r).every(v => v === true) ? 'ALL PASS' : 'FAIL');
await b.close();
