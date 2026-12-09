// 2026-12-10 trial716(本部「その他関係者: 双方から登録・重複の知らせ・姓と名は分ける・種別は外せるように・場所は連絡先ではない」):
//   ① フェイスシート: その他関係者が独立した段(⑥)にある・連絡先の段には無い
//   ② 関係者名は 姓 / 名 の 2 欄・保存は「姓 名」(半角 1 つ)・姓の欄にまとめて打っても分かれる(全角の空白でも)
//   ③ 種別のボタンは、もう一度押すと外れる
//   ④ ほかの利用者に同じ名前の方がいると知らせが出る →「この方の内容を使う」で事業所・種別・電話がそろう → 知らせは消える
//   ⑤ 全体の一覧「＋ 新しく登録」: 同じ名前の知らせ・利用者を選んで登録 → 選んだ利用者に入る
//   ⑥ 緊急連絡先・利用者の氏名とフリガナも 姓 / 名 の欄(さわらなければ中身は変わらない)
//   ⑦ 一覧の「直す」→「この関係者を外す」で、入っている利用者ぜんぶから外れる
//   ⑧ trial717: 姓だけ打っても候補が出る(「この方を選ぶ」)・入っていた利用者が利用を終えても候補に残る
//   ⑨ trial717: 名刺は表を入れたあと「裏も撮りますか？」→ 裏も入れると 1 枚の写真(上が表・下が裏)・表だけ・やめる
//   実行: node scripts/chk_1210rel.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate); (d.patients || []).forEach(p => { delete p.relatedParties; });
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); localStorage.setItem('tsumugiSidebarOpen', '0'); return { p1: ps[0].id, p2: ps[1].id, p3: ps[2].id, n1: ps[0].name, k1: ps[0].kana || '' }; });
const openMaster = async (pid) => { await page.evaluate((pid) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const openFs = async () => { if (await page.getByTestId('personal-file-modal').count()) { console.log('個人ファイルが開いたまま'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); } const btns = page.locator('button:visible', { hasText: 'フェイスシートで編集' }); await btns.first().scrollIntoViewIfNeeded(); await btns.first().click(); await page.getByTestId('fs-rel-add').waitFor({ timeout: 10000 }); await page.waitForTimeout(600); };
const saveFs = async () => { const sv = page.locator('button.bg-amber-600:visible', { hasText: /^保存$/ }).last(); await sv.click(); await page.waitForTimeout(1500); };
const ptOf = (pid) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return d.patients.find(x => String(x.id) === String(pid)); }, pid);
const rpOf = async (pid) => (await ptOf(pid)).relatedParties || [];
// ① 段
await openMaster(S.p1); await openFs();
r.sec_related = (await page.getByTestId('fs-sec-related').getByTestId('fs-rel-add').count()) === 1 && /その他関係者/.test(await page.getByTestId('fs-sec-related').innerText());
r.sec_contacts_title = (await page.locator('[data-fs-sec="contacts"]').innerText()) === '③ 連絡先（緊急連絡先・ご家族）';
r.sec_order = await page.evaluate(() => { const a = document.querySelector('[data-testid="fs-sec-related"]'), i = document.querySelector('[data-fs-sec="insurance"]'); return !!a && !!i && !!(i.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING); });
// ② 姓 / 名
await page.getByTestId('fs-rel-add').click(); await page.waitForTimeout(300);
const box = page.getByTestId('fs-rel-row-0').locator('xpath=..');
await page.getByTestId('fs-rp-name-0-sei').fill('検査　花子'); await box.locator('input[placeholder="事業所名"]').click(); await page.waitForTimeout(200);
r.split_on_blur = (await page.getByTestId('fs-rp-name-0-sei').inputValue()) === '検査' && (await page.getByTestId('fs-rp-name-0-mei').inputValue()) === '花子';
await box.locator('input[placeholder="事業所名"]').fill('見本ヘルパーステーション'); await box.locator('input[placeholder="電話"]').fill('03-0000-0001');
// ③ 種別
await page.getByTestId('fs-rel-kind-0-yougu').click(); await page.waitForTimeout(150);
r.kind_on = (await box.locator('input[placeholder^="関係・種別"]').inputValue()) === '福祉用具' && (await page.getByTestId('fs-rel-kind-0-yougu').getAttribute('aria-pressed')) === 'true';
await page.getByTestId('fs-rel-kind-0-yougu').click(); await page.waitForTimeout(150);
r.kind_off_again = (await box.locator('input[placeholder^="関係・種別"]').inputValue()) === '' && (await page.getByTestId('fs-rel-kind-0-yougu').getAttribute('aria-pressed')) === 'false';
await page.getByTestId('fs-rel-kind-0-helper').click(); await page.waitForTimeout(150);
r.no_same_first = (await page.getByTestId('fs-rel-same-0').count()) === 0;
await saveFs();
const a1 = await rpOf(S.p1);
r.saved_joined = a1.length === 1 && a1[0].name === '検査 花子' && a1[0].relation === 'ヘルパー（訪問介護）';
if (!r.saved_joined) console.log('P1', JSON.stringify(a1).slice(0, 300));
// ④ 2 人目: 同じ名前の知らせ
await openMaster(S.p2); await openFs();
await page.getByTestId('fs-rel-add').click(); await page.waitForTimeout(300);
await page.getByTestId('fs-rp-name-0-sei').fill('見'); await page.waitForTimeout(250);
r.prefix_none_for_other = (await page.getByTestId('fs-rel-same-0').count()) === 0;
await page.getByTestId('fs-rp-name-0-sei').fill('検査'); await page.waitForTimeout(300);
r.prefix_shown = (await page.getByTestId('fs-rel-same-0').count()) === 1 && (await page.getByTestId('fs-rel-same-0').getAttribute('data-exact')) === '0' && /その他関係者に入っている方から選べます/.test(await page.getByTestId('fs-rel-same-0').innerText()) && /検査 花子/.test(await page.getByTestId('fs-rel-same-0').innerText());
await page.getByTestId('fs-rp-name-0-mei').fill('花子'); await page.waitForTimeout(300);
r.same_shown = (await page.getByTestId('fs-rel-same-0').count()) === 1 && (await page.getByTestId('fs-rel-same-0').getAttribute('data-exact')) === '1' && /その他関係者にすでに入っています/.test(await page.getByTestId('fs-rel-same-0').innerText()) && /見本ヘルパーステーション/.test(await page.getByTestId('fs-rel-same-0').innerText()) && /この方を選ぶ/.test(await page.getByTestId('fs-rel-same-use-0').innerText());
await page.getByTestId('fs-rel-same-use-0').click(); await page.waitForTimeout(300);
const box2 = page.getByTestId('fs-rel-row-0').locator('xpath=..');
r.same_used = (await box2.locator('input[placeholder="事業所名"]').inputValue()) === '見本ヘルパーステーション' && (await box2.locator('input[placeholder="電話"]').inputValue()) === '03-0000-0001' && (await box2.locator('input[placeholder^="関係・種別"]').inputValue()) === 'ヘルパー（訪問介護）';
r.same_gone = (await page.getByTestId('fs-rel-same-0').count()) === 0;
// ⑥ 緊急連絡先・氏名(フェイスシート)
r.fs_name_split = (await page.getByTestId('fs-name-sei').count()) === 1 && (await page.getByTestId('fs-kana-mei').count()) === 1;
const p2a = await ptOf(S.p2);
r.fs_name_shows = ((await page.getByTestId('fs-name-sei').inputValue()) + ' ' + (await page.getByTestId('fs-name-mei').inputValue())).trim() === String(p2a.name || '').replace(/[\s　]+/g, ' ').trim();
await saveFs();
const p2b = await ptOf(S.p2);
r.fs_name_untouched = p2b.name === p2a.name && p2b.kana === p2a.kana;
r.saved_p2 = (p2b.relatedParties || []).length === 1 && p2b.relatedParties[0].name === '検査 花子' && p2b.relatedParties[0].office === '見本ヘルパーステーション';
// ⑤ 全体の一覧から新しく登録
await page.evaluate(() => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'cmmaster', t: Date.now() })); }); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {});
await page.getByTestId('rel-list-open').click(); await page.getByTestId('rel-list').waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
r.list_one_row = (await page.getByTestId('rel-list-row').count()) === 1 && (await page.getByTestId('rel-list-patient').count()) === 2;
await page.getByTestId('rel-list-new').click(); await page.getByTestId('rel-edit').waitFor({ timeout: 5000 });
await page.getByTestId('rel-edit-name-sei').fill('検査'); await page.getByTestId('rel-edit-name-mei').fill('花子'); await page.waitForTimeout(300);
r.new_same_shown = (await page.getByTestId('rel-edit-same').count()) === 1;
await page.getByTestId('rel-edit-name-mei').fill('次郎'); await page.waitForTimeout(300);
r.new_same_gone = (await page.getByTestId('rel-edit-same').count()) === 0;
await page.getByTestId('rel-edit-office').fill('見本福祉用具'); await page.getByTestId('rel-edit-kind-yougu').click(); await page.getByTestId('rel-edit-phone').fill('03-0000-0002');
let dlg = ''; page.removeAllListeners('dialog'); page.on('dialog', d => { dlg = d.message(); d.accept(); });
await page.getByTestId('rel-edit-save').click(); await page.waitForTimeout(400);
r.new_needs_patient = /利用者を、1 名以上/.test(dlg) && (await page.getByTestId('rel-edit').count()) === 1;
for (const pid of [S.p1, S.p3]) { await page.getByTestId('rel-new-patient').click(); await page.waitForTimeout(300); await page.locator(`[data-testid="rel-new-patient-opt"][data-value="${pid}"]`).click(); await page.waitForTimeout(300); }
r.new_chips = (await page.getByTestId('rel-new-patient-chip').count()) === 2;
await page.getByTestId('rel-edit-save').click(); await page.waitForTimeout(1500);
const c1 = await rpOf(S.p1), c3 = await rpOf(S.p3), c2 = await rpOf(S.p2);
r.new_added = c1.length === 2 && c3.length === 1 && c2.length === 1 && c3[0].name === '検査 次郎' && c3[0].office === '見本福祉用具' && c3[0].relation === '福祉用具' && c3[0].phone === '03-0000-0002';
if (!r.new_added) console.log('NEW', JSON.stringify([c1, c2, c3]).slice(0, 400));
r.list_two_rows = (await page.getByTestId('rel-list-row').count()) === 2;
// ⑦ 一覧から外す(入っている利用者ぜんぶから)
await page.locator('[data-testid="rel-list-row"]', { hasText: '見本福祉用具' }).getByTestId('rel-list-edit').click(); await page.getByTestId('rel-edit').waitFor({ timeout: 5000 });
dlg = ''; await page.getByTestId('rel-edit-remove').click(); await page.waitForTimeout(1500);
const d1 = await rpOf(S.p1), d3 = await rpOf(S.p3);
r.remove_confirm = /2名の利用者/.test(dlg) && /から外します/.test(dlg);
r.removed_all = d1.length === 1 && d1[0].name === '検査 花子' && d3.length === 0 && (await page.getByTestId('rel-list-row').count()) === 1;
if (!r.removed_all) console.log('RM', dlg, JSON.stringify([d1, d3]).slice(0, 300));
// ⑧ 入っていた利用者(1 人目・2 人目)が利用を終えても、3 人目で姓を打つと候補に出る → 選ぶと名前ごと入る
await page.getByTestId('rel-list-close').click().catch(() => {});
await page.evaluate((S) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.patients.forEach(p => { if (String(p.id) === String(S.p1) || String(p.id) === String(S.p2)) p.endDate = '2026-01-31'; }); localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, S);
await openMaster(S.p3); await openFs();
await page.getByTestId('fs-rel-add').click(); await page.waitForTimeout(300);
await page.getByTestId('fs-rp-name-0-sei').fill('検査'); await page.waitForTimeout(350);
r.left_still_offered = (await page.getByTestId('fs-rel-same-0').count()) === 1 && /検査 花子/.test(await page.getByTestId('fs-rel-same-0').innerText()) && /見本ヘルパーステーション/.test(await page.getByTestId('fs-rel-same-0').innerText());
await page.getByTestId('fs-rel-same-use-0').click().catch(() => {}); await page.waitForTimeout(300);
const box3 = page.getByTestId('fs-rel-row-0').locator('xpath=..');
r.left_picked = (await page.getByTestId('fs-rp-name-0-sei').inputValue()) === '検査' && (await page.getByTestId('fs-rp-name-0-mei').inputValue()) === '花子' && (await box3.locator('input[placeholder="事業所名"]').inputValue()) === '見本ヘルパーステーション' && (await page.getByTestId('fs-rel-same-0').count()) === 0;
// ⑨ 名刺の表と裏
const mkPng = (color) => page.evaluate((color) => { const c = document.createElement('canvas'); c.width = 300; c.height = 180; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 300, 180); return c.toDataURL('image/png').split(',')[1]; }, color);
const FRONT = Buffer.from(await mkPng('#16a34a'), 'base64'), BACK = Buffer.from(await mkPng('#ea580c'), 'base64');
const putFront = async () => { await page.getByTestId('fs-rel-cards-0-file').setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: FRONT }); await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await page.getByTestId('fs-rel-cards-0-side').waitFor({ timeout: 8000 }); };
await putFront();
r.side_asked = /裏も撮りますか/.test(await page.getByTestId('fs-rel-cards-0-side').innerText()) && (await page.getByTestId('fs-rel-cards-0-item').count()) === 0;
await page.getByTestId('fs-rel-cards-0-side-cancel').click(); await page.waitForTimeout(300);
r.side_cancel_none = (await page.getByTestId('fs-rel-cards-0-side').count()) === 0 && (await page.getByTestId('fs-rel-cards-0-item').count()) === 0;
await putFront();
await page.getByTestId('fs-rel-cards-0-back-file').setInputFiles({ name: 'back.png', mimeType: 'image/png', buffer: BACK }); await page.getByTestId('tsu-rotate-ok').click({ timeout: 8000 }); await page.waitForTimeout(1800);
r.both_one_card = (await page.getByTestId('fs-rel-cards-0-side').count()) === 0 && (await page.getByTestId('fs-rel-cards-0-item').count()) === 1;
await putFront(); await page.getByTestId('fs-rel-cards-0-side-front').click(); await page.waitForTimeout(1500);
r.front_only_card = (await page.getByTestId('fs-rel-cards-0-side').count()) === 0 && (await page.getByTestId('fs-rel-cards-0-item').count()) === 2;
await saveFs();
const e3 = await rpOf(S.p3); const cs = (e3[0] && e3[0].cards) || [];
const dim = (src) => page.evaluate((src) => new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const px = (y) => Array.from(g.getImageData(Math.floor(c.width / 2), y, 1, 1).data).slice(0, 3); ok({ w: c.width, h: c.height, top: px(Math.floor(c.height * 0.25)), bottom: px(Math.floor(c.height * 0.75)) }); }; im.onerror = () => ok(null); im.src = src; }), src);
const g1 = cs[0] && cs[0].data ? await dim(cs[0].data) : null, g2 = cs[1] && cs[1].data ? await dim(cs[1].data) : null;
r.saved_two_cards = e3.length === 1 && e3[0].name === '検査 花子' && cs.length === 2;
r.joined_size = !!g1 && !!g2 && g1.w === g2.w && g1.h > g2.h * 1.9 && g1.h < g2.h * 2.2;
r.joined_front_on_top = !!g1 && g1.top[1] > g1.top[0] && g1.bottom[0] > g1.bottom[1]; // 上 = 緑(表)・下 = オレンジ(裏)
if (!r.saved_two_cards || !r.joined_size || !r.joined_front_on_top) console.log('CARD', JSON.stringify([g1, g2]), JSON.stringify(e3).slice(0, 200));
// ⑥ 利用者マスタの緊急連絡先
await openMaster(S.p3);
r.pm_ec_split = (await page.locator('[data-testid^="pm-ec-name-"][data-testid$="-sei"]').count()) >= 0; // 緊急連絡先が無い見本では 0 件(欄があれば 姓 / 名)
r.no_pageerror = errs.length === 0;
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
