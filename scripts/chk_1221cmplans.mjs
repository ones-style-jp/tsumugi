// 2026-12-21 trial794(本部「署名をもらったら 計画書がケアマネに届くように。ケアマネの画面に モニタリングとは別の『計画書』の枠」)
//   ① 署名をもらうと、そのときの紙(署名入り)を控える(署名の記録に snap・題名・作成日)
//   ② 職員の画面のプレビュー(ケアマネ)に「計画書」の枠・行・「計画書を見る」で 署名入りの紙・ダウンロード
//   ③ ご家族のプレビューには枠が無い・署名の無い方は「まだありません」
//   ④ 署名のあとに計画書を直しても、ケアマネの画面の紙は 署名したときのまま
//   ⑤ 署名を取り消すと 枠から消える・スマホの幅でも紙が幅に収まる
//   実行: node chk/chk_1221cmplans.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
// 画面を読み込み直さずに移る(見本では 紙の控えは この画面のあいだだけ持つため)
const nav = async (page, view, pid) => { await page.evaluate(([v, pid]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })); }, [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const side = async (page, label) => { await page.locator('aside button:visible, nav button:visible', { hasText: label }).first().click(); await page.waitForTimeout(1200); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const signs = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).planSigns || []));
const pats = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('daycareAppData_v3')).patients || []).filter(x => x.status === '利用中').map(x => x.id));
const draw = async (page) => { const bx = await page.getByTestId('sign-pad').boundingBox(); const P = [[.15,.3],[.3,.7],[.45,.3],[.6,.7],[.8,.4]]; await page.mouse.move(bx.x + bx.width * P[0][0], bx.y + bx.height * P[0][1]); await page.mouse.down(); for (const q of P.slice(1)) await page.mouse.move(bx.x + bx.width * q[0], bx.y + bx.height * q[1], { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); };
const drawFull = async (page) => { await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(400); const rot = await page.getByTestId('sign-full').getAttribute('data-rot'); const bx = await page.getByTestId('sign-full-pad').boundingBox(); const P = [[.15,.3],[.3,.7],[.45,.3],[.6,.7],[.8,.4]]; const xy = (q) => rot === '1' ? [bx.x + bx.width * (1 - q[1]), bx.y + bx.height * q[0]] : [bx.x + bx.width * q[0], bx.y + bx.height * q[1]]; await page.mouse.move(...xy(P[0])); await page.mouse.down(); for (const q of P.slice(1)) await page.mouse.move(...xy(q), { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(300); }; // trial795: スマホは 横向きの画面いっぱいの枠
const toPreview = async (page, pid, kind) => { await page.evaluate(([pid, kind]) => sessionStorage.setItem('tsumugiPreviewJump', JSON.stringify({ pid, kind })), [pid, kind]); await nav(page, 'family_admin'); /* trial795: ケアマネは「計画書」のタブ */ if (kind === 'caremanager') await page.getByTestId('fp-tab-plans').click(); else await page.locator('button:visible', { hasText: /^通所記録$/ }).first().click(); await page.waitForTimeout(1500); };
const toPlan = async (page) => { await side(page, /^実績・モニタリング/).catch(() => {}); };

for (const [vw, vh, phone, tag] of [[1366, 1000, false, 'PC']]) {
  const { ctx, page } = await mk(vw, vh, phone); const [pid, pid2] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
  await page.locator('textarea:visible').first().fill('署名のときの見本の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await page.getByTestId('sign-staff').fill('職員A'); await draw(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(2500);
  const s1 = await signs(page);
  R(s1.length === 1 && !!s1[0].snap && s1[0].title === '通所介護計画書' && /令和/.test(s1[0].planDate || ''), '① 署名のあと 紙を控えた印(snap)・題名・作成日が 署名の記録に入る', s1[0] && { snap: !!s1[0].snap, title: s1[0].title, planDate: s1[0].planDate });
  R(await vis(page, 'plan-sign-done') === 1, '① 控えたあとも「署名済み」のまま(中身の印は変わらない)');
  // ② ケアマネのプレビュー
  await toPreview(page, pid, 'caremanager');
  R(await vis(page, 'cm-plans') === 1, '② ケアマネのプレビューに「計画書」の枠');
  R(/署名済み 1 件/.test(await page.getByTestId('cm-plans-count').innerText().catch(() => '')), '② 「署名済み 1 件」');
  const row = page.locator('[data-testid^="cm-plan-row-"]').first(); const rowTxt = await row.innerText().catch(() => '');
  R(/通所介護計画書/.test(rowTxt) && /説明・同意日 令和\d+年\d+月\d+日/.test(rowTxt) && /ご本人/.test(rowTxt) && /職員A/.test(rowTxt), '② 行に 題名・作成日・説明と同意の日・署名した方・説明した職員', rowTxt.replace(/\n/g, ' / ').slice(0, 120));
  const sep = await page.evaluate(() => ({ mon: !!document.getElementById('sec-monitoring'), plans: !!document.getElementById('sec-plans'), detail: !!document.getElementById('sec-detail') }));
  R(sep.plans && !sep.mon && !sep.detail, '② 「計画書」のタブには 計画書だけ(trial795: モニタリング・通所記録とは別のタブ)', sep);
  await page.locator('[data-testid^="cm-plan-open-"]').first().click(); await page.waitForTimeout(1500);
  const fr = page.frameLocator('[data-testid="plan-paper-frame"]');
  const paper = { svg: await fr.locator('[data-tk-sign] svg[data-plan-sign]').count(), txt: (await fr.locator('body').innerText().catch(() => '')) };
  R(await vis(page, 'plan-paper') === 1 && paper.svg === 1 && paper.txt.includes('署名のときの見本の文') && paper.txt.includes('職員A'), '②「計画書を見る」で 署名入りの紙(中身・説明者も)', { svg: paper.svg, len: paper.txt.length });
  const fit = await page.evaluate(() => { const f = document.querySelector('[data-testid="plan-paper-frame"]'); const bx = f.parentElement.getBoundingClientRect(); const r = f.getBoundingClientRect(); return { boxW: Math.round(bx.width), frameW: Math.round(r.width), boxH: Math.round(bx.height), sx: document.documentElement.scrollWidth, vw: window.innerWidth }; });
  R(fit.frameW <= fit.boxW + 1 && fit.boxH > 600 && fit.sx <= fit.vw, '② 紙は 枠の幅に収まる(横にはみ出さない)', fit);
  let pdfReq = null; await page.route('**/api/pdf', async (route) => { pdfReq = route.request().postDataJSON(); await route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' }); });
  await page.getByTestId('plan-paper-dl').click(); await page.waitForTimeout(1500);
  R(!!pdfReq && /data-plan-sign/.test(pdfReq.html || '') && /通所介護計画書_/.test(pdfReq.title || ''), '② ダウンロード: 署名入りの紙を PDF にする(ファイル名 = 書類名_利用者名)', pdfReq && { title: (pdfReq.title || '').slice(0, 12), len: (pdfReq.html || '').length });
  await page.unroute('**/api/pdf');
  // ③ ご家族・ほかの方
  await page.getByTestId('preview-viewer').locator('button', { hasText: 'ご家族' }).click(); await page.waitForTimeout(1200);
  R(await vis(page, 'cm-plans') === 0, '③ ご家族のプレビューには「計画書」の枠が無い');
  await toPreview(page, pid2, 'caremanager');
  R(await vis(page, 'cm-plans') === 1 && /まだありません/.test(await page.getByTestId('cm-plans-count').innerText().catch(() => '')) && await page.locator('[data-testid^="cm-plan-row-"]').count() === 0, '③ 署名の無い方は「署名済みの計画書はまだありません」');
  // ④ 署名のあとに直す → ケアマネの紙は そのまま
  await nav(page, 'tsusho_keikaku', pid);
  R((await signs(page))[0].snap > 0, '④ 読み込み直しても 控えた印は残る');
  await ctx.close(); }

// ④⑤ 1 つの画面のあいだで(見本では 紙の控えは 読み込み直すと消えるため、サイドバーで移る)
{ const { ctx, page } = await mk(1366, 1000); const [pid] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
  await page.locator('textarea:visible').first().fill('署名のときの見本の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await draw(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(2500);
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(900);
  await page.locator('textarea:visible').first().fill('あとから直した見本の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  R(await vis(page, 'plan-sign-stale') === 1, '④ 職員の画面: 署名のあとに直すと「署名のあとに内容が変わりました」');
  await toPreview(page, pid, 'caremanager');
  await page.locator('[data-testid^="cm-plan-open-"]').first().click(); await page.waitForTimeout(1500);
  const t4 = await page.frameLocator('[data-testid="plan-paper-frame"]').locator('body').innerText().catch(() => '');
  R(t4.includes('署名のときの見本の文') && !t4.includes('あとから直した見本の文'), '④ ケアマネの画面の紙は 署名したときのまま(直した文は出ない)');
  // ⑤ 取り消す
  await page.evaluate(() => sessionStorage.setItem('tsumugiAdminVerified', '1'));
  await nav(page, 'tsusho_keikaku', pid);
  if (await vis(page, 'plan-sign-open')) { // 直したあとなので もう一度 署名 → それを取り消す
    await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await draw(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(2500); }
  const before = (await signs(page)).length;
  await page.getByTestId('plan-sign-see').click(); await page.waitForTimeout(400); await page.getByTestId('plan-sign-remove').click(); await page.waitForTimeout(1500);
  const after = await signs(page);
  R(before === 2 && after.length === 1, '⑤ いちばん新しい署名を取り消す(前の署名は記録に残る)', [before, after.length]);
  await toPreview(page, pid, 'caremanager');
  const cnt = await page.getByTestId('cm-plans-count').innerText().catch(() => '');
  R(/署名済み 1 件/.test(cnt), '⑤ 取り消したあとは 前の署名(紙を控えてある)の計画書が出る', cnt);
  await ctx.close(); }

// ⑤ スマホの幅
{ const { ctx, page } = await mk(390, 844, true); const [pid] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400); await drawFull(page); await page.getByTestId('sign-told').check(); await page.getByTestId('sign-save').scrollIntoViewIfNeeded(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(2500);
  R(((await signs(page))[0] || {}).snap > 0, '⑤ スマホ: 署名のあと 紙を控える');
  await ctx.close(); }
await b.close(); console.log(`\n${ok} OK / ${ng} NG`); process.exit(ng ? 1 : 0);
