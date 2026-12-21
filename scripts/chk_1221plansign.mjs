// 2026-12-21 trial792(本部「計画書は つむぎで全部。署名も つむぎで・写しもすぐ出せるように」): 計画書の 画面での署名
//   ① 通所介護計画書: 保存 → 「署名をもらう」→ 書く → 保存 → 上に「署名済み」・紙の署名の欄に署名・説明者と同意日・再読み込みでも残る
//   ② 中身を直すと「署名のあとに内容が変わりました」・紙から消える → 保存 → もう一度(代筆)→ 紙に 代筆の名前
//   ③ 取り消しは管理者だけ(関所)・管理者なら消える
//   ④ 個別機能訓練計画書・運動器機能向上計画書でも 紙に入る
//   ⑤ スマホの幅でも 署名の画面が はみ出さず書ける
//   実行: node chk/chk_1221plansign.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const go = async (page, view, pid) => { await page.evaluate(([v, pid]) => sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })), [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const signs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).planSigns || []));
const pidOf = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients || []).find(x => x.status === '利用中').id);
const draw = async (page) => { const pad = page.getByTestId('sign-pad'); const bx = await pad.boundingBox();
  const pts = [[0.15, 0.3], [0.3, 0.7], [0.45, 0.3], [0.6, 0.7], [0.8, 0.4]]; await page.mouse.move(bx.x + bx.width * pts[0][0], bx.y + bx.height * pts[0][1]); await page.mouse.down();
  for (const q of pts.slice(1)) await page.mouse.move(bx.x + bx.width * q[0], bx.y + bx.height * q[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); return bx; };
// 紙(印刷の元)は 一覧の画面では隠れている → 見える写しを作って、署名が欄の中に収まっているかを測る
const inCell = (page, cell) => page.evaluate((cell) => { const td0 = document.querySelector(cell); if (!td0) return { cell: false }; let area = td0; while (area && !(area.id && /print/.test(area.id))) area = area.parentElement; if (!area) return { cell: true, area: false };
  const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:210mm;background:white;z-index:99999;'; box.innerHTML = area.outerHTML; box.firstElementChild.style.display = 'block'; document.body.appendChild(box);
  const td = box.querySelector(cell); const sv = td && td.querySelector('svg[data-plan-sign]'); const bx = sv && sv.getBoundingClientRect(); const tb = td && td.getBoundingClientRect();
  const r = { cell: !!td, svg: !!sv, w: bx ? Math.round(bx.width) : 0, h: bx ? Math.round(bx.height) : 0, cellH: tb ? Math.round(tb.height) : 0, inside: !!(bx && tb && bx.width > 30 && bx.height > 10 && bx.top >= tb.top - 1 && bx.bottom <= tb.bottom + 1 && bx.left >= tb.left - 1 && bx.right <= tb.right + 1), txt: td ? td.textContent : '' }; box.remove(); return r; }, cell);
const newPlan = async (page) => { for (const t of ['kk-flow-blank', 'kk-flow-start', 'uk-start']) { if (await vis(page, t)) { await page.getByTestId(t).first().click(); await page.waitForTimeout(900); return t; } }
  const bt = page.locator('button:visible', { hasText: /新規作成|作成する|新しく作る/ }).first(); if (await bt.count()) { await bt.click(); await page.waitForTimeout(900); return 'text'; } return ''; };

// ①〜③ 通所介護計画書(PC)
{ const { ctx, page } = await mk(1366, 1000); const pid = await pidOf(page); await go(page, 'tsusho_keikaku', pid);
  const how = await newPlan(page);
  R(await vis(page, 'tk-save-close') === 1, '① 新しい計画書の入力の画面が開く', how);
  R(await vis(page, 'plan-sign-open') === 1 && await page.getByTestId('plan-sign-open').isDisabled() && await vis(page, 'plan-sign-needsave') === 1, '① 保存する前は「署名をもらう」は押せない(保存すると 署名をもらえます)');
  await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  R(await vis(page, 'plan-sign-open') === 1 && !(await page.getByTestId('plan-sign-open').isDisabled()), '① 保存すると「署名をもらう」が押せる');
  R(await page.locator('#tk-print-area svg[data-plan-sign]').count() === 0, '① 署名の前は 紙に署名なし');
  const h0 = (await inCell(page, '[data-tk-sign]')).cellH;
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
  R(await vis(page, 'plan-sign-modal') === 1 && await page.getByTestId('sign-save').isDisabled(), '① 署名の画面が開く・書く前は保存できない');
  R((await page.getByTestId('sign-date').inputValue()).length === 10, '① 説明・同意日は 今日が入っている');
  await page.getByTestId('sign-staff').fill('職員A');
  await draw(page);
  R(await page.getByTestId('sign-save').isDisabled(), '① 書いただけでは保存できない(承諾のチェックがまだ)');
  await page.getByTestId('sign-clear').click(); await page.waitForTimeout(200); await page.getByTestId('sign-told').check();
  R(await page.getByTestId('sign-save').isDisabled(), '① 書き直すと空に戻る(保存できない)');
  await draw(page);
  R(!(await page.getByTestId('sign-save').isDisabled()), '① 書く + 承諾のチェックで 保存できる');
  await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
  R(await vis(page, 'plan-sign-modal') === 0 && await vis(page, 'plan-sign-done') === 1, '① 上に「署名済み」', await page.getByTestId('plan-sign-done').innerText().catch(() => ''));
  const sg = await signs(page);
  R(sg.length === 1 && sg[0].kind === 'tsusho' && sg[0].signer === 'self' && /^M[0-9. ]+L/.test(sg[0].path) && sg[0].path.length < 4000 && !!sg[0].hash && sg[0].patientId === pid, '① 署名が保存される(線の道すじ・画像ではない)', sg[0] && { len: sg[0].path.length, id: sg[0].id.slice(0, 6) });
  const paper = { ...(await inCell(page, '[data-tk-sign]')), ...(await page.evaluate(() => { const el = document.querySelector('#tk-print-area'); return { date: (el.querySelector('[data-tk-doui-date]') || {}).textContent || '', staff: el.textContent.includes('職員A') }; })) };
  R(paper.svg && paper.inside, '① 紙の署名の欄に 署名が入る(欄からはみ出さない)', paper);
  R(h0 > 0 && paper.cellH === h0, '① 署名を入れても 署名の行の高さは変わらない(A4 に収まったまま)', [h0, paper.cellH]);
  R(/令和\d+年\d+月\d+日/.test(paper.date) && paper.staff, '① 紙の説明者と同意日に 署名のときの値', paper.date);
  await go(page, 'tsusho_keikaku', pid);
  R(await vis(page, 'plan-sign-done') === 1 && await page.locator('#tk-print-area svg[data-plan-sign]').count() === 1, '① 再読み込みしても 署名済み・紙に署名');
  // ② 直すと消える
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(900);
  R(await vis(page, 'plan-sign-done') === 1 && await page.locator('#tk-print-area svg[data-plan-sign]').count() === 1, '② 編集で開いただけでは 署名済みのまま');
  const ta = page.locator('textarea:visible').first(); await ta.fill('見本の文を足して 中身を変える'); await page.waitForTimeout(500);
  R(await vis(page, 'plan-sign-stale') === 1 && await vis(page, 'plan-sign-done') === 0 && await page.locator('#tk-print-area svg[data-plan-sign]').count() === 0, '② 中身を直すと「署名のあとに内容が変わりました」・紙から署名が消える');
  R(await page.getByTestId('plan-sign-open').isDisabled(), '② 直したままでは 署名をもらえない(保存してから)');
  await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  R(await vis(page, 'plan-sign-stale') === 1 && !(await page.getByTestId('plan-sign-open').isDisabled()) && /もう一度/.test(await page.getByTestId('plan-sign-open').innerText()), '② 保存すると「もう一度 署名をもらう」');
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
  await page.getByTestId('sign-who-proxy').click(); await page.waitForTimeout(200); await draw(page); await page.getByTestId('sign-told').check();
  R(await page.getByTestId('sign-save').isDisabled(), '② 代筆は 名前を入れるまで保存できない');
  await page.getByTestId('sign-proxy-name').fill('見本 花子'); await page.getByTestId('sign-proxy-rel').fill('長女'); await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
  const p2 = await page.evaluate(() => { const td = document.querySelector('#tk-print-area [data-tk-sign]'); return { svg: !!(td && td.querySelector('svg[data-plan-sign]')), txt: td ? td.textContent : '' }; });
  R(await vis(page, 'plan-sign-done') === 1 && p2.svg && p2.txt.includes('代筆') && p2.txt.includes('見本 花子') && p2.txt.includes('長女'), '② 代筆の署名: 紙に 署名と「代筆 〇〇（続柄）」', p2.txt);
  R((await signs(page)).length === 2, '② 前の署名も記録に残る(2 件)');
  // ③ 取り消し
  await page.getByTestId('plan-sign-see').click(); await page.waitForTimeout(400);
  R(await vis(page, 'plan-sign-view') === 1 && await page.getByTestId('plan-sign-view').locator('svg[data-plan-sign]').count() === 1, '③「署名を見る」で 署名・日付・職員');
  const adminNow = await page.evaluate(() => sessionStorage.getItem('tsumugiAdminVerified') === '1');
  await page.getByTestId('plan-sign-remove').click(); await page.waitForTimeout(700);
  const gate = await page.evaluate(() => { const g = document.querySelector('[data-tsu-admin-gate]'); return !!(g && g.textContent.trim()); });
  const n3 = (await signs(page)).length;
  R((gate && n3 === 2) || (!gate && n3 === 1), '③ 取り消し: 管理者でなければ関所・管理者ならその場で', { adminNow, gate, n3 });
  if (gate) { await page.evaluate(() => sessionStorage.setItem('tsumugiAdminVerified', '1')); await go(page, 'tsusho_keikaku', pid); await page.getByTestId('plan-sign-see').click(); await page.waitForTimeout(400); await page.getByTestId('plan-sign-remove').click(); await page.waitForTimeout(1500); }
  const after = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); return { n: (d.planSigns || []).length, tomb: JSON.stringify(d.deletedIds || {}).includes('ps_') }; });
  R(after.n === 1 && after.tomb, '③ 管理者が取り消すと その署名が消える(消した印つき)', after);
  R(await vis(page, 'plan-sign-done') === 0 && await page.locator('#tk-print-area svg[data-plan-sign]').count() === 0, '③ 取り消したあとは 紙に署名なし(前の中身の署名は出ない)');
  await ctx.close(); }

// ④ 個別機能訓練計画書・運動器機能向上計画書
for (const [view, saveId, area, cell, label] of [['kinou_keikaku', 'kk-save-close', '#kk-print-area', '[data-kk-sign]', '個別機能訓練計画書'], ['undouki_keikaku', 'uk-save', null, '[data-uk-sign="self"]', '運動器機能向上計画書']]) {
  const { ctx, page } = await mk(1366, 1000); const pid = await pidOf(page); await go(page, view, pid);
  const how = await newPlan(page);
  const opened = await vis(page, saveId) === 1; R(opened, `④ ${label}: 入力の画面が開く`, how);
  if (opened) { await page.getByTestId(saveId).click(); await page.waitForTimeout(1500);
    const can = await vis(page, 'plan-sign-open') === 1 && !(await page.getByTestId('plan-sign-open').isDisabled());
    R(can, `④ ${label}: 保存すると「署名をもらう」が押せる`);
    if (can) { const h0 = (await inCell(page, cell)).cellH; await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await draw(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
      const p = await inCell(page, cell);
      R(await vis(page, 'plan-sign-done') === 1 && p.svg && p.inside, `④ ${label}: 署名済み・紙の署名の欄に入る`, p);
      R(h0 > 0 && p.cellH === h0, `④ ${label}: 署名を入れても 行の高さは変わらない`, [h0, p.cellH]); } }
  await ctx.close(); }

const drawFull = async (page) => { await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(400); const rot = await page.getByTestId('sign-full').getAttribute('data-rot'); const bx = await page.getByTestId('sign-full-pad').boundingBox(); const P = [[.15,.3],[.3,.7],[.45,.3],[.6,.7],[.8,.4]]; const xy = (q) => rot === '1' ? [bx.x + bx.width * (1 - q[1]), bx.y + bx.height * q[0]] : [bx.x + bx.width * q[0], bx.y + bx.height * q[1]]; await page.mouse.move(...xy(P[0])); await page.mouse.down(); for (const q of P.slice(1)) await page.mouse.move(...xy(q), { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(300); }; // trial795: スマホは 横向きの画面いっぱいの枠
// ⑤ スマホ
{ const { ctx, page } = await mk(390, 844, true); const pid = await pidOf(page); await go(page, 'tsusho_keikaku', pid);
  await newPlan(page); if (await vis(page, 'tk-save-close')) { await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500); }
  const can = await vis(page, 'plan-sign-open') === 1 && !(await page.getByTestId('plan-sign-open').isDisabled());
  R(can, '⑤ スマホ: 保存した計画書に「署名をもらう」');
  if (can) { await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
    const g = await page.evaluate(() => { const m = document.querySelector('[data-testid="plan-sign-modal"] > div'); const bx = m.getBoundingClientRect(); const pad = document.querySelector('[data-testid="sign-full-open"]').getBoundingClientRect(); const sv = document.querySelector('[data-testid="sign-save"]').getBoundingClientRect(); return { w: Math.round(bx.width), right: Math.round(bx.right), vw: window.innerWidth, padW: Math.round(pad.width), padH: Math.round(pad.height), saveH: Math.round(sv.height), sx: document.documentElement.scrollWidth }; });
    R(g.right <= g.vw && g.padW >= 300 && g.padH >= 90 && g.saveH >= 44 && g.sx <= g.vw, '⑤ スマホ: 署名の画面が 幅に収まる・署名を書く入口が十分な大きさ・ボタン 44px(trial795: 書くのは 横向きの画面いっぱいの枠)', g);
    await drawFull(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').scrollIntoViewIfNeeded(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
    R((await signs(page)).length === 1, '⑤ スマホ: 書いて保存できる'); }
  await ctx.close(); }
await b.close(); console.log(`\n${ok} OK / ${ng} NG`); process.exit(ng ? 1 : 0);
