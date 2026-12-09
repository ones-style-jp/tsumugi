// 2026-12-08 trial710(本部の要望 4 つ):
//   ① フェイスシートの 医療・健康情報: 先に医療機関、その右に主治医(お名前)。見るだけの画面も同じ並び
//   ② 連絡先・その他関係者の電話/FAX: 全角・ハイフンなしで入れても 半角+ハイフン。字が混じるもの(内線など)はそのまま残す
//   ④ 利用者マスタの運動メニュー: テンキーで数字を入れ、確定を押さずに次の欄へ移っても 分・回 が付く
//   ⑥ スマホの連絡帳「操作」: ボタンが画面の外に出ない(幅 360 / 390 / 430)
//   実行: node scripts/chk_1208tel.mjs [port]
import { chromium } from 'playwright';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const b = await chromium.launch(); const r = {};
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
const page = await ctx.newPage(); page.on('dialog', d => d.accept()); const errs = []; page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700);
const RESUME_KEY = 'tsumugi_resume_view';
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(700); }
const openMaster = async (pid) => { await page.evaluate((pid) => { sessionStorage.removeItem('tsumugiReopenPF'); sessionStorage.removeItem('tsumugiPFOrigin'); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'master', pid, t: Date.now() })); }, pid); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2500); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const openFs = async () => { if (await page.getByTestId('personal-file-modal').count()) { console.log('個人ファイルが開いたまま'); await page.keyboard.press('Escape'); await page.waitForTimeout(500); } const btns = page.locator('button:visible', { hasText: 'フェイスシートで編集' }); await btns.first().scrollIntoViewIfNeeded(); await btns.first().click(); await page.locator('input[placeholder="例: 〇〇病院 内科"]').first().waitFor({ timeout: 10000 }); await page.waitForTimeout(600); };
const saveFs = async () => { const sv = page.locator('button.bg-amber-600:visible', { hasText: /^保存$/ }).last(); await sv.click(); await page.waitForTimeout(1500); };
const S = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const ps = (d.patients || []).filter(x => x.status === '利用中' && !x.endDate); (d.patients || []).forEach(p => { delete p.relatedParties; if (p.personalFile && p.personalFile.faceSheet) { delete p.personalFile.faceSheet.extraDoctors; } });
  d.systemSettings = d.systemSettings || {}; delete d.systemSettings.keypadDisabled;
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); const its = (d.systemSettings.exerciseItems || []).filter(x => x && x.type !== 'individual'); return { p1: ps[0].id, items: its.map(x => ({ id: x.id, u: x.defaultUnit || '', u2: x.defaultUnit2 || '' })) }; });
const fsOf = (pid) => page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const p = d.patients.find(x => String(x.id) === String(pid)); return { fs: (p.personalFile || {}).faceSheet || {}, rp: p.relatedParties || [], pe: p.plannedExercises || {} }; }, pid);
const typeBlur = async (loc, text) => { await loc.click(); await loc.fill(''); await loc.pressSequentially(text, { delay: 15 }); await page.keyboard.press('Tab'); await page.waitForTimeout(250); return loc.inputValue(); };
// ① フェイスシート: 医療機関が先(左)・主治医が右
await openMaster(S.p1); await openFs();
// 並びの変更(医療機関が先)は試験版だけ。安定版の組み立てでは並びの項目を飛ばす(電話・運動・連絡帳だけ見る)
const ORD = (await page.getByTestId('fs-med-inst').count()) > 0; console.log('並びの検査', ORD ? 'する' : '飛ばす(安定版)');
const fInst = page.locator('input[placeholder="例: 〇〇病院 内科"]:visible').first(), fDoc = page.locator('input[placeholder="例: △△ 医師"]:visible').first();
if (ORD) { const bi = await fInst.boundingBox(), bd = await fDoc.boundingBox();
  r.inst_left_of_doctor = !!bi && !!bd && bi.x < bd.x && Math.abs(bi.y - bd.y) < 6;
  r.doctor_label = (await page.getByTestId('fs-med-doctor').locator('xpath=ancestor::*[self::div or self::label][1]/..').innerText().catch(() => '')).includes('主治医'); }
await fInst.fill('（見本）検査クリニック'); await fDoc.fill('検査 一郎');
// ② 連絡先: 全角・ハイフンなし → 半角+ハイフン
r.contact_fullwidth = (await typeBlur(page.getByTestId('fs-med-contact'), '０３１２３４５６７８')) === '03-1234-5678';
r.contact_mobile = (await typeBlur(page.getByTestId('fs-med-contact'), '09012345678')) === '090-1234-5678';
r.contact_fw_hyphen = (await typeBlur(page.getByTestId('fs-med-contact'), '０３ー１２３４ー５６７８')) === '03-1234-5678';
r.contact_text_kept = (await typeBlur(page.getByTestId('fs-med-contact'), '0312345678 内線12')) === '0312345678 内線12';
r.contact_final = (await typeBlur(page.getByTestId('fs-med-contact'), '0312345678')) === '03-1234-5678';
// かかりつけ医(2)
await page.getByTestId('fs-extra-doctor-add').click(); await page.waitForTimeout(300);
r.extra_contact = (await typeBlur(page.getByTestId('fs-extra-contact').first(), '０４７１２３４５６７')) === '047-123-4567';
{ const box = page.getByTestId('fs-extra-doctor').first(); const xi = box.locator('input[placeholder*="眼科"]'), xd = box.locator('input[placeholder="例: △△ 医師"]'); if (ORD) r.extra_inst_first = (await xi.boundingBox()).x < (await xd.boundingBox()).x; await xi.fill('（見本）検査眼科'); await xd.fill('検査 二郎'); }
// その他関係者
await page.locator('button:visible', { hasText: /^＋\s*関係者を追加$/ }).first().click(); await page.waitForTimeout(300);
await page.locator('input[placeholder^="関係者の姓"]:visible').first().fill('検査'); await page.locator('input[placeholder^="名 (例"]:visible').first().fill('花子'); /* trial716: 姓 / 名 の 2 欄 */
r.rp_phone = (await typeBlur(page.getByTestId('fs-rp-phone').first(), '０８０１１１１２２２２')) === '080-1111-2222';
r.rp_fax = (await typeBlur(page.getByTestId('fs-rp-fax').first(), '0311112222')) === '03-1111-2222';
await saveFs();
const a = await fsOf(S.p1);
r.saved_contact = a.fs.medicalContact === '03-1234-5678' && a.fs.medicalInstitution === '（見本）検査クリニック' && a.fs.chronicDiseases === '検査 一郎';
r.saved_extra = Array.isArray(a.fs.extraDoctors) && a.fs.extraDoctors[0] && a.fs.extraDoctors[0].contact === '047-123-4567' && a.fs.extraDoctors[0].institution === '（見本）検査眼科' && a.fs.extraDoctors[0].doctor === '検査 二郎';
r.saved_rp = a.rp.length === 1 && a.rp[0].phone === '080-1111-2222' && a.rp[0].fax === '03-1111-2222';
if (!r.saved_contact || !r.saved_extra || !r.saved_rp) console.log('SAVED', JSON.stringify(a).slice(0, 600));
// ③ 見るだけの画面の並び(医療機関 → 主治医)
{ await page.waitForTimeout(500);
  if (!(await page.getByTestId('personal-file-modal').count())) { await page.locator('button:visible', { hasText: /^個人ファイル/ }).first().click().catch(() => {}); await page.waitForTimeout(1200); }
  await page.locator('[data-testid="personal-file-modal"] button.bg-blue-600:visible', { hasText: /^ダウンロード$/ }).first().click().catch(e => console.log('DL-BTN', e.message.slice(0, 80))); await page.waitForTimeout(1500);
  const t = await page.locator('body').innerText(); const i0 = t.indexOf('④ 医療・健康情報'); const seg = i0 >= 0 ? t.slice(i0, i0 + 400) : ''; const i1 = seg.indexOf('（見本）検査クリニック'), i2 = seg.indexOf('検査 一郎'), i3 = seg.indexOf('（見本）検査眼科'), i4 = seg.indexOf('検査 二郎');
  if (ORD) { r.view_order = i1 >= 0 && i2 > i1; r.view_extra_order = i3 >= 0 && i4 > i3; } if (ORD && (!r.view_order || !r.view_extra_order)) console.log('VIEW', i0, i1, i2, i3, i4, seg.replace(/\n/g, '|').slice(0, 200)); }
// ④ 利用者マスタ 運動メニュー: 確定を押さずに次の欄へ → 単位が付く
await openMaster(S.p1);
await page.locator('button:visible', { hasText: /^サービス提供内容$/ }).first().click(); await page.waitForTimeout(600);
const withU = await page.evaluate(() => Array.from(document.querySelectorAll('input[data-testid^="pm-ex-"]')).map(el => { const lb = el.parentElement.querySelector('label'); const m = lb && /\(([^()\/]+)\)\s*$/.test(lb.innerText.trim()) ? lb.innerText.trim().match(/\(([^()\/]+)\)\s*$/) : null; return m ? { id: el.getAttribute('data-testid').slice(6), u: m[1] } : null; }).filter(Boolean));
if (withU.length < 2) console.log('EXDBG', await page.evaluate(() => Array.from(document.querySelectorAll('input[data-testid^="pm-ex-"]')).slice(0, 4).map(el => JSON.stringify((el.parentElement.querySelector('label') || {}).innerText || '')).join(' / ')), await page.locator('input[data-testid^="pm-ex-"]').count());
if (withU.length >= 2) {
  const A = withU[0], B = withU[1];
  const ia = page.getByTestId(`pm-ex-${A.id}`), ib = page.getByTestId(`pm-ex-${B.id}`);
  await ia.scrollIntoViewIfNeeded(); await ia.click(); await page.getByTestId('digital-keypad').waitFor({ timeout: 5000 });
  const key = async (k) => { await page.locator('[data-testid="digital-keypad"] button', { hasText: new RegExp('^' + k + '$') }).first().click(); await page.waitForTimeout(80); };
  await key('1'); await key('2');
  r.ex_unit_while_typing = (await ia.inputValue()) === '12' + A.u;
  await ib.click(); await page.waitForTimeout(300);     // 確定を押さずに横の欄へ
  r.ex_unit_after_move = (await ia.inputValue()) === '12' + A.u;
  await key('7');
  r.ex_second = (await ib.inputValue()) === '7' + B.u;
  // 外を押して閉じる → そのまま
  await page.mouse.click(5, 5); await page.waitForTimeout(400);
  r.ex_closed_keep = (await ia.inputValue()) === '12' + A.u && (await ib.inputValue()) === '7' + B.u;
  // 開き直して打つと置き換わる(単位が二重にならない)
  await ia.click(); await page.waitForTimeout(300); await key('5'); await ib.click(); await page.waitForTimeout(200);
  r.ex_retype_no_double = (await ia.inputValue()) === '5' + A.u;
  await page.mouse.click(5, 5); await page.waitForTimeout(300);
  console.log('EX', A.u, B.u, await ia.inputValue(), await ib.inputValue());
} else { console.log('単位つきの運動が 2 つ無い', JSON.stringify(S.items).slice(0, 300)); r.ex_items = false; }
// ⑤ ケアマネ事業所・担当者 → その他の関係者の一覧の「直す」
await page.evaluate(() => { const k = Object.keys(sessionStorage); k.forEach(x => { if (/resume/i.test(x)) sessionStorage.removeItem(x); }); });
r.no_pageerror = errs.length === 0;
await ctx.close();
// ⑥ スマホの連絡帳「操作」: 左のボタンが画面の外に出ない
for (const W of [390, 360, 430]) {
  const c2 = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const p2 = await c2.newPage(); p2.on('dialog', d => d.accept());
  await p2.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await p2.waitForTimeout(700);
  if (await p2.getByText('担当者を選択', { exact: false }).count()) { await p2.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await p2.waitForTimeout(700); }
  await p2.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 1500 }).catch(() => {});
  await p2.getByTestId('tsu-tab-record').click(); await p2.waitForTimeout(900);
  await p2.getByTestId('tsu-pair-print').click(); await p2.waitForTimeout(1200);
  await p2.getByTestId('fold-btn-renraku').click(); await p2.waitForTimeout(500);
  const names = ['cb-input-hub', 'cb-blank', 'cb-pdf', 'cb-phonemode']; let all = true; const out = [];
  for (const n of names) { const bb = await p2.getByTestId(n).boundingBox(); const okb = !!bb && bb.x >= 0 && bb.x + bb.width <= W + 0.5; out.push(n + ':' + (bb ? Math.round(bb.x) + '-' + Math.round(bb.x + bb.width) : 'none')); if (!okb) all = false; }
  // 「提供記録」「印刷設定」も
  for (const t of ['提供記録', '印刷設定']) { const bb = await p2.locator('.tsu-cb-bar button', { hasText: t }).first().boundingBox(); const okb = !!bb && bb.x >= 0 && bb.x + bb.width <= W + 0.5; out.push(t + ':' + (bb ? Math.round(bb.x) + '-' + Math.round(bb.x + bb.width) : 'none')); if (!okb) all = false; }
  r['cb_bar_fits_' + W] = all; console.log('W', W, out.join(' '));
  if (W === 390) { await p2.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {}); await p2.getByTestId('cb-input-hub').click({ timeout: 5000 }).then(() => { r.cb_hub_click = true; }).catch(() => { r.cb_hub_click = false; }); await p2.waitForTimeout(400); r.cb_hub_open = (await p2.getByTestId('cb-input-hub-modal').count()) === 1; }
  await c2.close();
}
let bad = 0; for (const [k, v] of Object.entries(r)) { console.log((v ? 'OK  ' : 'NG  ') + k); if (!v) bad++; }
console.log(bad ? `NG ${bad}` : `ALL OK (${Object.keys(r).length})`);
await b.close(); process.exit(bad ? 1 : 0);
