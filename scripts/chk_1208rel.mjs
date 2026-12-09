// 2026-12-08 trial705(本部「ヘルパー・他のデイ・福祉用具などの名刺はどこに置くのがよいか」→ フェイスシートの「その他関係者」を広げる):
//   ① フェイスシートの その他関係者: 種別を選ぶボタンで「関係・種別」に文字が入る・名刺を足せる(見本の画面では写真そのもの)・保存すると利用者に残る
//   ② 利用者マスタの その他関係者 に名刺が出る
//   ③ ほかの利用者のフェイスシートで「これまでの関係者から選ぶ」→ 同じ関係者(名刺つき)が足される・すでに入っている方は候補に出ない
//   ④ ケアマネ事業所・担当者の画面 →「その他の関係者」の一覧: 種別ごと・2 名の利用者・「直す」で電話を変えると 2 名とも変わる
//   実行: node scripts/chk_1208rel.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate); (d.patients || []).forEach(p => { delete p.relatedParties; });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { p1: ps[0].id, p2: ps[1].id, n1: ps[0].name, n2: ps[1].name }; });
const openMaster = async (pid) => { await page.evaluate((pid) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const rpOf = (pid) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => String(x.id) === String(pid)); return p.relatedParties || []; }, pid);
const openFs = async () => { if (await page.getByTestId('personal-file-modal').count()) { console.log('個人ファイルが開いたまま'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); } const btns = page.locator('button:visible', { hasText: 'フェイスシートで編集' }); await btns.first().scrollIntoViewIfNeeded(); await btns.first().click(); await page.getByTestId('fs-rel-add').waitFor({ timeout: 10000 }); await page.waitForTimeout(600); };
const saveFs = async () => { const sv = page.locator('button.bg-amber-600:visible', { hasText: /^保存$/ }).last(); await sv.click(); await page.waitForTimeout(1500); };
// 1x1 の PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAGCAYAAAD68A/GAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC', 'base64');
// ① 1 人目
await openMaster(S.p1); await openFs();
await page.getByTestId('fs-rel-add').click(); await page.waitForTimeout(300);
const row = page.getByTestId('fs-rel-row-0'); const box = row.locator('xpath=..');
await page.getByTestId('fs-rp-name-0-sei').fill('検査'); await page.getByTestId('fs-rp-name-0-mei').fill('花子'); /* trial716: 姓 / 名 の 2 欄 */ await box.locator('input[placeholder="事業所名"]').fill('見本ヘルパーステーション'); await box.locator('input[placeholder="電話"]').fill('03-0000-0001');
await page.getByTestId('fs-rel-kind-0-helper').click(); await page.waitForTimeout(200);
r.kind_fills_relation = (await box.locator('input[placeholder^="関係・種別"]').inputValue()) === 'ヘルパー（訪問介護）';
r.kind_pressed = (await page.getByTestId('fs-rel-kind-0-helper').getAttribute('aria-pressed')) === 'true';
await page.getByTestId('fs-rel-cards-0-file').setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: PNG }); await page.waitForTimeout(800);
// 向きの確認の小窓 → そのまま進む
await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }).catch(() => {});
await page.getByTestId('fs-rel-cards-0-side-front').click({ timeout: 8000 }).catch(() => {}); // trial717: 「裏も撮りますか？」→ 表だけで登録
await page.waitForTimeout(1500);
r.card_added = (await page.getByTestId('fs-rel-cards-0-item').count()) === 1;
if (!r.card_added) { console.log('BUTTONS', JSON.stringify(await page.locator('button:visible').allInnerTexts().then(a => a.filter(x => x && x.length < 14).slice(-25)))); }
await saveFs();
const a1 = await rpOf(S.p1);
r.saved_p1 = a1.length === 1 && a1[0].name === '検査 花子' && a1[0].relation === 'ヘルパー（訪問介護）' && a1[0].office === '見本ヘルパーステーション' && Array.isArray(a1[0].cards) && a1[0].cards.length === 1;
if (!r.saved_p1) console.log('P1', JSON.stringify(a1).slice(0, 300));
// ② 利用者マスタに名刺
await openMaster(S.p1);
r.master_shows_card = (await page.getByTestId('pm-rel-cards-0-item').count()) === 1;
// ③ 2 人目: これまでの関係者から選ぶ
await openMaster(S.p2); await openFs();
await page.getByTestId('fs-rel-pick').click(); await page.getByTestId('rel-pick').waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
r.pick_lists_one = (await page.getByTestId('rel-pick-row').count()) === 1;
await page.getByTestId('rel-pick-q').fill('ありません'); await page.waitForTimeout(200); r.pick_search_none = (await page.getByTestId('rel-pick-row').count()) === 0;
await page.getByTestId('rel-pick-q').fill('ヘルパー'); await page.waitForTimeout(200);
await page.getByTestId('rel-pick-row').first().click(); await page.waitForTimeout(500);
r.pick_added_with_card = (await page.getByTestId('fs-rel-cards-0-item').count()) === 1;
await page.getByTestId('fs-rel-pick').click(); await page.waitForTimeout(400);
r.pick_excludes_existing = (await page.getByTestId('rel-pick-row').count()) === 0 && (await page.getByTestId('rel-pick-empty').count()) === 1;
await page.getByTestId('rel-pick-close').click(); await page.waitForTimeout(200);
await saveFs();
const a2 = await rpOf(S.p2);
r.saved_p2 = a2.length === 1 && a2[0].name === '検査 花子' && a2[0].phone === '03-0000-0001' && Array.isArray(a2[0].cards) && a2[0].cards.length === 1;
// ④ 全体の一覧
await page.evaluate(() => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'cmmaster', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
r.open_btn_count = /1件/.test(await page.getByTestId('rel-list-open').innerText().catch(() => ''));
await page.getByTestId('rel-list-open').click(); await page.getByTestId('rel-list').waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
r.list_group_helper = (await page.getByTestId('rel-list-group-helper').count()) === 1 && (await page.getByTestId('rel-list-row').count()) === 1;
r.list_two_patients = (await page.getByTestId('rel-list-patient').count()) === 2;
r.list_card = (await page.getByTestId('rel-list-cards-item').count()) === 1;
await page.getByTestId('rel-list-edit').click(); await page.waitForTimeout(300);
await page.getByTestId('rel-edit-phone').fill('03-1111-2222'); await page.getByTestId('rel-edit-fax').fill('03-1111-3333');
await page.getByTestId('rel-edit-save').click(); await page.waitForTimeout(1500);
const b1 = await rpOf(S.p1), b2 = await rpOf(S.p2);
r.edit_applied_both = b1[0].phone === '03-1111-2222' && b2[0].phone === '03-1111-2222' && b1[0].fax === '03-1111-3333' && b2[0].fax === '03-1111-3333' && b1[0].cards.length === 1 && b2[0].cards.length === 1;
const ts = await page.evaluate(({ a, c }) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const f = (id) => Number(((d.patients.find(x => String(x.id) === String(id)) || {})._fieldTs || {}).relatedParties) || 0; return [f(a), f(c)]; }, { a: S.p1, c: S.p2 });
r.edit_stamped_both = ts[0] > 0 && ts[1] > 0 && Date.now() - ts[0] < 60000 && Date.now() - ts[1] < 60000;
r.list_row_updated = /03-1111-2222/.test(await page.getByTestId('rel-list-row').first().innerText().catch(() => ''));
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
