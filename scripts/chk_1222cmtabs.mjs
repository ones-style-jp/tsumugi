// 2026-12-22 trial795(本部の 3 点)
//   ① ケアマネの画面は お知らせ・通所記録・モニタリング・計画書 の 4 つのタブ(モニタリングは 通所記録の中に出さない)。ご家族は 2 つのまま
//   ② 説明者と 説明・同意日は 計画書を作るときでなく、署名をもらうときに入れる(画面の署名 / 紙の署名)
//   ③ スマホの署名は 横向きの画面いっぱいの枠(縦に持っているときは 90 度回して出す・書いた向きが正しい)
//   ④ iPad・PC の署名の枠は 小窓の幅いっぱい(本部「iPad・タブレットでも できるだけ大きく」)
//   実行: node chk/chk_1222cmtabs.mjs --port 4175
import { chromium } from 'playwright';
const PORT = (() => { const i = process.argv.indexOf('--port'); return i >= 0 ? process.argv[i + 1] : '4175'; })();
let ok = 0, ng = 0; const R = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== undefined ? ' ' + JSON.stringify(d) : '')); c ? ok++ : ng++; };
const b = await chromium.launch();
const mk = async (vw, vh, phone) => { const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage();
  page.on('dialog', d => d.accept()); page.on('pageerror', e => { console.log('PAGEERROR', e.message.slice(0, 200)); ng++; });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(700); return { ctx, page }; };
const nav = async (page, view, pid) => { await page.evaluate(([v, pid]) => { sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: v, pid: pid || null, date: null, ampm: 'AM', t: Date.now() })); }, [view, pid]); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2200); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 500 }).catch(() => {}); };
const vis = async (page, tid) => (await page.getByTestId(tid).filter({ visible: true }).count());
const D = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('daycareAppData_v3')));
const pats = async (page) => ((await D(page)).patients || []).filter(x => x.status === '利用中').map(x => x.id);
const toPreview = async (page, pid, kind) => { await page.evaluate(([pid, kind]) => sessionStorage.setItem('tsumugiPreviewJump', JSON.stringify({ pid, kind })), [pid, kind]); await nav(page, 'family_admin'); await page.waitForTimeout(600); };
const secs = (page) => page.evaluate(() => Object.fromEntries(['sec-basicinfo', 'sec-trend', 'sec-monitoring', 'sec-plans', 'sec-detail'].map(k => [k.slice(4), !!document.getElementById(k)])));

// ① タブ
{ const { ctx, page } = await mk(1366, 1000, false); const [pid] = await pats(page);
  // モニタリングの記録を 1 件(確定済み)入れておく
  await page.evaluate((pid) => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); const now = Date.now(); d.monitoringRecords = [...(d.monitoringRecords || []), { id: 'mon_chk_' + now, patientId: pid, period: '2026年11月', createdAt: now, createdDate: '2026-12-01', summary: '検査のモニタリングの要約', monConfirmedAt: new Date(now).toISOString(), monStatus: 'confirmed', confirmed: true, _savedAt: now }]; localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); }, pid);
  await toPreview(page, pid, 'caremanager');
  const tabs = await page.locator('[data-testid^="fp-tab-"]:visible').allInnerTexts();
  R(tabs.join('|') === 'お知らせ|通所記録|モニタリング|計画書', '① ケアマネのプレビュー: タブは お知らせ・通所記録・モニタリング・計画書', tabs);
  await page.getByTestId('fp-tab-records').click(); await page.waitForTimeout(1500); const s1 = await secs(page);
  R(s1.basicinfo && s1.trend && s1.detail && !s1.monitoring && !s1.plans, '① 通所記録のタブ: 記録だけ(モニタリング・計画書は出ない)', s1);
  const navTxt = await page.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.offsetParent && /^(モニタリング|計画書|詳細記録|基本情報)$/.test(x.textContent.trim()) && !x.getAttribute('data-testid')).map(x => x.textContent.trim()));
  R(navTxt.includes('詳細記録') && !navTxt.includes('モニタリング') && !navTxt.includes('計画書'), '① 通所記録の中の 項目の並びからも モニタリング・計画書を外した', navTxt);
  R(await vis(page, 'preview-period') === 1, '① 通所記録のタブには 期間の選ぶ欄');
  await page.getByTestId('fp-tab-monitoring').click(); await page.waitForTimeout(1200); const s2 = await secs(page);
  R(await vis(page, 'cm-pane-monitoring') === 1 && s2.monitoring && !s2.basicinfo && !s2.trend && !s2.detail && !s2.plans, '① モニタリングのタブ: モニタリングだけ', s2);
  R(await vis(page, 'preview-period') === 0, '① モニタリングのタブには 期間の欄を出さない');
  const monTxt = await page.getByTestId('cm-pane-monitoring').innerText();
  R(/モニタリング/.test(monTxt) && (/2026年11月/.test(monTxt) || /確定済みの記録はありません|まだありません/.test(monTxt)), '① モニタリングのタブに 中身(記録 または「まだありません」)', monTxt.replace(/\n/g, ' / ').slice(0, 90));
  await page.getByTestId('fp-tab-plans').click(); await page.waitForTimeout(1200); const s3 = await secs(page);
  R(await vis(page, 'cm-pane-plans') === 1 && await vis(page, 'cm-plans') === 1 && s3.plans && !s3.monitoring && !s3.detail, '① 計画書のタブ: 計画書だけ', s3);
  const sx = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth, vw: window.innerWidth })); R(sx.sx <= sx.vw, '① 横にはみ出さない', sx);
  // ご家族に切り替えると 2 つのタブ・通所記録に戻る
  await page.getByTestId('preview-viewer').locator('button', { hasText: 'ご家族' }).click(); await page.waitForTimeout(1500);
  const tabsF = await page.locator('[data-testid^="fp-tab-"]:visible').allInnerTexts(); const s4 = await secs(page);
  R(tabsF.join('|') === 'お知らせ|通所記録' && s4.basicinfo && !s4.monitoring && !s4.plans, '① ご家族は 2 つのタブのまま(モニタリング・計画書は出ない)・通所記録に戻る', { tabsF, s4 });
  // 職員の 分析(個人)は trial797 から 3 つのタブ(くわしくは chk_1222pdtabs)。初めは 通所記録
  await nav(page, 'dash_personal', pid); await page.waitForTimeout(800); const s5 = await secs(page);
  R(s5.detail && s5.basicinfo && await vis(page, 'pd-tabs') === 1, '① 職員の 分析(個人)にも タブ(初めは 通所記録)', s5);
  await ctx.close(); }

// ② 説明者・説明日は 署名のとき
{ const { ctx, page } = await mk(1366, 1000, false); const [pid] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900);
  const form = await page.evaluate(() => { const t = document.body.innerText; return { later: !!document.querySelector('[data-testid="plan-sign-later"]'), lbl: [...document.querySelectorAll('label')].filter(l => l.offsetParent && /^(説明者|説明・同意日|説明・同意・交付日|説明日)$/.test(l.textContent.trim())).length, need: [...document.querySelectorAll('[data-tsu-need="1"]')].length, t: /署名をもらう」で入れます/.test(t) }; });
  R(form.later && form.lbl === 0 && form.t, '② 通所介護計画書の入力の画面に 説明者・説明・同意日の欄が無い(「署名をもらう」で入れる、の案内)', form);
  await page.locator('textarea:visible').first().fill('紙の署名の見本の文'); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
  R(await vis(page, 'sign-how-screen') === 1 && await vis(page, 'sign-how-paper') === 1 && await vis(page, 'sign-full-open') === 1 && await vis(page, 'sign-date') === 1 && await vis(page, 'sign-staff') === 1, '② 署名の小窓: もらい方(画面 / 紙)・説明・同意日・説明した職員');
  await page.getByTestId('sign-how-paper').click(); await page.waitForTimeout(300);
  R(await vis(page, 'sign-full-open') === 0 && await vis(page, 'sign-told') === 0 && await vis(page, 'sign-who-self') === 0 && await vis(page, 'sign-paper-note') === 1, '② 紙に書いてもらう: 書く枠・承諾のチェックは出ない');
  await page.getByTestId('sign-date').fill('2026-12-20'); await page.getByTestId('sign-staff').fill('職員B'); await page.getByTestId('sign-save').click(); await page.waitForTimeout(1500);
  const d1 = await D(page); const rec = (d1.tsushoKeikakuRecords || []).filter(r => r.patientId === pid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  R(rec && rec.setsumeisha === '職員B' && /令和8年12月20日/.test(rec.setsumeiDate || '') && (d1.planSigns || []).length === 0, '② 紙: 説明者と 説明・同意日が 計画書に入る(署名の記録は作らない)', rec && { s: rec.setsumeisha, d: rec.setsumeiDate });
  R(await vis(page, 'plan-sign-paper') === 1 && /12月20日/.test(await page.getByTestId('plan-sign-paper').innerText()), '② 「紙で同意 12月20日」の印');
  const paper = await page.evaluate(() => { const a = document.getElementById('tk-print-area'); const t = a ? a.textContent : ''; return { staff: t.includes('職員B'), date: /令和8年12月20日/.test(t), svg: a ? a.querySelectorAll('svg[data-plan-sign]').length : -1 }; });
  R(paper.staff && paper.date && paper.svg === 0, '② 紙に 説明者・説明・同意日が出る(署名の欄は空 = 紙に書いてもらう)', paper);
  // 入力の画面を開いたまま 紙の日付を入れ → そのまま保存しても 消えない
  await page.locator('button:visible', { hasText: /^編集$/ }).first().click(); await page.waitForTimeout(900);
  await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  const d2 = await D(page); const rec2 = (d2.tsushoKeikakuRecords || []).find(r => r.id === rec.id);
  R(rec2 && rec2.setsumeisha === '職員B' && /12月20日/.test(rec2.setsumeiDate || ''), '② そのあと 入力の画面で保存しても 説明者・日付は残る', rec2 && { s: rec2.setsumeisha, d: rec2.setsumeiDate });
  // 画面の署名をもらうと 紙は 署名のときの日付・職員
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
  R((await page.getByTestId('sign-date').inputValue()) === '2026-12-20', '② もう一度開くと 前に入れた日付から');
  await page.getByTestId('sign-date').fill('2026-12-22'); await page.getByTestId('sign-staff').fill('職員C');
  { await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(400); const bx = await page.getByTestId('sign-full-pad').boundingBox(); await page.mouse.move(bx.x + bx.width * .2, bx.y + bx.height * .4); await page.mouse.down(); await page.mouse.move(bx.x + bx.width * .7, bx.y + bx.height * .6, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(550); await page.getByTestId('sign-full-agree').click(); await page.waitForTimeout(120); await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(300); } // trial799: 署名だけの画面で書く
  await page.getByTestId('sign-save').click(); await page.waitForTimeout(2500);
  const paper2 = await page.evaluate(() => { const a = document.getElementById('tk-print-area'); const t = a ? a.textContent : ''; return { staff: t.includes('職員C'), date: /令和8年12月22日/.test(t), old: t.includes('職員B'), svg: a ? a.querySelectorAll('svg[data-plan-sign]').length : -1 }; });
  R(paper2.staff && paper2.date && !paper2.old && paper2.svg === 1 && await vis(page, 'plan-sign-done') === 1, '② 画面の署名のあとは 紙に 署名のときの説明者・日付(前の紙の値より 署名が先)', paper2);
  // 個別機能訓練計画書・運動器
  await nav(page, 'kinou_keikaku', pid);
  for (const t of ['kk-flow-blank', 'kk-flow-start']) { if (await vis(page, t)) { await page.getByTestId(t).first().click(); await page.waitForTimeout(900); break; } }
  const kk = await page.evaluate(() => ({ later: [...document.querySelectorAll('[data-testid="plan-sign-later"]')].filter(e => e.offsetParent).length, lbl: [...document.querySelectorAll('label')].filter(l => l.offsetParent && /^(説明者|説明日)$/.test(l.textContent.trim())).length }));
  R(kk.later === 1 && kk.lbl === 0, '② 個別機能訓練計画書の入力の画面にも 説明日・説明者の欄が無い', kk);
  await ctx.close(); }

// ③ スマホ: 横向きの画面いっぱい
for (const [vw, vh, tag] of [[390, 844, '縦に持つ'], [844, 390, '横に持つ']]) {
  const { ctx, page } = await mk(390, 844, true); const [pid] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(400);
  R(await vis(page, 'sign-full-open') === 1 && await vis(page, 'sign-pad') === 0, `③ ${tag}: 小さい枠でなく「ここを押して 署名を書く」`);
  await page.setViewportSize({ width: vw, height: vh }); await page.waitForTimeout(500);
  await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(500);
  const g = await page.evaluate(() => { const f = document.querySelector('[data-testid="sign-full"]'), c = document.querySelector('[data-testid="sign-full-pad"]'); const fb = f.getBoundingClientRect(), cb = c.getBoundingClientRect(); const dn = document.querySelector('[data-testid="sign-full-done"]').getBoundingClientRect(); return { rot: f.getAttribute('data-rot'), vw: window.innerWidth, vh: window.innerHeight, f: [fb.left, fb.top, fb.width, fb.height].map(Math.round), c: [cb.left, cb.top, cb.width, cb.height].map(Math.round), dn: [dn.left, dn.top, dn.width, dn.height].map(Math.round) }; });
  const long = Math.max(g.c[2], g.c[3]), longScr = Math.max(g.vw, g.vh);
  R(g.rot === (vh > vw ? '1' : '0') && g.f[0] === 0 && g.f[1] === 0 && g.f[2] === g.vw && g.f[3] === g.vh, `③ ${tag}: 画面いっぱい(縦に持っているときは 90 度回して出す)`, g);
  R(long >= longScr * 0.78 && g.c[0] >= 0 && g.c[1] >= 0 && g.c[0] + g.c[2] <= g.vw && g.c[1] + g.c[3] <= g.vh, `③ ${tag}: 書く枠は 画面の長い辺の 8 割ほど・画面の中に収まる`, { long, longScr });
  R(g.dn[0] >= 0 && g.dn[1] >= 0 && g.dn[0] + g.dn[2] <= g.vw && g.dn[1] + g.dn[3] <= g.vh && Math.min(g.dn[2], g.dn[3]) >= 44, `③ ${tag}: 「これで決める」が画面の中・44px`, g.dn);
  R(await page.getByTestId('sign-full-done').isDisabled(), `③ ${tag}: 書く前は 決められない`);
  // 横にした向きで 左から右へ 1 本(画面の長い辺に沿って)
  const bx = await page.getByTestId('sign-full-pad').boundingBox(); const xy = (fx, fy) => g.rot === '1' ? [bx.x + bx.width * (1 - fy), bx.y + bx.height * fx] : [bx.x + bx.width * fx, bx.y + bx.height * fy];
  await page.mouse.move(...xy(.1, .3)); await page.mouse.down(); await page.mouse.move(...xy(.5, .35), { steps: 8 }); await page.mouse.move(...xy(.9, .3), { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(550);
  await page.getByTestId('sign-full-clear').click(); await page.waitForTimeout(150); R(await page.getByTestId('sign-full-done').isDisabled(), `③ ${tag}: 書き直す で消える`);
  await page.mouse.move(...xy(.1, .3)); await page.mouse.down(); await page.mouse.move(...xy(.5, .35), { steps: 8 }); await page.mouse.move(...xy(.9, .3), { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(550);
  await page.getByTestId('sign-full-agree').click(); await page.waitForTimeout(120); await page.getByTestId('sign-full-done').click(); await page.waitForTimeout(400);
  R(await vis(page, 'sign-full') === 0 && await vis(page, 'sign-full-preview') === 1, `③ ${tag}: 決めると 小窓に戻って 書いた署名が見える`);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
  await page.getByTestId('sign-save').scrollIntoViewIfNeeded(); await page.getByTestId('sign-save').click(); await page.waitForTimeout(2000);
  const sg = ((await D(page)).planSigns || [])[0]; const nums = sg ? (sg.path.match(/\d+/g) || []).map(Number) : []; const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  const ext = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  R(!!sg && ext.x0 >= 30 && ext.x0 <= 50 && ext.x1 >= 350 && ext.x1 <= 370 && ext.y0 >= 34 && ext.y1 <= 50, `③ ${tag}: 書いた線が 正しい向きで保存される(横に長い線 = 横の線)`, ext);
  await ctx.close(); }
// ④ iPad・PC: 署名の枠は 署名だけの画面いっぱい(trial799)
for (const [vw, vh, tag, minW] of [[1180, 820, 'iPad 横', 960], [820, 1180, 'iPad 縦', 740], [1366, 768, 'PC', 800]]) {
  const { ctx, page } = await mk(vw, vh, false); const [pid] = await pats(page);
  await nav(page, 'tsusho_keikaku', pid);
  await page.getByTestId('kk-flow-start').first().click(); await page.waitForTimeout(900); await page.getByTestId('tk-save-close').click(); await page.waitForTimeout(1500);
  await page.getByTestId('plan-sign-open').click(); await page.waitForTimeout(500);
  // trial799: iPad・PC も 小窓の中の枠でなく 署名だけの画面(画面いっぱい)で書く
  const g0 = await page.evaluate(() => { const m = document.querySelector('[data-testid="plan-sign-modal"] > div'); const mb = m.getBoundingClientRect(); const sv = document.querySelector('[data-testid="sign-save"]').getBoundingClientRect(); return { boxH: Math.round(mb.height), vh: window.innerHeight, scroll: m.scrollHeight > m.clientHeight + 2, saveBottom: Math.round(sv.bottom) }; });
  await page.getByTestId('sign-full-open').click(); await page.waitForTimeout(500);
  const g = await page.evaluate((g0) => { const c = document.querySelector('[data-testid="sign-full-pad"]').getBoundingClientRect(); const f = document.querySelector('[data-testid="sign-full"]'); const fb = f.getBoundingClientRect(); return { ...g0, padW: Math.round(c.width), padH: Math.round(c.height), rot: f.getAttribute('data-rot'), full: Math.round(fb.width) === window.innerWidth && Math.round(fb.height) === window.innerHeight, inside: c.left >= 0 && c.top >= 0 && c.right <= window.innerWidth && c.bottom <= window.innerHeight, sx: document.documentElement.scrollWidth, vw: window.innerWidth }; }, g0);
  R(g.padW >= minW && g.padH >= Math.round(minW * 0.32) && g.sx <= g.vw && g.full && g.inside && g.rot === '0', `④ ${tag}: 署名だけの画面で 枠が大きい(幅 ${minW}px 以上・回さない・画面の中)`, g);
  R(!g.scroll && g.saveBottom <= g.vh, `④ ${tag}: 小窓は スクロールなしで 保存のボタンまで見える`, { boxH: g.boxH, vh: g.vh, saveBottom: g.saveBottom });
  await ctx.close(); }
await b.close(); console.log(`\n${ok} OK / ${ng} NG`); process.exit(ng ? 1 : 0);
